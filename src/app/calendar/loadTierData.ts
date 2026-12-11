/* ============================================================
   loadTierData — /calendar 와 /destiny 가 공유하는 서버 데이터 로더.
   ───────────────────────────────────────────────────────────
   세션·본명 가드 → NatalContext + cells(DB 캐시) → assembleTiers 까지
   한 경로로 모은다. 캘린더(/calendar)는 이 로더로 월/일 티어를, 인생 전체
   (/destiny)는 loadLifetimeData 로 life 티어를 받는다. (10년·1년 티어는 제거됨 —
   대운/세운 데이터는 인생 전체가 내부에서 소비.)

   캘린더는 항상 '그 달'만 빌드한다(저비용). 인생 전체는 연 cells 풀빌드 없이
   natal + focusDayCell 만 쓰는 loadLifetimeData 경로.
   두 로더 모두 `now` 를 주입받아(기본 new Date()) 시계를 한 번만 읽는다.
   ============================================================ */

import { headers } from 'next/headers'
import { detectServerLocale } from '@/i18n/server'
import { getServerSession } from '@/lib/auth/session'
import { getClientIp } from '@/lib/request-ip'
import { rateLimit } from '@/lib/cache/redis-rate-limit'
import { prisma } from '@/lib/db/prisma'
import {
  getOrBuildNatalContext,
  getOrBuildMonthCells,
  getFocusDayCell,
} from '@/lib/calendar-engine/persistence'
import { assembleTiers, type AssembledTiers } from './assembleTiers'
import { formatBirthLine } from './birthLine'
import { assembleLifetime, type AssembledLifetime } from './assembleLifetime'
import { getNowInTimezone, formatDateString } from '@/lib/datetime/timezone'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { profileToCalendarBirth } from '@/lib/calendar-engine/profileBirth'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { z } from 'zod'
import {
  dateSchema,
  latitudeSchema,
  longitudeSchema,
  timeSchema,
  timezoneSchema,
} from '@/lib/api/zodValidation/common'
import { logger } from '@/lib/logger'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import type { CalendarCell } from '@/lib/calendar-engine/types'

export type LoadTierResult =
  | { kind: 'login'; lang: 'ko' | 'en' }
  // 로그인 OK·본명 미입력 — 안내 카드도 사용자 로케일로(캘린더 감사 ui-run-02).
  | { kind: 'no-birth'; lang: 'ko' | 'en' }
  // 익명 + 무입력 — 임의 샘플 대신 생년월일 입력 게이트를 띄운다(lang 전달).
  | { kind: 'guest'; lang: 'ko' | 'en' }
  // 익명 override 빌드 IP 한도 초과 — 잠시 후 재시도 안내.
  | { kind: 'rate-limited'; lang: 'ko' | 'en' }
  | ({
      kind: 'ok'
      lang: 'ko' | 'en'
      counselorBirth: CounselorBirth
      /** 쉬운 달력(CALENDAR_V2)이 같은 빌드에서 다시 읽는 엔진 입력 — 클라이언트로 보내지 않는다. */
      engine: TierEngineData
    } & AssembledTiers)

/**
 * 같은 요청에서 이미 만든 엔진 값 — 쉬운 달력(buildPlainMonth)이 셀을 다시 빌드하지 않고 쓴다.
 * 서버 전용(셀 · 본명 컨텍스트는 크다): 페이지가 클라이언트 props 로 넘기지 않는다.
 */
export interface TierEngineData {
  birth: BirthInput
  natal: NatalContext
  /** 그 달 월 셀(evidence 를 비운 것). */
  cells: CalendarCell[]
  /** 출생지 존 기준 오늘 'YYYY-MM-DD'. */
  todayIso: string
  timeUnknown: boolean
}

/**
 * 캘린더가 그린 그 사람 — 상담사 CTA 가 localStorage 대신 이것을 싣는다(캘린더 감사
 * consistency-10). 출생지 미상이면 좌표는 빼고(기본 좌표를 실제 도시처럼 넘기지 않게)
 * 캘린더가 쓴 출생 타임존만 넘겨, 상담사가 기기 타임존으로 다른 명식을 세우지 않게 한다.
 */
