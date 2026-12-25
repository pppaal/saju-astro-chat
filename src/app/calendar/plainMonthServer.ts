/* ============================================================
   쉬운 달력(CALENDAR_V2) 서버 glue — 엔진 월 티어 → PlainMonth.
   ───────────────────────────────────────────────────────────
   판단은 전부 엔진(assembleTiers · day cross v2)이 한다. 여기선
   (1) 그 달의 정확한 달 위상 경계를 하루를 세는 존으로 구하고(Swiss Ephemeris),
   (2) 순수 빌더 buildPlainMonth 에 넘기고,
   (3) 결과(그 달 화면 모델)를 사람 · 달 · 로케일 · 배포마다 한 행으로 캐시한다(압축해 ~23 KB).

   PlainMonth 는 오늘과 무관하다 — 오늘에 따라 달라지는 말은 화면이 todayIso 로 붙인다.
   (같은 사람 · 같은 달을 now 5개 × 펼침일 3개로 빌드해 sha1 이 모두 같았다: 사람 3 · 달 2.)
   그래서 캐시 행은 달 단위이고, 반복 방문은 이 작은 행 하나만 읽는다(본명 · 월 셀 계산과 월 티어
   어셈블을 건너뛴다 — perf 보고 권고 3). 이 행이 남으면 월 셀은 남기지 않는다 — 다시 읽을 사람이 없다.

   캐시 키에는 배포 태그(VERCEL_GIT_COMMIT_SHA)를 접는다. PlainMonth 에는 엔진 버전으로
   잡히지 않는 것(어셈블 시점 deriver · 문구 표)이 구워지므로, 배포가 바뀌면 행도 새로 만든다.
   태그가 없으면(로컬 · CI) 쉬운 달력 행은 캐시하지 않는다 — 늘 셀에서 만든다.

   하루 기준(date basis, 오너 옵션 D): 하루를 세는 존 = 지금 있는 곳(dp_tz 쿠키 → IP 존 헤더) 또는
   보는 사람이 고른 태어난 곳(dp_basis=birth). 본명은 늘 태어난 곳이다. 그 존이 태어난 곳과 다를 때만
   엔진에 셀 위치를 넘기고 캐시 키에 존을 접는다 — 태어난 곳에서 보는 사람의 행 · 출력은 예전과 같다.

   `now` 주입점 — 기본 new Date(). 시계는 한 번만 읽는다.
   ============================================================ */

import { assembleMonthTiers } from './assembleTiers'
import {
  getOrBuildDerivedRow,
  getOrBuildMonthCells,
  getOrBuildNatalContext,
  readDerivedRow,
  type DeferWrite,
} from '@/lib/calendar-engine/persistence'
import { monthSky } from '@/lib/calendar-engine/daySky'
import { phaseBoundaries } from '@/lib/calendar-engine/lunations'
import { buildPlainMonth, type PlainNatal } from '@/lib/calendar-engine/plain/buildPlainMonth'
import { evidenceNatalOf } from '@/lib/calendar-engine/plain/dayCrossOfCell'
import { natalBalanceStability, natalPillarStability } from '@/lib/destiny/natalStability'
import { logger } from '@/lib/logger'
import { addMonths } from '@/lib/calendar-engine/plain/plainWords'
import { zoneCity } from '@/lib/calendar-engine/plain/dayCrossWords'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { lunarYearAnimal } from '@/lib/calendar-engine/plain/lunarYearAnimal'
import { detectServerLocale } from '@/i18n/server'
import { getNowInTimezone, formatDateString } from '@/lib/datetime/timezone'
import {
  resolveDayZone,
  strictIanaZone,
  zoneAliases,
  type DayZoneInput,
} from '@/lib/datetime/dayBasis'
import { rateLimit } from '@/lib/cache/redis-rate-limit'
import { cellLocationFor } from '@/lib/calendar-engine/cellLocation'
import {
  overrideBirth,
  resolveBirthGuard,
  toCounselorBirth,
  formatBirthLine,
  type BirthInput,
  type BirthOverride,
  type CounselorBirth,
} from './loadTierData'
import type { AppLocale } from '@/i18n/localeSwitch'
import type { NatalContext } from '@/lib/calendar-engine/context/types'
import type { CalendarCell } from '@/lib/calendar-engine/types'
import type { DestinyMonth } from '@/types/calendar'
import type {
  PlainCalendarModel,
  PlainDayBasis,
  PlainMonth,
} from '@/lib/calendar-engine/plain/plainTypes'

