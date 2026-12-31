/**
 * 계산 원본 표(raw tables)의 재료 — 한 사람의 계산을 한 번만 모은다. 두 언어의 글이 모두 여기서 나온다.
 *
 * 계산은 모두 이미 있는 엔진이 한다. 순수 — '지금'은 opts.now 로만 들어오고 곧 그 사람의 오늘 날짜 하나가 된다
 * (loadSheetView 와 같다): 같은 날이면 몇 시에 물어도 같은 재료다. 태어난 시간이나 곳을 모르면 거기에 기대는 것
 * (시주, 상승점과 중천점, 하우스, 프로펙션, 솔라 리턴)은 재료에부터 없다.
 */
import type { EvidenceLevel } from '@/lib/config/counselorVariant'
import { calculateSecondaryProgressions } from '@/lib/astrology/foundation/progressions'
import { calculateProfection, type ProfectionResult } from '@/lib/astrology/foundation/profections'
import { calculateSolarReturn } from '@/lib/astrology/foundation/returns'
import { findHouseForLongitude } from '@/lib/astrology/foundation/shared'
import type { NatalInput, ReturnChart } from '@/lib/astrology/foundation/types'
import { monthWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import { addDaysYmd, civilBirthdayIn, ymdInTz } from '@/lib/destiny/fullDate'
import type { DayRange } from '@/lib/destiny/askedSpan'
import { ageOn } from '@/lib/destiny/rawTables/saju'
import { ziweiChartOf } from '@/lib/destiny/rawTables/ziwei'
import { datesOf } from '@/lib/destiny/sheetExtras'
import {
  loadSheetView,
  type SheetOptions,
  type SheetPerson,
  type SheetView,
} from '@/lib/destiny/sheetRows'
import { needPlaces, SLOW_PLANETS, slowExactsIn, type ExactHit } from '@/lib/destiny/skyScan'
import { logger } from '@/lib/logger'
import { astroAnchorTime } from '@/lib/saju/birthTimeAnchor'
import { parseHourMinute } from '@/lib/saju/timeParse'
import type { ZiweiChart } from '@/lib/ziwei'

/** 해마다 표의 끝 나이 — 이보다 나이가 많은 사람은 지금 나이의 몇 해 뒤까지. */
export const LAST_AGE = 90
const YEARS_PAST_AGE = 5
/** 달의 줄은 이만큼 뒤 해의 12월까지. */
const MONTHS_THROUGH = 2
/** 날의 줄 — 오늘부터. */
const DAYS = 40
const PROGRESSED_EVERY = 5
/** 프로펙션 — 지금 나이의 세 해 전부터 열여섯 해. */
const LORDS = { back: 3, count: 16 }
const CONTACT_YEARS = 3
/** 근거 구성은 지난 여섯 달의 달과 트랜짓도 싣는다 — '올여름에 왜 그랬나'에 답할 자리. */
const MONTHS_BACK = 6

export interface RawPersonOptions extends SheetOptions {
  /** 달의 줄 — 몇 해 뒤 12월까지(기본 2). */
  monthsThrough?: number
  /** 날의 줄 — 오늘부터 며칠(기본 40). */
  days?: number
  /** 다섯 해마다의 프로그레션을 뺀다 — 두 사람 표에는 지금 앞뒤의 것만 있다. */
  onlyNow?: boolean
  /** 달과 정확한 날을 세는 시간대. 없으면 clockOf 가 정한다 — 두 사람일 때는 늘 한 시계로 맞춘다. */
  timeZone?: string
  /** 자미두수도 싣나 — 사주와 점성을 함께 볼 때만 듣는다(withZiwei). */
  ziwei?: boolean
  /** 근거 구성의 단계(COUNSELOR_VARIANT) — 없으면 지난 달도 관계 줄도 범위도 없다. */
  evidence?: EvidenceLevel
}
/** 자미두수의 표가 있어야 하나 — 하나만 고른 사람에게는 없다. */
export const withZiwei = ({
  ziwei,
  sources,
}: Pick<RawPersonOptions, 'ziwei' | 'sources'>): boolean => !!ziwei && sources.saju && sources.astro

/** 하루를 한 해로 센 자리. 태어난 시간을 모르면 달은 그날 0시와 23시 59분 사이의 범위다. */
export interface ProgressedRow {
  age: number
  sun: number
  moon: number | readonly [number, number]
  /** 태어난 시간과 곳을 알 때만. */
  houses: { sun: number; moon: number } | null
}

/** 오늘에 기대지 않는 재료와, 덧붙는 줄도 쓰는 달과 날. */
export interface RawBase {
  view: SheetView
  timeZone: string
  /** 오늘의 만 나이. */
  age: number
  months: PeriodWindow[]
  /** 달의 줄이 시작하는 날 — 오늘, 근거 구성이면 여섯 달 전. */
  monthsFrom: string
  /** 달의 줄이 끝나는 날 — 월운과 유월이 같은 날까지다. */
  monthsEnd: string
  days: string[]
  /** 자미두수 명반 — 싣지 않으면 없고(undefined), 세울 수 없거나 계산이 실패하면 null. */
  ziwei?: ZiweiChart | null
  /** 근거 구성의 단계 — 없으면 지금의 표만. */
  evidence?: EvidenceLevel
}
export interface RawPerson extends RawBase {
  /** 태어난 날부터 다섯 해마다. */
  progressed: ProgressedRow[]
  /** 지난 생일과 다음 생일의 것. */
  progressedNow: ProgressedRow[]
  lords: ProfectionResult[]
  /** 지난 생일부터의 한 해와, 내년 생일까지 그 뒤의 것. */
  solarReturns: ReturnChart[]
  /** 세지 못했으면 null — 한 번도 닿지 않는 것([])과 다르다. */
  contacts: ExactHit[] | null
  /** 두 사람 표의 뒷사람 — 자료의 범위에서 앞사람과 같은 말을 되풀이하지 않는다. */
  second?: true
}

const range = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i)
/** 프로그레션을 싣는 나이들 — 태어난 날부터 다섯 해마다. */
export const progressedAges = (): number[] =>
  range(0, LAST_AGE / PROGRESSED_EVERY + 1).map((i) => i * PROGRESSED_EVERY)