export interface CounselorBirth {
  name?: string
  birthDate: string
  birthTime: string
  birthTimeUnknown: boolean
  gender: 'male' | 'female'
  city?: string
  latitude?: number
  longitude?: number
  timeZone: string
}

export type LoadLifetimeResult =
  | { kind: 'login'; lang: 'ko' | 'en' }
  | { kind: 'no-birth'; lang: 'ko' | 'en' }
  | { kind: 'guest'; lang: 'ko' | 'en' }
  | { kind: 'rate-limited'; lang: 'ko' | 'en' }
  | ({ kind: 'ok'; lang: 'ko' | 'en'; counselorBirth: CounselorBirth } & AssembledLifetime)

// 쿼리파라미터로 들어온 생일 — 로그인 없이도 캘린더/인생흐름을 그 사람 기준으로
// 빌드한다(통합 리포트와 같은 규약: date/time/lat/lng/tz/gender).
export interface BirthOverride {
  birthDate: string
  /** 계산 앵커 (HH:MM). 시간 미상이면 정오 — birthTimeAnchor SSOT. */
  birthTime: string
  /** 시간 미상(?time= 생략/'00:00') — 표시에서 앵커 시각을 숨기고 삼주로 판정. */
  timeUnknown: boolean
  /** 출생지 미상(?lat/lng 없음·비숫자) — 좌표는 출생 타임존 기준점, ASC·MC·하우스 의존 신호 제외. */
  cityUnknown?: boolean
  gender: 'male' | 'female'
  latitude: number
  longitude: number
  timeZone: string
  place?: string
  name?: string
}

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

/** 빈 문자열은 '없음' — 링크 빌더가 빈 값을 실어도 시각·출생지 미상으로 흐른다. */
const blankToUndef = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)
/** 쿼리 좌표 — 빈 값은 없음, 그 밖은 숫자로 바꿔 공용 범위 스키마로(비숫자 → NaN → 거절). */
const coordinate = (schema: z.ZodNumber) =>
  z.preprocess((v) => {
    const b = blankToUndef(v)
    return typeof b === 'string' ? Number(b) : b
  }, schema.optional())

/** 표시용 텍스트 상한(코드 포인트) — BirthInfoModal 이름 입력(maxLength 64)과 저장 도시 이름. */
const BIRTH_NAME_MAX = 64
const BIRTH_PLACE_MAX = 120
/**
 * 표시용 텍스트(이름 · 출생지) — 빈 값은 없음, 넘치면 `max` 자(코드 포인트)로 자른다. 길이
 * 때문에 override 전체가 무효가 되면 앱이 만든 링크(buildReportBirthQuery 는 이름 64자 ·
 * 저장된 도시를 길이 제한 없이 싣는다)가 게스트 BirthGate 루프 · /api/calendar/day 422 로 막힌다.
 */
const displayText = (max: number) =>
  z.preprocess((v) => {
    const b = blankToUndef(v)
    return typeof b === 'string' ? Array.from(b).slice(0, max).join('') : b
  }, z.string().optional())

/**
 * 생일 override 쿼리 스키마 — 공용 zod 원시 스키마(dateSchema 1900..올해 · latitude/longitude 범위 ·
 * IANA 타임존)를 그대로 쓴다. /calendar · /destiny 페이지와 /api/calendar/day 가 같은 검사를
 * 거친다: 범위 밖 입력이 엔진 RangeError(500)까지 가지 않게. 계산에 쓰는 필드
 * (date/time/tu/lat/lng/tz/gender)만 엄격히 거르고, 표시용 name/place 는 잘라서 받는다.
 */
export const birthOverrideQuerySchema = z.object({
  date: dateSchema,
  // 시각 문법은 공용 timeSchema('HH:MM' · 'HH:MM AM/PM') — 프로필 PATCH 가 'HH:MM PM' 을 그대로
  // 저장하고 buildReportBirthQuery 가 그 값을 ?time= 에 싣는다. 24h 전용 정규식이면 그 링크가
  // 게스트 BirthGate 루프 · /api/calendar/day 422 로 막혔다. 엔진은 parseHourMinute 로 정규화한다.
  time: z.preprocess(blankToUndef, timeSchema.optional()),
  tu: z.preprocess(blankToUndef, z.string().max(8).optional()),
  lat: coordinate(latitudeSchema),
  lng: coordinate(longitudeSchema),
  tz: z.preprocess(blankToUndef, timezoneSchema.optional()),
  gender: z.preprocess(blankToUndef, z.string().max(16).optional()),
  place: displayText(BIRTH_PLACE_MAX),
  name: displayText(BIRTH_NAME_MAX),
})