/** 달력이 이동할 수 있는 범위 — 오늘이 든 달 ±12달. */
export const PLAIN_MONTH_RANGE = 12

/**
 * 쉬운 달력 캐시 행의 모양 버전 — PlainMonth 타입이 바뀌면 올린다(배포 태그와 함께 키에 접힌다).
 * p2: 'Why this mark' 근거(PlainDay.ev) · 달의 'Your chart in plain words'(chart), caption 제거.
 * p3: 기술 접힘(why.details · 달 details)이 'For checking against an almanac' — EN 은 쉬운 말만
 *     (간지는 'Yin Wood Ox', 한자 · 한글 · 로마자 · 엔진 이름 · 점수 없이). 판정 필드는 그대로.
 * p4: 하루 한 문장 'Why:'(ev.because — 카드가 고른 사주 줄 · 점성 줄을 말 표로), 달력 메모에도
 *     그 줄. 판정 필드는 그대로.
 * p5: 압축 달력 — 하루 줄의 틀 없는 글(PlainDay.lineParts)과 짧은 'Why:'(ev.because.short).
 *     둘 다 선택 필드라 옛 행도 그려지지만(화면이 line · because.text 로 되돌아간다) 새 글을 바로
 *     보이게 올린다. 판정 필드 · line · because.text 는 그대로.
 * p6: 출생시각을 모르고 그날 태양이 사인을 넘은 차트는 'Your chart in plain words' 의 태양 줄에
 *     두 사인을 함께 말한다. 시각을 아는 차트의 행은 그대로.
 * p7: 할 일 하나 · 그만둘 일 하나와 저마다의 이유(PlainDay.acts), 나는 누구고 이번 달은 무엇을 하면
 *     되는가(PlainMonth.key), 이름 있는 날(크리스마스이브 · 핼러윈 …), 최고의 날의 주중 대안, 모두에게
 *     같은 이유의 표시(PlainReason.everyone). almanac 접힘(why.details · 달 details)은 없앴다. 판정
 *     필드는 그대로.
 * p8: '어떤 날이 필요하세요?' — 여섯 가지 일마다 맞는 날과 피할 날, 저마다의 이유(PlainMonth.purposes).
 *     선택 필드. 하루의 글은 규칙 넷이 바뀌었다: 작은 할 일도 표시의 이유를 함께 싣고(날의 이름만은
 *     이유가 아니다), 이유 속 띠에는 쉬는 날에도 삶의 부분을 붙이고, 이름 있는 이유가 없는 표시는
 *     목록이 있는 곳을 말하고, 일(학교)과 부딪치는 평일에는 회의 줄이 없다. 최고의 날을 못 쓸 때의 다른 날은
 *     따로 선다(PlainDay.acts.next): 지난 날에는 화면이 뺀다. 달력이 그 일의 이름을 붙인 날에는 표가 있고
 *     (PurposeDay.own), 같은 이유의 두 번째 날은 앞머리만 있다(again). 판정 필드는 그대로.
 * p9: 날마다 열세 종류 중 하나(PlainDay.acts.kind · side · young)와 그 이유 두 줄(sajuWhy · skyWhy), 무엇이
 *     이유인지(basis)와 덧붙는 줄(skyExtra · note). 쉬는 날에도 이름이 있다(title). 할 일 · 그만둘 일은 주제가
 *     아니라 종류로 나뉜다(DayAct.kind). 목록에 운동과 여행이 더 있다(PurposeId sport · travel, DayPurpose.kind ·
 *     hint · empty). 옛 행에는 이 필드가 없다: 화면은 kind 가 없으면 그림 없이 그린다. 판정 필드는 그대로.
 */
export const PLAIN_MONTH_ROW_VERSION = 'p9'

/**
 * 배포 태그 — 이 배포의 커밋(Vercel 시스템 변수 VERCEL_GIT_COMMIT_SHA, 빌드 · 실행 모두 노출).
 * 없으면 null: 쉬운 달력 행을 캐시하지 않는다(문구가 바뀐 코드가 옛 행을 읽지 않게).
 */