/** 태어난 시간과 곳을 다 아는가 — 상승점과 하우스를 쓸 수 있는가. */
export const hasHouses = (v: SheetView): boolean => !!v.sky && !v.sky.natal.placeUnreliable

/** 엔진에 넣는 출생 — 시간을 모르면 정오. */
function natalInputOf(p: SheetPerson, clock?: { h: number; m: number }): NatalInput {
  const [year, month, date] = p.birthDate.split('-').map(Number)
  const { h, m } = clock ?? parseHourMinute(astroAnchorTime(p.birthTime, p.birthTimeUnknown))
  const { latitude, longitude, timeZone } = p
  return { year, month, date, hour: h, minute: m, latitude, longitude, timeZone }
}

const birthdayAt = (p: SheetPerson, age: number): string => {
  const [y, m, d] = p.birthDate.split('-').map(Number)
  return civilBirthdayIn(y + age, m, d)
}

async function progressedAt(v: SheetView, age: number): Promise<ProgressedRow> {
  const p = v.person
  const targetDate = birthdayAt(p, age)
  const at = async (clock?: { h: number; m: number }) => {
    const { planets } = await calculateSecondaryProgressions({
      natal: natalInputOf(p, clock),
      targetDate,
    })
    const lon = (name: string) => {
      const hit = planets.find((x) => x.name === name)
      if (!hit) throw new Error(`progressed ${name} missing`)
      return hit.longitude
    }
    return { sun: lon('Sun'), moon: lon('Moon') }
  }
  const { sun, moon } = await at()
  if (p.birthTimeUnknown) {
    const [first, last] = [await at({ h: 0, m: 0 }), await at({ h: 23, m: 59 })]
    return { age, sun, moon: [first.moon, last.moon], houses: null }
  }
  const cusps = v.sky!._chart.houses
  const houses = hasHouses(v)
    ? { sun: findHouseForLongitude(sun, cusps), moon: findHouseForLongitude(moon, cusps) }
    : null
  return { age, sun, moon, houses }
}