export type BirthOverrideParse =
  /** date 가 없다 — 세션(로그인 사용자) 또는 게스트 경로. */
  | { kind: 'none' }
  /** override 쿼리가 있지만 검사에 걸렸다 — API 는 422, 페이지는 override 없음으로. */
  | { kind: 'invalid'; issues: Array<{ path: string; message: string }> }
  | { kind: 'ok'; override: BirthOverride }

/**
 * 출생지 이름이 없을 때의 상단 줄 라벨. 도시 미상 → '출생지 모름'(위치 의존 결론을 안 낸다),
 * 좌표만 있으면 그 좌표(예: '32.72°N, 117.16°W'). 출생 tz 의 도시 이름을 출생지처럼 쓰지
 * 않는다 — 샌디에이고 좌표가 'Los Angeles', 보스턴이 'New York', Etc/GMT+5 가 'GMT+5' 로
 * 나왔다(calendar-fix 리뷰 5번). tz 는 날짜 기준 안내(MonthTier date-basis)에서 시간대로만.
 */
export function placeFallbackLabel(
  cityUnknown: boolean,
  coords: { latitude: number; longitude: number } | null | undefined,
  lang: 'ko' | 'en'
): string {
  const unknown = lang === 'en' ? 'Place unknown' : '출생지 모름'
  if (cityUnknown || !coords) return unknown
  const { latitude: lat, longitude: lon } = coords
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return unknown
  const deg = (v: number, pos: string, neg: string) =>
    `${Math.abs(v).toFixed(2)}°${v < 0 ? neg : pos}`
  return `${deg(lat, 'N', 'S')}, ${deg(lon, 'E', 'W')}`
}

/**
 * 아직 오지 않은 출생일인가 — 지구상 가장 이른 시간대(UTC+14)의 오늘보다 뒤면 미래.
 * 공용 dateSchema 는 연도(1900..올해)만 봐서 올해 안의 미래 날짜(예: 오늘이 12-09 인데
 * 12-31)와 내년 이후 출생이 차트로 계산됐다(감사 ui-run-08). now 는 주입 가능.
 */
export function isFutureBirthDate(dateIso: string, now: Date = new Date()): boolean {
  const latestToday = new Date(now.getTime() + 14 * 3_600_000).toISOString().slice(0, 10)
  return dateIso > latestToday
}

// searchParams → BirthOverride. date 가 있어야 override 로 인정한다(없으면 'none').
export function parseBirthOverrideQuery(sp: SP, now: Date = new Date()): BirthOverrideParse {
  const rawDate = one(sp.date)
  if (!rawDate || !rawDate.trim()) return { kind: 'none' }
  const parsed = birthOverrideQuerySchema.safeParse({
    date: rawDate,
    time: one(sp.time),
    tu: one(sp.tu),
    lat: one(sp.lat),
    lng: one(sp.lng),
    tz: one(sp.tz),
    gender: one(sp.gender),
    place: one(sp.place),
    name: one(sp.name),
  })
  if (!parsed.success) {
    return {
      kind: 'invalid',
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    }
  }
  const q = parsed.data
  if (isFutureBirthDate(q.date, now)) {
    return { kind: 'invalid', issues: [{ path: 'date', message: 'Birth date is in the future' }] }
  }
  const lat = q.lat
  const lng = q.lng
  const hasCoords = lat !== undefined && lng !== undefined
  // 시간 미상 → 정오 앵커(SSOT, tri-state). ?tu=1|0 명시 플래그가 있으면 신뢰
  // (tu=0 + time=00:00 = 실제 자정 출생 → 자정 그대로 계산), 없으면 레거시
  // 휴리스틱(생략/'00:00' = 미상 — 자정 그대로 계산하면 진태양시 보정으로
  // 일주가 전날로 밀린다).
  const tuFlag = q.tu === '1' ? true : q.tu === '0' ? false : undefined
  const timeAnchor = resolveBirthTimeAnchor(q.time, tuFlag)
  // 출생 타임존 resolver — ?tz → 출생 좌표(?lat·?lng)의 tz → 사주 기준 존.
  const timeZone = resolveBirthTimezone(
    { timezone: q.tz, latitude: lat, longitude: lng },
    { context: 'calendar' }
  )
  return {
    kind: 'ok',
    override: {
      birthDate: q.date,
      birthTime: timeAnchor.time,
      timeUnknown: timeAnchor.timeUnknown,
      cityUnknown: !hasCoords,
      gender: q.gender === 'female' ? 'female' : 'male',
      // 좌표 미상 → 출생 타임존의 기준점(Asia/Seoul = 서울 기본값). 비한국 tz 에 서울
      // 경도를 붙이면 시주가 ~15시간 밀렸다(엔진 감사 SAJU-9, OD-2).
      latitude: hasCoords ? lat : defaultLatitudeFor(timeZone),
      longitude: hasCoords ? lng : defaultLongitudeFor(timeZone),
      timeZone,
      place: q.place || undefined,
      name: q.name || undefined,
    },
  }
}