export function plainCacheTag(
  env: Record<string, string | undefined> = process.env
): string | null {
  const sha = (env.VERCEL_GIT_COMMIT_SHA ?? '').trim()
  return /^[0-9a-f]{7,40}$/i.test(sha) ? sha.slice(0, 12).toLowerCase() : null
}

/**
 * 캐시 행 monthKey 의 뒷부분 — 'plain:2026-12:en:p5:<배포>'(앞에는 CALENDAR_ROW_PREFIX 가 붙는다). 월 셀
 * 'YYYY-MM:' 과 형태가 다르다.
 * 하루를 세는 존이 태어난 곳과 다를 때만(`cellZone`, 검사를 통과한 정식 IANA) 앞에 존을 접는다:
 * 'plain@America/Los_Angeles:2026-12:en:p5:<배포>' — 태어난 곳의 키는 예전과 같다.
 */
export function plainRowKey(
  ym: string,
  locale: AppLocale,
  tag: string,
  cellZone?: string | null
): string {
  return `${plainRowPrefix(ym, locale, cellZone)}${PLAIN_MONTH_ROW_VERSION}:${tag}`
}

/**
 * 같은 사람 · 달 · 로케일(· 존)의 쉬운 달력 행 접두 — 새 배포의 행을 쓸 때 지난 배포 행을 지운다.
 * 존이 있는 접두는 'plain@' 로 시작해 태어난 곳의 접두('plain:')와 겹치지 않는다(서로 지우지 않는다).
 */
export function plainRowPrefix(ym: string, locale: AppLocale, cellZone?: string | null): string {
  return cellZone ? `plain@${cellZone}:${ym}:${locale}:` : `plain:${ym}:${locale}:`
}

/**
 * 다른 달 fetch 에 실을 생일 쿼리 — 검사를 통과한 override 의 계산 필드만(review F3).
 * name · place · utm 같은 주소창 값은 싣지 않는다. 같은 스키마로 다시 읽으면 같은 override
 * (표시용 name · place 제외)가 나온다: 시간 미상은 tu=1 로 정오 앵커, 출생지 미상은 좌표 없이.
 */
export function overrideFetchParams(o: BirthOverride): Record<string, string> {
  const q: Record<string, string> = { date: o.birthDate, tu: o.timeUnknown ? '1' : '0' }
  if (!o.timeUnknown) q.time = o.birthTime
  if (!o.cityUnknown) {
    q.lat = String(o.latitude)
    q.lng = String(o.longitude)
  }
  q.tz = o.timeZone
  q.gender = o.gender
  return q
}

/** 그 달의 삭 · 망(정확한 순간) — 존 차이를 덮게 앞뒤 2일 여유. */
function lunationsFor(ym: string, timeZone: string) {
  const [y, m] = ym.split('-').map(Number)
  return phaseBoundaries(
    Date.UTC(y, m - 1, 1) - 2 * 86_400_000,
    Date.UTC(y, m, 1) + 2 * 86_400_000,
    timeZone
  )
}

/**
 * 출생시각 미상일 때 도움 되는 오행이 모든 출생 시각에서 같은가(natalBalanceStability, 본명-순수 ·
 * 기억됨). 시각을 알면 true. 계산이 실패하면 false — 수월한 시간을 감추는 쪽(보수적)으로.
 */
export function balanceStableFor(birth: BirthInput, timeUnknown: boolean): boolean {
  if (!timeUnknown) return true
  try {
    return natalBalanceStability({
      birthDate: birth.birthDate,
      gender: birth.gender,
      timeZone: birth.timeZone,
      longitude: birth.longitude,
    }).stable
  } catch (err) {
    logger.warn('[calendar] balance stability failed', { err: String(err) })
    return false
  }
}

