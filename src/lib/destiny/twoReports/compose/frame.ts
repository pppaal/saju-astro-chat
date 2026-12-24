/** What every part of one version needs: the days it uses, in order, and who the person is. */
import type { Bi, VersionId, Why } from '../types'
import type { ReportFacts, VersionFacts } from '../facts'
import type { GoodDay } from '../facts/days'
import { dayKindOf, type DayKind } from '../facts/dates'
import { EVENINGS, type EveningRow } from '../text/couple'
import type { PlaceRow } from '../text/places'
import { NIGHT_OUT } from '../text/monthRows'
import { b, dateWords, fill } from '../words'
import { pickOf } from './pick'
import { animalTold, dayWhys, placeOf, whoOf } from './reasons'

export const LABELS = {
  promise: b('A reading, not a promise.', '약속이 아니라 풀이예요.'),
} as const

export interface PickedDay {
  /** Index in the windows of this version. */
  window: number
  day: GoodDay
  kind: DayKind
  /** Order and line of this day; no row is used twice. Two people get the words to say with it. */
  row: PlaceRow & Partial<Pick<EveningRow, 'say' | 'detail'>>
  /** Only saju points to it. The page says so next to the day. */
  maybe: boolean
}

export interface Frame {
  f: ReportFacts
  v: VersionFacts
  version: VersionId
  /** The day of screen 1 and of the scene. */
  main: PickedDay | null
  /** All days, in order of time. */
  days: PickedDay[]
  who: Bi
  /** The reason for each day, worded in the order in which the page tells them. */
  dayWhy: (day: GoodDay) => Why
}

/** Said beside every day and every range that has no planet behind it. */
export const MAYBE = {
  day: [
    b('Count it as a maybe: only saju points here.', '사주만 가리키는 날이라, 절반만 믿으세요.'),
    b('This one is a maybe, too.', '이 날도 절반만 믿으세요.'),
    b('One more maybe.', '여기도 절반만 믿으면 돼요.'),
  ],
  oneDay: b(
    'Count it as a maybe: a planet helps on this one day, not in the weeks around it.',
    '행성이 도와주는 건 이날 하루뿐이라, 절반만 믿으세요.'
  ),
  range: b('(maybe)', '(절반만 믿으세요)'),
  ranges: b('Each one is a maybe.', '모두 절반만 믿으세요.'),
} as const
/** The word of caution next to a day, never twice the same. Null for a day the planets support. */
export const maybeOf = (x: Pick<Frame, 'days'>, day: PickedDay | null): Bi | null => {
  if (!day?.maybe) return null
  const nth = x.days.filter((d) => d.maybe).indexOf(day)
  return !nth && day.day.reasons.some((r) => r.id === 'sky') ? MAYBE.oneDay : MAYBE.day[nth]
}

/**
 * The first day to come in which saju and the planets agree; without one, the first day to come. Late in
 * the year, when all of them are over, the best one stays: the report still explains the year.
 */
function mainDay(f: ReportFacts, v: VersionFacts): GoodDay | null {
  const open = v.windows.filter((w) => w.day.date >= f.context.today)
  const first = open.find((w) => w.strength === 'strong') ?? open[0]
  if (first) return first.day
  return v.bestWindow === null ? null : v.windows[v.bestWindow].day
}

export function frameOf(f: ReportFacts, v: VersionFacts): Frame {
  const main = mainDay(f, v)
  const together = v.version === 'with'
  const table = together ? EVENINGS : f.partner ? placeOf(f).rows : null
  const start = together ? pickOf(f, 'evenings', 12) : 0
  const turn: Record<DayKind, number> = { weekday: 0, weekend: 0, holiday: 0 }
  // The day of the scene comes first: the scene is written for the first row of its kind.
  const order = v.windows
    .map((w, window) => ({ window, day: w.day }))
    .sort(
      (a, z) =>
        Number(z.day === main) - Number(a.day === main) || a.day.date.localeCompare(z.day.date)
    )
  const whys = new Map<GoodDay, Why>()
  const whyOf = dayWhys(f)
  // Screen 1 names the animal of the month right before the day.
  for (const { day, window } of order)
    whys.set(day, whyOf(day, day === main ? animalTold(v.windows[window]) : undefined))
  const days = table
    ? order
        .map((d): PickedDay => {
          const kind = dayKindOf(d.day.date)
          const rows: readonly PickedDay['row'][] = table[kind]
          const base = {
            ...d,
            kind,
            maybe: v.windows[d.window].strength === 'maybe',
          }
          // The night out of two people belongs to the scene and has its own words.
          if (d.day === main && together) {
            const night = NIGHT_OUT[start % NIGHT_OUT.length]
            return { ...base, row: { ...night, line: night.detail } }
          }
          return { ...base, row: rows[(start + turn[kind]++) % rows.length] }
        })
        .sort((a, z) => a.day.date.localeCompare(z.day.date))
    : []
  return {
    f,
    v,
    version: v.version,
    main: days.find((d) => d.day === main) ?? null,
    days,
    who: f.partner ? whoOf(f) : b('', ''),
    dayWhy: (day) => {
      const found = whys.get(day)
      if (!found) throw new Error('a day without a reason')
      return found
    },
  }
}

/** Fills {who} and {d} in a row of a place table. */
export const placeText = (x: Frame, text: Bi, date: string): Bi =>
  fill(text, { who: x.who, d: dateWords.inMonth(date) })