/**
 * 페이지 경로(/calendar · /destiny) — 검사를 통과한 override 만. 검사에 걸린 쿼리는 override
 * 없음으로 본다(세션 본명 또는 생년월일 입력 게이트) — 깨진 링크가 페이지를 죽이지 않는다.
 */
export function parseBirthOverride(sp: SP): BirthOverride | null {
  const r = parseBirthOverrideQuery(sp)
  if (r.kind === 'invalid') {
    logger.warn('[calendar] invalid birth override query — ignored', {
      fields: r.issues.map((i) => i.path),
    })
  }
  return r.kind === 'ok' ? r.override : null
}

export interface BirthInput {
  birthDate: string
  birthTime: string
  gender: 'male' | 'female'
  latitude: number
  longitude: number
  timeZone: string
  /** 출생시각 미상 — birthTime 은 정오 앵커, 사주는 삼주(CONVENTIONS §5). */
  birthTimeUnknown?: boolean
  /** 출생지 미상 — 좌표 기본값. 점성 ASC·MC·하우스 의존 신호 제외. */
  birthCityUnknown?: boolean
}

export type SessionBirthResult =
  | { kind: 'anonymous' }
  | { kind: 'no-birth' }
  | {
      kind: 'ok'
      birth: BirthInput
      timeUnknown: boolean
      place: string | null
      /** 계정 이름(User.name) — 상담사 CTA 가 싣는다. /api/me/profile 의 name 과 같은 값. */
      name: string | null
    }

/**
 * 세션(로그인 사용자)의 저장된 본명 — loadTierData 와 /api/calendar/day 가 공유.
 * 익명이면 'anonymous', 프로필 미완성이면 'no-birth'.
 */
export async function loadSessionBirth(): Promise<SessionBirthResult> {
  const session = await getServerSession()
  if (!session?.user?.id) return { kind: 'anonymous' }

  const userRow = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      profile: {
        select: {
          birthDate: true,
          birthTime: true,
          birthTimeUnknown: true,
          gender: true,
          birthCity: true,
          latitude: true,
          longitude: true,
          tzId: true,
        },
      },
    },
  })
  const profile = userRow?.profile
  // 프로필 → 본명 입력 단일 규칙(profileToCalendarBirth) — "오늘의 큰 날" 푸시
  // (cron/keyday-push)와 같은 함수라 두 경로의 본명·birthKey 가 같다(엔진 감사 F1).
  // 시간 모름 → 정오 앵커(SSOT: birthTimeAnchor, tri-state). DB 명시 플래그가
  // 있으면 신뢰(false + '00:00' = 실제 자정 출생), NULL(레거시 행)이면
  // '00:00'=미상 휴리스틱. 예전엔 프로필 '00:00' 이 그대로 계산돼, 같은
  // 사용자가 딥링크(정오 폴백)로 들어오면 당일 일주·세션 진입이면 전날 일주를
  // 보는 자기모순이 있었다.
  const birth = profileToCalendarBirth(profile)
  if (!birth || !profile) return { kind: 'no-birth' }

  return {
    kind: 'ok',
    birth,
    timeUnknown: birth.birthTimeUnknown === true,
    place: profile.birthCity || null,
    name: userRow?.name?.trim() || null,
  }
}