/** 본명 컨텍스트 → 쉬운 달력의 본명 입력(근거 카드 · 네 자리 · 그날의 이유). */
export function plainNatalOf(
  natal: NatalContext,
  birth: BirthInput,
  timeUnknown: boolean
): PlainNatal {
  const p = natal.saju.pillars
  const gz = (x: { heavenlyStem: { name: string }; earthlyBranch: { name: string } }) =>
    `${x.heavenlyStem.name}${x.earthlyBranch.name}`
  const chart = natal.astro.chart
  const sun = chart.planets.find((x) => x.name === 'Sun')
  const moon = chart.planets.find((x) => x.name === 'Moon')
  const evidence = evidenceNatalOf(natal)
  let pillarAlts: PlainNatal['pillarAlts'] = []
  if (timeUnknown) {
    try {
      pillarAlts = natalPillarStability({
        birthDate: birth.birthDate,
        gender: birth.gender,
        timeZone: birth.timeZone,
        longitude: birth.longitude,
      }).pillars.map(({ pillar, alt, switchHm, altBefore }) => ({
        pillar,
        alt,
        switchHm,
        altBefore,
      }))
    } catch (err) {
      logger.warn('[calendar] pillar stability failed', { err: String(err) })
    }
  }
  return {
    evidence,
    pillars: {
      year: gz(p.year),
      month: gz(p.month),
      day: gz(p.day),
      ...(p.time ? { time: gz(p.time) } : {}),
    },
    sun: sun?.sign ?? '',
    ...(timeUnknown && natal.astro.signChanges?.Sun
      ? { sunChange: natal.astro.signChanges.Sun }
      : {}),
    moon: {
      sign: moon?.sign ?? '',
      degree: moon ? Math.round((moon.longitude % 30) * 100) / 100 : 0,
      speed: moon?.speed ?? 13.2,
    },
    asc: evidence.housesKnown ? chart.ascendant.sign : null,
    birthDate: birth.birthDate,
    birthTime: timeUnknown ? null : birth.birthTime,
    birthZone: birth.timeZone,
    pillarAlts,
  }
}

/** 'YYYY-MM' 의 모든 날짜. */
const datesOf = (ym: string): string[] => {
  const [y, m] = ym.split('-').map(Number)
  const len = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Array.from({ length: len }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)
}

/** 이미 어셈블한 월 티어(+ 그 달 셀) → PlainMonth. */
export function plainMonthFromAssembled(args: {
  locale: AppLocale
  month: DestinyMonth
  cells: readonly CalendarCell[]
  dayMasterStem: string
  timeZone: string
  timeUnknown: boolean
  balanceStable?: boolean
  natal?: PlainNatal | null
}): PlainMonth {
  const { natal } = args
  const facts = new Map(args.cells.map((c) => [c.datetime.slice(0, 10), c.dayFacts]))
  return buildPlainMonth({
    locale: args.locale,
    month: args.month,
    cells: args.cells,
    dayMasterStem: args.dayMasterStem,
    timeZone: args.timeZone,
    timeUnknown: args.timeUnknown,
    balanceStable: args.balanceStable,
    natal: args.natal ?? null,
    lunations: lunationsFor(args.month.ym, args.timeZone),
    ...(natal
      ? {
          sky: monthSky({
            dates: datesOf(args.month.ym),
            timeZone: args.timeZone,
            contactsOf: (iso) => facts.get(iso)?.contacts,
            natal,
          }),
        }
      : {}),
  })
}

export interface LoadPlainMonthArgs {
  birth: BirthInput
  /**
   * 본명 컨텍스트 — 캐시 행이 없을 때만 부른다(행이 있으면 본명 읽기도 건너뛴다). 부르면 월 셀
   * 행 읽기와 동시에 돈다(DB 왕복 1회 절약).
   */
  natal: () => Promise<NatalContext>
  ym: string
  locale: AppLocale
  timeUnknown: boolean
  now?: Date
  /** 캐시 쓰기를 응답 뒤로(페이지 · 라우트 = deferToAfter). 없으면 기다려 쓴다. */
  deferWrite?: DeferWrite
  /** 테스트 주입점 — 기본 plainCacheTag(). */
  cacheTag?: string | null
  /**
   * 하루를 세는 존(검사를 통과한 IANA) — 없거나 태어난 곳과 같으면 출생지(예전 그대로).
   * resolveDayZone(...).timeZone 을 넘긴다.
   */
  dayZone?: string | null
  /**
   * 계산을 시작하기 직전에 한 번 기다린다(행이 있으면 부르지 않는다). 한 달 계산은 수백 ms 동안 이
   * 프로세스의 한 줄을 차지한다 — 페이지는 여기서 이미 그린 화면을 먼저 내보낸다(letPageOut).
   */
  beforeBuild?: () => Promise<void>
  /** 이미 띄워 둔 캐시 행 읽기(readPlainMonthRow) — 다른 조회와 나란히 읽었을 때. */
  row?: PromiseLike<PlainMonth | null>
}

