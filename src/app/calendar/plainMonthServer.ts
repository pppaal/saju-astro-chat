/* ============================================================
   쉬운 달력(CALENDAR_V2) 서버 glue — 엔진 월 티어 → PlainMonth.
   ───────────────────────────────────────────────────────────
   판단은 전부 엔진(assembleTiers · day cross v2)이 한다. 여기선
   (1) 그 달의 정확한 달 위상 경계를 출생지 존으로 구하고(Swiss Ephemeris),
   (2) 순수 빌더 buildPlainMonth 에 넘기고,
   (3) 결과(그 달 화면 모델, ~80 KB)를 사람 · 달 · 로케일 · 배포마다 한 행으로 캐시한다.

   PlainMonth 는 오늘과 무관하다 — 오늘에 따라 달라지는 말은 화면이 todayIso 로 붙인다.
   (같은 사람 · 같은 달을 now 5개 × 펼침일 3개로 빌드해 sha1 이 모두 같았다: 사람 3 · 달 2.)
   그래서 캐시 행은 달 단위이고, 반복 방문은 이 작은 행 하나만 읽는다(본명 · ~3 MB 월 셀 읽기와
   월 티어 어셈블을 건너뛴다 — perf 보고 권고 3).

   캐시 키에는 배포 태그(VERCEL_GIT_COMMIT_SHA)를 접는다. PlainMonth 에는 엔진 버전으로
   잡히지 않는 것(어셈블 시점 deriver · 문구 표)이 구워지므로, 배포가 바뀌면 행도 새로 만든다.
   태그가 없으면(로컬 · CI) 쉬운 달력 행은 캐시하지 않는다 — 늘 셀에서 만든다.

   `now` 주입점 — 기본 new Date(). 시계는 한 번만 읽는다.
   ============================================================ */