// 상단 줄 출생 표기 — 순수 함수라 서버 의존 없는 birthLine.ts 에 두고 여기서 다시 내보낸다
// (예시 화면 sample.ts·생년월일 입력 카드가 같은 표기를 쓴다).
export { formatBirthLine }

/** 공용 본명 가드 — override(IP 한도) 또는 세션 본명. 두 로더가 공유. */
type BirthGuardResult =
  | { kind: 'guest' }
  | { kind: 'no-birth' }
  | { kind: 'rate-limited' }
  | {
      kind: 'ok'
      birth: BirthInput
      timeUnknown: boolean
      place: string
      /** 사용자가 준 도시 이름(없으면 undefined) — 표시 기본값('Seoul' 등)과 구분. */
      city?: string
      name?: string
    }

async function resolveBirthGuard(
  override: BirthOverride | null | undefined,
  lang: 'ko' | 'en'
): Promise<BirthGuardResult> {
  if (override) {
    // 익명 override 빌드는 인증·rate-limit 없이 ?date=&lat= 변주로 무한 풀빌드
    // + 캐시 행 증식을 유발할 수 있다(DoS). IP 당 한도를 둔다 — 정상 '다른 사람
    // 보기'는 분당 수 회라 영향 없고, 스크립트 남용만 막는다.
    // Redis 없으면 fail-open(상태 없이는 제한 불가) — graceful.
    const ip = getClientIp(await headers())
    const rl = await rateLimit(`tier-override:${ip}`, { limit: 20, windowSeconds: 60 })
    if (!rl.allowed) return { kind: 'rate-limited' }
    return {
      kind: 'ok',
      birth: {
        birthDate: override.birthDate,
        birthTime: override.birthTime,
        gender: override.gender,
        latitude: override.latitude,
        longitude: override.longitude,
        timeZone: override.timeZone,
        birthTimeUnknown: override.timeUnknown,
        birthCityUnknown: override.cityUnknown,
      },
      timeUnknown: override.timeUnknown,
      // 장소 이름이 없으면 '서울'로 지어내지 않는다(감사 ui-run-06) — 도시 미상이면
      // '출생지 모름', 좌표만 있으면 그 좌표.
      place: override.place || placeFallbackLabel(override.cityUnknown === true, override, lang),
      city: override.place || undefined,
      name: override.name || undefined,
    }
  }
  const resolved = await loadSessionBirth()
  // 익명 + 무입력 — 임의 샘플로 풀이를 띄우지 않고 생년월일 입력 게이트로.
  // localStorage 에 저장된 생일이 있으면 클라이언트가 ?date=... 를 붙여
  // 자동으로 다시 연다(통합 리포트와 동일 규약).
  if (resolved.kind === 'anonymous') return { kind: 'guest' }
  if (resolved.kind === 'no-birth') return { kind: 'no-birth' }
  return {
    kind: 'ok',
    birth: resolved.birth,
    timeUnknown: resolved.timeUnknown,
    place:
      resolved.place ||
      placeFallbackLabel(resolved.birth.birthCityUnknown === true, resolved.birth, lang),
    city: resolved.place || undefined,
    // 로그인 사용자의 CTA 링크에도 이름 — 링크에 출생 정보가 있으면 상담사는 /api/me/profile
    // 폴백을 건너뛰어(hasUrlBirthInfo) 이름 없이 세션을 열었다(calendar-fix 리뷰 4번).
    name: resolved.name || undefined,
  }
}

/**
 * 로그인 + 본명 가드를 통과하면 어셈블된 tier 데이터를, 아니면 fallback 종류를
 * 반환한다. 서버 컴포넌트(page.tsx)는 결과 kind 로 분기만 하면 된다.
 *
 * `now` 주입점 — 기본은 호출 시점(new Date()). 프로덕션은 그대로, 테스트는 고정해
 * 같은 입력이면 같은 결과가 나오게 한다(결정론 규약).
 */
