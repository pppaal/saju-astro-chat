/** What every part of one version needs: the days it uses, in order, and who the person is. */
import type { Bi, VersionId } from '../types'
import type { ReportFacts, VersionFacts } from '../facts'
import type { GoodDay } from '../facts/days'
import { dayKindOf, type DayKind } from '../facts/dates'
import { EVENINGS } from '../text/couple'
import { PLACES, type PlaceRow } from '../text/places'
import { NIGHT_OUT } from '../text/monthRows'
import { b, dateWords, fill } from '../words'
import { pickOf } from './pick'
import { whoOf } from './reasons'

export const LABELS = {
  promise: b('A reading, not a promise.', '약속이 아니라 풀이예요.'),
} as const

export interface PickedDay {
  window: number
  day: GoodDay
  kind: DayKind
  /** Order and line of this day; no row is used twice. */
  row: PlaceRow
  best: boolean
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
}

/**
 * The first day to come in which saju and the planets agree; without one, the first day to come. Late in
 * the year, when all of them are over, the best one stays: the report still explains the year.
 */
function mainDay(f: ReportFacts, v: VersionFacts): GoodDay | null {
  const open = v.dates.filter((d) => d.day.date >= f.context.today)
  const first = open.find((d) => f.windows[d.window].strength === 'strong') ?? open[0]
  if (first) return first.day
  const best = v.dates.find((d) => d.window === f.bestWindow) ?? v.dates[v.dates.length - 1]
  return best?.day ?? null
}

export function frameOf(f: ReportFacts, v: VersionFacts): Frame {
  const main = mainDay(f, v)
  const table = v.version === 'with' ? EVENINGS : f.partner ? PLACES[f.partner.place].rows : null
  const start = v.version === 'with' ? pickOf(f, 'evenings', 12) : 0
  const turn: Record<DayKind, number> = { weekday: 0, weekend: 0, holiday: 0 }
  // The day of the scene comes first: the scene is written for the first row of its kind.
  const order = [...v.dates].sort(
    (a, z) =>
      Number(z.day === main) - Number(a.day === main) || a.day.date.localeCompare(z.day.date)
  )
  const days = table
    ? order
        .map((d): PickedDay => {
          const kind = dayKindOf(d.day.date)
          const rows = table[kind]
          // The night out of two people belongs to the scene and has its own words.
          if (d.day === main && v.version === 'with') {
            const night = NIGHT_OUT[start % NIGHT_OUT.length]
            return {
              ...d,
              kind,
              row: { order: night.order, line: night.detail },
              best: d.window === f.bestWindow,
            }
          }
          const row = rows[(start + turn[kind]++) % rows.length]
          return { ...d, kind, row, best: d.window === f.bestWindow }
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
  }
}

/** Fills {who} and {d} in a row of a place table. */
export const placeText = (x: Frame, text: Bi, date: string): Bi =>
  fill(text, { who: x.who, d: dateWords.inMonth(date) })