/** 이 사람 · 달 · 로케일 · 존의 캐시 행 키와 지난 배포 행 접두. 배포 태그가 없으면 null(캐시 안 함). */
function plainRowOf(
  args: Pick<LoadPlainMonthArgs, 'birth' | 'ym' | 'locale' | 'cacheTag' | 'dayZone'>
) {
  const tag = args.cacheTag === undefined ? plainCacheTag() : args.cacheTag
  if (!tag) return null
  const cellZone = cellLocationFor(args.birth.timeZone, args.dayZone)?.timeZone ?? null
  return {
    key: plainRowKey(args.ym, args.locale, tag, cellZone),
    stalePrefix: plainRowPrefix(args.ym, args.locale, cellZone),
  }
}

/**
 * 그 달의 캐시 행만 읽는다 — 계산하지 않는다. 없거나 못 읽으면 null(던지지 않는다). IP 한도처럼
 * *계산*을 지키는 조회와 나란히 띄우려고 나눴다: 행이 있으면 계산할 것이 없다.
 */
export async function readPlainMonthRow(
  args: Pick<LoadPlainMonthArgs, 'birth' | 'ym' | 'locale' | 'cacheTag' | 'dayZone' | 'now'>
): Promise<PlainMonth | null> {
  const row = plainRowOf(args)
  return row ? readDerivedRow<PlainMonth>(args.birth, row.key, args.now ?? new Date()) : null
}

/** 셀(DB 캐시 우선) → 월 티어(일 티어 없음) → PlainMonth. */
async function buildPlainMonthFresh(args: LoadPlainMonthArgs, now: Date): Promise<PlainMonth> {
  const [y, m] = args.ym.split('-').map(Number)
  await args.beforeBuild?.()
  const natalP = args.natal()
  // 하루를 세는 곳 — 태어난 곳과 다를 때만 셀 위치(월 셀 키도 그때만 달라진다).
  const cell = cellLocationFor(args.birth.timeZone, args.dayZone)
  const cells = await getOrBuildMonthCells(
    args.birth,
    natalP,
    y,
    m,
    cell ? { includeEvidence: false, cellLocation: cell } : { includeEvidence: false },
    {
      deferWrite: args.deferWrite,
      // 월 셀은 완성된 달보다 다섯 배 크고, 완성된 달이 남으면 아무도 다시 읽지 않는다. 배포 태그가
      // 없어 그 행을 못 남길 때만 셀을 남긴다(다시 쓸 수 있는 것이 그것뿐이다).
      store: !(args.cacheTag === undefined ? plainCacheTag() : args.cacheTag),
    }
  )
  const natal = await natalP
  // 펼침 기준일은 1일 — PlainMonth 는 펼침일 · now 와 무관하다(맨 위 주석의 확인).
  const assembled = await assembleMonthTiers({
    natal,
    cells,
    lang: args.locale,
    birthYear: Number(args.birth.birthDate.slice(0, 4)),
    targetYear: y,
    targetMonth: m,
    targetDay: 1,
    targetDayIso: `${args.ym}-01`,
    sex: args.birth.gender === 'female' ? '여' : '남',
    birthDisplay: '',
    whoBirthLine: '',
    place: '',
    focusDayCell: null,
    now,
    scope: 'month',
    ...(cell ? { dayTimeZone: cell.timeZone } : {}),
  })
  return plainMonthFromAssembled({
    locale: args.locale,
    month: assembled.month,
    cells,
    dayMasterStem: assembled.user.ilgan.hanja,
    timeZone: cell ? cell.timeZone : args.birth.timeZone,
    timeUnknown: args.timeUnknown,
    balanceStable: balanceStableFor(args.birth, args.timeUnknown),
    natal: plainNatalOf(natal, args.birth, args.timeUnknown),
  })
}

/**
 * 그 달 PlainMonth — 캐시 행(배포 태그가 있을 때) 우선, 없으면 셀에서 만든다.
 * 페이지(첫 달) · /api/calendar/month(다른 달) · 예시 화면이 모두 이 길을 쓴다 — 첫 화면의 달과
 * 이동한 달의 글 · 표시가 같은 규칙에서 나온다.
 */