export async function loadTierData(
  override?: BirthOverride | null,
  now: Date = new Date(),
  /**
   * plain: 쉬운 달력(CALENDAR_V2) — 하루 시트를 월 셀에서 만들므로 그 하루의 evidence 빌드
   * (getFocusDayCell)와 다음 달 셀을 건너뛴다. 다음 달은 클라이언트가 필요할 때 받는다.
   */
  opts: { plain?: boolean } = {}
): Promise<LoadTierResult> {
  const lang = await detectServerLocale()

  const guard = await resolveBirthGuard(override, lang)
  if (guard.kind === 'guest') return { kind: 'guest', lang }
  if (guard.kind === 'no-birth') return { kind: 'no-birth', lang }
  if (guard.kind === 'rate-limited') return { kind: 'rate-limited', lang }
  const BIRTH = guard.birth
  const place = guard.place
  const BIRTH_YEAR = Number(BIRTH.birthDate.split('-')[0])

  // '오늘' — 사용자 출생 타임존 기준(서버 UTC 와 무관하게 날짜 일관).
  // now 단일 기준: 주입된 같은 인스턴트로 '오늘'을 정하고 deriver(currentManAge)까지
  // 흘려 "현재 단계"가 TARGET_* 와 같은 날짜를 보게 한다(currentManAge 가
  // birthTimeZone 으로 포맷). 예전엔 new Date() 와 getNowInTimezone() 이 시계를
  // 따로 읽어 자정 경계에서 둘이 다른 날을 볼 수 있었다.
  const today = getNowInTimezone(BIRTH.timeZone, now)
  const TARGET_YEAR = today.year
  const TARGET_MONTH = today.month
  const TARGET_DAY = today.day
  const targetDayIso = formatDateString(today.year, today.month, today.day)

  // 같은 now 로 본명을 짓는다 — 대운 목록 길이(만 100세+)가 서버 시계가 아니라 이 순간을 본다.
  const natal = await getOrBuildNatalContext({ ...BIRTH, now })
  // 캘린더는 그 달만 빌드. evidence 가 필요한 그 하루는 따로(focusDayCell).
  // 오늘+7일이 월을 넘으면 다음 달 cells 도 얹는다 — "다가오는 7일"이 월 경계에서
  // 잘려 다음 달 초 큰 날이 안 보이던 문제(감사 #13).
  const lastDayOfMonth = new Date(Date.UTC(TARGET_YEAR, TARGET_MONTH, 0)).getUTCDate()
  const needNextMonth = TARGET_DAY + 7 > lastDayOfMonth
  const [nmY, nmM] = TARGET_MONTH === 12 ? [TARGET_YEAR + 1, 1] : [TARGET_YEAR, TARGET_MONTH + 1]
  const [cells, focusDayCell, nextMonthCells] = await Promise.all([
    getOrBuildMonthCells(BIRTH, natal, TARGET_YEAR, TARGET_MONTH, { includeEvidence: false }),
    opts.plain ? Promise.resolve(null) : getFocusDayCell(BIRTH, natal, targetDayIso),
    needNextMonth && !opts.plain
      ? getOrBuildMonthCells(BIRTH, natal, nmY, nmM, { includeEvidence: false })
      : Promise.resolve(undefined),
  ])

  const birthDisplay = formatBirthLine(BIRTH.birthDate, BIRTH.birthTime, guard.timeUnknown, lang)

  const assembled = await assembleTiers({
    natal,
    cells,
    lang,
    birthYear: BIRTH_YEAR,
    targetYear: TARGET_YEAR,
    targetMonth: TARGET_MONTH,
    targetDay: TARGET_DAY,
    targetDayIso,
    sex: BIRTH.gender === 'female' ? '여' : '남',
    birthDisplay,
    whoBirthLine: birthDisplay,
    place,
    focusDayCell,
    now,
    // 캘린더는 항상 'month' — 인생 곡선(90년) 계산을 건너뛴다(진입 속도). 인생
    // 전체는 별도 loadLifetimeData 경로가 담당.
    scope: 'month',
    nextMonthCells,
  })

  return {
    kind: 'ok',
    lang,
    counselorBirth: toCounselorBirth(guard),
    engine: { birth: BIRTH, natal, cells, todayIso: targetDayIso, timeUnknown: guard.timeUnknown },
    ...assembled,
  }
}