/** 느린 행성이 태어난 자리에 정확히 닿는 날 — from 부터 through 까지. */
export function contactsIn(
  { view, timeZone }: Pick<RawBase, 'view' | 'timeZone'>,
  { from, through }: DayRange
): ExactHit[] {
  const { sky, person } = view
  if (!sky) return []
  needPlaces(SLOW_PLANETS, { from, through }, timeZone)
  const side = {
    chart: sky._chart,
    placeUnreliable: sky.natal.placeUnreliable,
    timeUnknown: person.birthTimeUnknown,
  }
  return slowExactsIn(side, [{ from, through }], timeZone).filter(
    (h) => h.ymd >= from && h.ymd <= through
  )
}

/** 지난 달과 트랜짓을 싣기 시작하는 날. */
function backFrom(today: string, evidence?: EvidenceLevel): string {
  if (evidence === undefined) return today
  const [y, m, d] = today.split('-').map(Number)
  const at = y * 12 + (m - 1) - MONTHS_BACK
  const two = (n: number) => String(n).padStart(2, '0')
  // 29일부터는 28일로 — 여섯 달 전에 없는 날이 있다.
  return `${Math.floor(at / 12)}-${two((at % 12) + 1)}-${two(Math.min(d, 28))}`
}
/** 오늘부터의 표가 싣는 달과 날. */
export const calendarSpans = (
  today: string,
  opts: Pick<RawPersonOptions, 'monthsThrough' | 'days' | 'evidence'>
) => ({
  months: {
    from: backFrom(today, opts.evidence),
    through: `${Number(today.slice(0, 4)) + (opts.monthsThrough ?? MONTHS_THROUGH)}-12-31`,
  },
  days: { from: today, through: addDaysYmd(today, (opts.days ?? DAYS) - 1) },
})
/** 정확한 날의 표가 싣는 동안. */
export const contactSpan = (today: string, evidence?: EvidenceLevel): DayRange => {
  const [y, m, d] = today.split('-').map(Number)
  return { from: backFrom(today, evidence), through: civilBirthdayIn(y + CONTACT_YEARS, m, d) }
}

/** 프로펙션을 싣는 나이들. */
export const lordAges = (age: number): number[] => range(Math.max(0, age - LORDS.back), LORDS.count)
/** 그 나이의 하우스와 주인 행성 — 태어난 시간이나 곳을 모르면 없다. */
export const lordsAt = (v: SheetView, ages: readonly number[]): ProfectionResult[] =>
  hasHouses(v) ? ages.map((a) => calculateProfection(v.sky!._chart, a)) : []

/** 솔라 리턴을 싣는 해 — 지난 생일의 해부터 내년까지. */
export function solarReturnYears(person: SheetPerson, age: number, today: string): number[] {
  const last = Number(person.birthDate.slice(0, 4)) + age
  return range(last, Number(today.slice(0, 4)) + 2 - last)
}
/** 그해 생일부터 한 해의 솔라 리턴 — 태어난 시간이나 곳을 모르면 없다. */
export const solarReturnsOf = (v: SheetView, years: readonly number[]): Promise<ReturnChart[]> =>
  hasHouses(v)
    ? Promise.all(
        years.map((year) => calculateSolarReturn({ natal: natalInputOf(v.person), year }))
      )
    : Promise.resolve([])

/** 그 해들 가운데 표에 없는 생일 — 나이(프로펙션)와 해(솔라 리턴). 태어나기 전은 없다. */
export function otherBirthdays(
  person: SheetPerson,
  age: number,
  today: string,
  years: readonly number[]
): { ages: number[]; returns: number[] } {
  const born = Number(person.birthDate.slice(0, 4))
  const [ages, returns] = [lordAges(age), solarReturnYears(person, age, today)]
  const lived = years.filter((y) => y >= born)
  return {
    ages: lived.map((y) => y - born).filter((a) => !ages.includes(a)),
    returns: lived.filter((y) => !returns.includes(y)),
  }
}