import { assembleMonthTiers } from './assembleTiers'
import {
  getOrBuildDerivedRow,
  getOrBuildMonthCells,
  getOrBuildNatalContext,
  type DeferWrite,
} from '@/lib/calendar-engine/persistence'
import { phaseBoundaries } from '@/lib/calendar-engine/lunations'
import { buildPlainMonth, type PlainNatal } from '@/lib/calendar-engine/plain/buildPlainMonth'
import { evidenceNatalOf } from '@/lib/calendar-engine/plain/dayCrossOfCell'
import { natalBalanceStability, natalPillarStability } from '@/lib/destiny/natalStability'
import { logger } from '@/lib/logger'
import { addMonths } from '@/lib/calendar-engine/plain/plainWords'
import { zoneCity } from '@/lib/calendar-engine/plain/dayCrossWords'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { detectServerLocale } from '@/i18n/server'
import { getNowInTimezone, formatDateString } from '@/lib/datetime/timezone'
import {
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
import type { PlainCalendarModel, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'

/** 달력이 이동할 수 있는 범위 — 오늘이 든 달 ±12달. */
export const PLAIN_MONTH_RANGE = 12

/**
 * 쉬운 달력 캐시 행의 모양 버전 — PlainMonth 타입이 바뀌면 올린다(배포 태그와 함께 키에 접힌다).
 * p2: 'Why this mark' 근거(PlainDay.ev) · 달의 'Your chart in plain words'(chart), caption 제거.
 */
export const PLAIN_MONTH_ROW_VERSION = 'p2'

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

/** 캐시 행 monthKey — 'plain:2026-12:en:p1:<배포>'. 월 셀 'YYYY-MM:' · 일 'day:' 키와 형태가 다르다. */
export function plainRowKey(ym: string, locale: AppLocale, tag: string): string {
  return `${plainRowPrefix(ym, locale)}${PLAIN_MONTH_ROW_VERSION}:${tag}`
}

/** 같은 사람 · 달 · 로케일의 쉬운 달력 행 접두 — 새 배포의 행을 쓸 때 지난 배포 행을 지운다. */
export function plainRowPrefix(ym: string, locale: AppLocale): string {
  return `plain:${ym}:${locale}:`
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

/** 본명 컨텍스트 → 쉬운 달력의 본명 입력(근거 카드 · 'Your chart in plain words' · Chart details). */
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
}

/** 셀(DB 캐시 우선) → 월 티어(일 티어 없음) → PlainMonth. */
async function buildPlainMonthFresh(args: LoadPlainMonthArgs, now: Date): Promise<PlainMonth> {
  const [y, m] = args.ym.split('-').map(Number)
  const natalP = args.natal()
  const cells = await getOrBuildMonthCells(
    args.birth,
    natalP,
    y,
    m,
    { includeEvidence: false },
    { deferWrite: args.deferWrite }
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
  })
  return plainMonthFromAssembled({
    locale: args.locale,
    month: assembled.month,
    cells,
    dayMasterStem: assembled.user.ilgan.hanja,
    timeZone: args.birth.timeZone,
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
  const tag = args.cacheTag === undefined ? plainCacheTag() : args.cacheTag
  if (!tag) return buildPlainMonthFresh(args, now)
  return getOrBuildDerivedRow(
    args.birth,
    plainRowKey(args.ym, args.locale, tag),
    () => buildPlainMonthFresh(args, now),
    { now, deferWrite: args.deferWrite, stalePrefix: plainRowPrefix(args.ym, args.locale) }
  )
}

/** 본명 컨텍스트 지연 로더 — 같은 now 로(대운 목록 길이), 쓰기는 같은 연기 함수로. */
export function natalLoader(
  birth: BirthInput,
  now: Date,
  deferWrite?: DeferWrite
): () => Promise<NatalContext> {
  return () => getOrBuildNatalContext({ ...birth, now }, { deferWrite })
}

/** 화면 모델 — 첫 달 하나와 이동 범위. */
export function plainCalendarModel(args: {
  locale: AppLocale
  todayIso: string
  timeZone: string
  timeUnknown: boolean
  /** 출생시각 미상일 때 도움 되는 오행이 시각과 무관한가(balanceStableFor). 시각을 알면 true. */
  balanceStable: boolean
  sample: boolean
  who: string
  months: PlainMonth[]
}): PlainCalendarModel {
  const todayYm = args.todayIso.slice(0, 7)
  return {
    locale: args.locale,
    todayIso: args.todayIso,
    timeZone: args.timeZone,
    zone: zoneCity(args.timeZone, args.locale),
    timeUnknown: args.timeUnknown,
    balanceStable: args.timeUnknown ? args.balanceStable : true,
    sample: args.sample,
    who: args.who,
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
  opts: { deferWrite?: DeferWrite } = {}
): Promise<LoadPlainCalendarResult> {
  const lang = await detectServerLocale()
  const guard = await resolveBirthGuard(override, lang)
  if (guard.kind === 'guest') return { kind: 'guest', lang }
  if (guard.kind === 'no-birth') return { kind: 'no-birth', lang }
  if (guard.kind === 'rate-limited') return { kind: 'rate-limited', lang }

  const birth = guard.birth
  const t = getNowInTimezone(birth.timeZone, now)
  const todayIso = formatDateString(t.year, t.month, t.day)
  const locale = plainLocale(lang)
  const month = await loadPlainMonth({
    birth,
    natal: natalLoader(birth, now, opts.deferWrite),
    ym: todayIso.slice(0, 7),
    locale,
    timeUnknown: guard.timeUnknown,
    now,
    deferWrite: opts.deferWrite,
  })
  const birthLine = formatBirthLine(birth.birthDate, birth.birthTime, guard.timeUnknown, lang)
  const model = plainCalendarModel({
    locale,
    todayIso,
    timeZone: birth.timeZone,
    timeUnknown: guard.timeUnknown,
    balanceStable: balanceStableFor(birth, guard.timeUnknown),
    sample: false,
    who: [birthLine, guard.place].filter(Boolean).join(' · '),
    months: [month],
  })
  // 검사를 통과해 실제로 쓰인 override 만 싣는다 — 깨진 쿼리로 세션 본명을 보는 사람의 다음 달
  // fetch 가 422 로 막히지 않게(페이지는 깨진 override 를 무시하고 세션으로 간다).
  const fetchParams = override ? overrideFetchParams(override) : {}
  return { kind: 'ok', lang, counselorBirth: toCounselorBirth(guard), model, fetchParams }
}

// ── 예시 화면(/calendar/preview) — 같은 예시 인물의 같은 달은 프로세스 안에서 한 번만 ─────
// 예시는 모든 방문자에게 같다. 서버 인스턴스마다 (달, 로케일) 몇 개만 기억한다(엔진 버전 ·
// 문구는 배포 단위로 고정이라 프로세스 수명 안에서는 바뀌지 않는다). 실패한 빌드는 잊는다.
const SAMPLE_MEMO_MAX = 6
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

/** 테스트 전용 — 기억을 비운다. */
export function __resetSampleMemoForTests(): void {
  sampleMemo.clear()
}