export async function loadPlainMonth(args: LoadPlainMonthArgs): Promise<PlainMonth> {
  const now = args.now ?? new Date()
  const row = plainRowOf(args)
  if (!row) return buildPlainMonthFresh(args, now)
  return getOrBuildDerivedRow(args.birth, row.key, () => buildPlainMonthFresh(args, now), {
    now,
    deferWrite: args.deferWrite,
    stalePrefix: row.stalePrefix,
    ...(args.row ? { row: args.row } : {}),
  })
}

/** 본명 컨텍스트 지연 로더 — 같은 now 로(대운 목록 길이), 쓰기는 같은 연기 함수로. */
export function natalLoader(
  birth: BirthInput,
  now: Date,
  deferWrite?: DeferWrite
): () => Promise<NatalContext> {
  return () => getOrBuildNatalContext({ ...birth, now }, { deferWrite })
}

/** 머리글의 '내 차트' 줄 원본 — 'Apr 17, 1993, 7:13 AM · New York'. 틀과 달력이 같은 글을 쓴다. */
export function plainWho(
  birth: Pick<BirthInput, 'birthDate' | 'birthTime'>,
  timeUnknown: boolean,
  place: string,
  lang: 'ko' | 'en'
): string {
  const line = formatBirthLine(birth.birthDate, birth.birthTime, timeUnknown, lang)
  return [line, place].filter(Boolean).join(' · ')
}

/** 하루를 세는 존과 그 존의 오늘 — 페이지의 첫 틀(CalendarFrame)과 달력이 같은 값을 쓴다. 순수. */
export function plainToday(
  birthZone: string,
  viewer: Omit<DayZoneInput, 'birthZone'> | undefined,
  now: Date
): { dayZone: ReturnType<typeof resolveDayZone>; todayIso: string } {
  const dayZone = resolveDayZone({ ...viewer, birthZone })
  const t = getNowInTimezone(dayZone.timeZone, now)
  return { dayZone, todayIso: formatDateString(t.year, t.month, t.day) }
}

/**
 * 태어난 곳을 아직 모를 때(세션 본명을 읽기 전) 지금 있는 곳의 오늘 — 틀(CalendarFrame)만 쓴다.
 * 태어난 곳 시계를 골랐거나 지금 있는 곳을 모르면 null: 틀은 날짜를 비워 두고, 맞는 오늘은 달력이 그린다.
 */
export function viewerTodayIso(viewer: Omit<DayZoneInput, 'birthZone'>, now: Date): string | null {
  if (viewer.basisCookie === 'birth') return null
  const zone = strictIanaZone(viewer.cookieZone) ?? strictIanaZone(viewer.headerZone)
  return zone ? plainToday(zone, viewer, now).todayIso : null
}

/**
 * 하루 기준 → 화면 모델의 dayBasis. dayZone 이 없으면 태어난 곳만 아는 상태(바꿀 것이 없다).
 */
export function plainDayBasis(
  dayZone: ReturnType<typeof resolveDayZone>,
  locale: AppLocale
): PlainDayBasis {
  const aliases = zoneAliases(dayZone.hereZone)
  return {
    basis: dayZone.basis,
    role: dayZone.differs ? 'here' : 'born',
    birthZone: dayZone.birthZone,
    birthCity: zoneCity(dayZone.birthZone, locale),
    hereZone: dayZone.hereZone,
    hereCity: zoneCity(dayZone.hereZone, locale),
    hereInput: dayZone.hereInput,
    // 기기가 옛 이름을 내도 같은 곳으로 알아보게(쓸데없는 새로 받기 방지, 리뷰 CR6) — 있을 때만.
    ...(aliases.length ? { hereAliases: aliases } : {}),
    canSwitch: dayZone.canSwitch,
  }
}