/** 해마다 표의 범위 — 태어난 해부터 만 90세까지. */
export function wholeLife(person: SheetPerson, today: string): { back: number; ahead: number } {
  const lived = Number(today.slice(0, 4)) - Number(person.birthDate.slice(0, 4))
  return { back: lived, ahead: Math.max(LAST_AGE - lived, YEARS_PAST_AGE) }
}

/**
 * 달이 바뀌는 날과 정확한 날을 세는 시계 — 태어난 곳. 근거 구성은 오늘과 날의 줄처럼 지금 있는 곳이다: 다른 시계로 세면
 * 멀리 사는 사람의 날짜 절반이 하루씩 다르다.
 */
export const clockOf = (
  person: Pick<SheetPerson, 'timeZone'>,
  opts: Pick<RawPersonOptions, 'timeZone' | 'viewerTimeZone' | 'evidence'>
): string =>
  opts.timeZone ??
  (opts.evidence === undefined ? undefined : opts.viewerTimeZone) ??
  person.timeZone

/** 출생의 사실과 달, 날 — 하늘의 시기 없이. 질문에 덧붙는 줄은 이것만 쓴다. */
export async function loadRawBase(person: SheetPerson, opts: RawPersonOptions): Promise<RawBase> {
  const today = ymdInTz(opts.now, opts.viewerTimeZone ?? person.timeZone)
  const view = await loadSheetView(person, {
    ...opts,
    years: opts.years ?? wholeLife(person, today),
  })
  const timeZone = clockOf(person, opts)
  const { months, days } = calendarSpans(today, opts)
  return {
    view,
    timeZone,
    age: Math.max(0, ageOn(person.birthDate, today)),
    months: view.saju ? monthWindows({ start: months.from, end: months.through }, timeZone) : [],
    monthsFrom: months.from,
    monthsEnd: months.through,
    days: view.saju ? datesOf(days) : [],
    ...(withZiwei(opts) ? { ziwei: chartOrNull(person) } : {}),
    ...(opts.evidence === undefined ? {} : { evidence: opts.evidence }),
  }
}
/** 셀 수 있는 사람인데 실패하면 표가 빠진 것이 된다(manifest) — 사주와 점성의 답은 나간다. */
function chartOrNull(person: SheetPerson): ZiweiChart | null {
  try {
    return ziweiChartOf(person)
  } catch (err) {
    // 엔진의 글에는 받은 출생이 들어갈 수 있다 — 어떤 오류인지만 적는다.
    logger.warn('[rawTables] Zi Wei chart unavailable', {
      err: err instanceof Error ? err.name : 'unknown',
    })
    return null
  }
}

/** 한 사람의 재료 전부. 하늘의 시기 가운데 하나가 실패하면 그것만 빈다 — 빠진 표는 글을 보고 안다(manifest). */
export async function loadRawPerson(
  person: SheetPerson,
  opts: RawPersonOptions
): Promise<RawPerson> {
  const base = await loadRawBase(person, opts)
  const { age } = base
  const { sky, today } = base.view
  const orNull = async <T>(name: string, make: () => T[] | Promise<T[]>): Promise<T[] | null> => {
    if (!sky) return null
    try {
      return await make()
    } catch (err) {
      logger.warn(`[rawTables] ${name} unavailable`, {
        err: err instanceof Error ? err.message : String(err),
      })
      return null
    }
  }
  const part = async <T>(name: string, make: () => T[] | Promise<T[]>) =>
    (await orNull(name, make)) ?? []
  const progressed = (ages: readonly number[]) =>
    Promise.all(ages.map((a) => progressedAt(base.view, a)))
  return {
    ...base,
    progressed: await part('progressions', () => progressed(opts.onlyNow ? [] : progressedAges())),
    progressedNow: await part('progressions now', () => progressed([age, age + 1])),
    lords: await part('profections', () => lordsAt(base.view, lordAges(age))),
    solarReturns: await part('solar returns', () =>
      solarReturnsOf(base.view, solarReturnYears(person, age, today))
    ),
    contacts: await orNull('exact days', () => contactsIn(base, contactSpan(today, opts.evidence))),
  }
}