/** 가드를 통과한 그 사람 → 상담사 CTA 가 실을 출생 정보(캘린더·인생 흐름 공용). */
function toCounselorBirth(guard: Extract<BirthGuardResult, { kind: 'ok' }>): CounselorBirth {
  const BIRTH = guard.birth
  return {
    name: guard.name,
    birthDate: BIRTH.birthDate,
    birthTime: BIRTH.birthTime,
    birthTimeUnknown: guard.timeUnknown,
    gender: BIRTH.gender,
    city: guard.city,
    ...(BIRTH.birthCityUnknown ? {} : { latitude: BIRTH.latitude, longitude: BIRTH.longitude }),
    timeZone: BIRTH.timeZone,
  }
}

/**
 * /destiny(인생 흐름) 전용 경량 로더 — 연 cells 풀빌드 없이 natal 캐시 +
 * assembleLifetime 만. 예전엔 loadTierData('year')를 공유해 콜드 ~8초(연 셀
 * 2.9s 계산 + ~39MB 캐시 행 왕복)를 냈지만, 인생 티어는 연 cells 를 전혀 쓰지
 * 않는다(감사 의존성 표) — 이 로더는 ~0.4s(콜드)/~0.1s(natal 웜)로 같은 화면을
 * 만든다. 결과는 birthKey 순수 파생이라 DB 캐시도 두지 않는다.
 *
 * `now` 주입점 — loadTierData 와 같은 규약(기본 new Date(), 테스트는 고정).
 */
export async function loadLifetimeData(
  override?: BirthOverride | null,
  now: Date = new Date()
): Promise<LoadLifetimeResult> {
  const lang = await detectServerLocale()

  const guard = await resolveBirthGuard(override, lang)
  if (guard.kind === 'guest') return { kind: 'guest', lang }
  if (guard.kind === 'no-birth') return { kind: 'no-birth', lang }
  if (guard.kind === 'rate-limited') return { kind: 'rate-limited', lang }
  const BIRTH = guard.birth
  const place = guard.place
  const BIRTH_YEAR = Number(BIRTH.birthDate.split('-')[0])

  const today = getNowInTimezone(BIRTH.timeZone, now)
  const todayIso = formatDateString(today.year, today.month, today.day)

  // 같은 now 로 본명을 짓는다 — 대운 목록 길이(만 100세+)가 서버 시계가 아니라 이 순간을 본다.
  const natal = await getOrBuildNatalContext({ ...BIRTH, now })
  const birthDisplay = formatBirthLine(BIRTH.birthDate, BIRTH.birthTime, guard.timeUnknown, lang)
  // 오늘 1일 evidence 셀 — 대운층 사주×점성 교차 원천(연 셀은 여전히 안 빌드).
  // /calendar 와 같은 캐시(getFocusDayCell)라 두 화면 방문 시 공유된다.
  // await 하지 않고 Promise 로 넘겨 assembleLifetime 의 ephemeris 병렬 구간과 겹친다
  // (콜드 스타트에서 순차 대기 제거). 실패는 null 폴백 → decadeCross 만 생략.
  const focusDayCell = getFocusDayCell(BIRTH, natal, todayIso).catch(() => null)

  const assembled = await assembleLifetime({
    natal,
    lang,
    birthYear: BIRTH_YEAR,
    targetYear: today.year,
    sex: BIRTH.gender === 'female' ? '여' : '남',
    birthDisplay,
    whoBirthLine: birthDisplay,
    place,
    now,
    todayIso,
    focusDayCell,
  })

  // 인생 흐름 CTA 도 이 화면이 그린 사람을 싣는다(?date= override 때 localStorage 의 다른
  // 사람으로 상담이 열리지 않게 — 캘린더 consistency-10 과 같은 규약).
  return { kind: 'ok', lang, counselorBirth: toCounselorBirth(guard), ...assembled }
}