/** 화면 모델 — 첫 달 하나와 이동 범위. */
export function plainCalendarModel(args: {
  locale: AppLocale
  todayIso: string
  timeZone: string
  /** 하루 기준(resolveDayZone). 없으면 timeZone 을 태어난 곳으로 본다(예전 그대로). */
  dayZone?: ReturnType<typeof resolveDayZone>
  timeUnknown: boolean
  /** 출생시각 미상일 때 도움 되는 오행이 시각과 무관한가(balanceStableFor). 시각을 알면 true. */
  balanceStable: boolean
  sample: boolean
  who: string
  months: PlainMonth[]
  /** 양력 생일 — 설 기준 띠(화면 풀이의 띠 이름 가드)만 여기서 읽는다. */
  birthDate?: string
}): PlainCalendarModel {
  const todayYm = args.todayIso.slice(0, 7)
  const lunarAnimal = args.birthDate ? lunarYearAnimal(args.birthDate) : null
  return {
    locale: args.locale,
    todayIso: args.todayIso,
    timeZone: args.timeZone,
    zone: zoneCity(args.timeZone, args.locale),
    dayBasis: plainDayBasis(
      args.dayZone ?? resolveDayZone({ birthZone: args.timeZone }),
      args.locale
    ),
    timeUnknown: args.timeUnknown,
    balanceStable: args.timeUnknown ? args.balanceStable : true,
    sample: args.sample,
    who: args.who,
    ...(lunarAnimal ? { lunarYearAnimal: lunarAnimal } : {}),
    months: args.months,
    minYm: addMonths(todayYm, -PLAIN_MONTH_RANGE),
    maxYm: addMonths(todayYm, PLAIN_MONTH_RANGE),
  }
}

/** 'YYYY-MM' 이 오늘이 든 달 ±12달 안의 실제 달인가. */
export function validPlainYm(ym: string, todayIso: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return false
  const todayYm = todayIso.slice(0, 7)
  return ym >= addMonths(todayYm, -PLAIN_MONTH_RANGE) && ym <= addMonths(todayYm, PLAIN_MONTH_RANGE)
}

export type LoadPlainCalendarResult =
  | { kind: 'no-birth'; lang: 'ko' | 'en' }
  | { kind: 'guest'; lang: 'ko' | 'en' }
  | { kind: 'rate-limited'; lang: 'ko' | 'en' }
  | {
      kind: 'ok'
      lang: 'ko' | 'en'
      counselorBirth: CounselorBirth
      model: PlainCalendarModel
      /** 다른 달 fetch 쿼리 — override 가 쓰였으면 그 계산 필드, 세션 본명이면 빈 객체. */
      fetchParams: Record<string, string>
    }

/**
 * /calendar(CALENDAR_V2) 서버 로더 — loadTierData 와 같은 가드(세션 본명 · override IP 한도 ·
 * 게스트 입력 게이트)를 거쳐, 오늘이 든 달의 PlainMonth 만 만든다. 예전 5-tier 화면의 일 티어 ·
 * 하루 근거 셀 · 다음 달 셀 · 인생 객체는 만들지 않는다(쉬운 달력은 하루 시트를 월 셀에서 만든다).
 */
export async function loadPlainCalendar(
  override: BirthOverride | null | undefined,
  now: Date = new Date(),
  opts: {
    deferWrite?: DeferWrite
    /** 계산 직전에 한 번(LoadPlainMonthArgs.beforeBuild) — 페이지가 틀을 먼저 내보낸다. */
    beforeBuild?: () => Promise<void>
    /**
     * 요청의 날것 하루 기준 값(dp_tz · dp_basis 쿠키, x-vercel-ip-timezone) — 페이지가 next/headers 로
     * 읽어 넘긴다. 없으면 태어난 곳(예전 그대로). birthZone 은 여기서 채운다.
     */
    viewer?: Omit<DayZoneInput, 'birthZone'>
  } = {}
): Promise<LoadPlainCalendarResult> {
  const lang = await detectServerLocale()
  const locale = plainLocale(lang)
  // 하루를 세는 존 — 지금 있는 곳(쿠키 → IP 존) 또는 고른 태어난 곳. '오늘' · 범위 · 달 위상이 따른다.
  const dayOf = (birth: BirthInput) => plainToday(birth.timeZone, opts.viewer, now)

  // override 는 누구인지 이미 안다 — IP 한도를 묻는 동안 캐시 행을 나란히 읽는다(먼 Redis 왕복 뒤에
  // DB 왕복이 줄 서지 않게). 한도 · 키 · 거절은 그대로고, 계산은 한도를 통과한 뒤에만 시작한다.
  // 거절되면 읽은 행은 버린다. 읽기는 던지지 않는다.
  const early = override ? overrideBirth(override) : null
  const earlyDay = early ? dayOf(early) : null
  const row =
    early && earlyDay
      ? readPlainMonthRow({
          birth: early,
          ym: earlyDay.todayIso.slice(0, 7),
          locale,
          now,
          dayZone: earlyDay.dayZone.timeZone,
        })
      : undefined

  const guard = await resolveBirthGuard(override, lang)
  if (guard.kind === 'guest') return { kind: 'guest', lang }
  if (guard.kind === 'no-birth') return { kind: 'no-birth', lang }
  if (guard.kind === 'rate-limited') return { kind: 'rate-limited', lang }

  const birth = guard.birth
  const { dayZone, todayIso } = dayOf(birth)
  const month = await loadPlainMonth({
    birth,
    natal: natalLoader(birth, now, opts.deferWrite),
    ym: todayIso.slice(0, 7),
    locale,
    timeUnknown: guard.timeUnknown,
    now,
    deferWrite: opts.deferWrite,
    beforeBuild: opts.beforeBuild,
    dayZone: dayZone.timeZone,
    row,
  })
  const model = plainCalendarModel({
    locale,
    todayIso,
    timeZone: dayZone.timeZone,
    dayZone,
    timeUnknown: guard.timeUnknown,
    balanceStable: balanceStableFor(birth, guard.timeUnknown),
    sample: false,
    who: plainWho(birth, guard.timeUnknown, guard.place, lang),
    months: [month],
    birthDate: birth.birthDate,
  })
  // 검사를 통과해 실제로 쓰인 override 만 싣는다 — 깨진 쿼리로 세션 본명을 보는 사람의 다음 달
  // fetch 가 422 로 막히지 않게(페이지는 깨진 override 를 무시하고 세션으로 간다).
  const fetchParams = override ? overrideFetchParams(override) : {}
  return { kind: 'ok', lang, counselorBirth: toCounselorBirth(guard), model, fetchParams }
}

// ── 예시 화면(/calendar/preview) — 같은 예시 인물의 같은 달은 프로세스 안에서 한 번만 ─────
// 예시는 같은 시계로 보는 모든 방문자에게 같다. 서버 인스턴스마다 (달, 로케일, 하루를 세는 존)
// 몇 개만 기억한다(엔진 버전 · 문구는 배포 단위로 고정이라 프로세스 수명 안에서는 바뀌지 않는다).
// 실패한 빌드는 잊는다.
const SAMPLE_MEMO_MAX = 12
const sampleMemo = new Map<string, Promise<PlainMonth>>()

export function memoizedSampleMonth(
  key: string,
  build: () => Promise<PlainMonth>
): Promise<PlainMonth> {
  const hit = sampleMemo.get(key)
  if (hit) return hit
  const p = build().catch((err: unknown) => {
    sampleMemo.delete(key)
    throw err
  })
  sampleMemo.set(key, p)
  while (sampleMemo.size > SAMPLE_MEMO_MAX) {
    const oldest = sampleMemo.keys().next().value
    if (oldest === undefined) break
    sampleMemo.delete(oldest)
  }
  return p
}

/** 이 인스턴스가 이미 가진 예시 달 — 없으면 undefined(만들지 않는다). */
export function recalledSampleMonth(key: string): Promise<PlainMonth> | undefined {
  return sampleMemo.get(key)
}

/** 예시 달력 존마다 새 빌드 — IP 당 분당 한도(이미 기억한 존은 세지 않는다). */
export const SAMPLE_ZONE_BUILDS_PER_MINUTE = 6

/**
 * 예시 달력(/calendar/preview)을 태어난 곳이 아닌 존으로 새로 만들어도 되나. 익명 공개 페이지라
 * dp_tz 쿠키를 바꿔 가며 존마다 엔진 한 달 빌드 + 캐시 행을 만들게 할 수 있다(리뷰 CR5) — 이미
 * 기억한 (달, 로케일, 존)이면 그냥 되고, 아니면 IP 당 분당 SAMPLE_ZONE_BUILDS_PER_MINUTE 번까지.
 * 넘으면 호출부가 태어난 곳 시계로 보인다(예시는 그대로 뜬다).
 */
export async function allowSampleZoneBuild(key: string, ip: string): Promise<boolean> {
  if (sampleMemo.has(key)) return true
  const rl = await rateLimit(`calendar-sample-zone:${ip}`, {
    limit: SAMPLE_ZONE_BUILDS_PER_MINUTE,
    windowSeconds: 60,
  })
  return rl.allowed
}

/** 테스트 전용 — 기억을 비운다. */
export function __resetSampleMemoForTests(): void {
  sampleMemo.clear()
}
