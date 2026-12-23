/**
 * The best month of a year for two people and, at most, one slow one. Our rule, by the letters of
 * the twelve saju months; the page says so.
 */
import { monthWindows } from '@/lib/calendar-engine/periodPillars'
import type { PersonFacts } from '../facts/person'
import type { IsoDate } from '../types'
import { luckOf, type Luck } from './luck'

export interface MonthForTwo {
  from: IsoDate
  to: IsoDate
  /** Animal letter of the month. */
  branch: string
  luck: [Luck, Luck]
}

export interface PickedMonths {
  year: number
  /** True when part of that year is over already. */
  rest: boolean
  best: MonthForTwo | null
  /** Always before the best one: its line says what can wait until then. */
  slow: MonthForTwo | null
}

/** From October on people plan the next year, so that is the one we look at. */
const NEXT_YEAR_FROM_MONTH = 10

export function pickMonths(
  a: PersonFacts,
  b: PersonFacts,
  options: { today: IsoDate; timeZone: string }
): PickedMonths {
  const [thisYear, thisMonth] = options.today.split('-').map(Number)
  const next = thisMonth >= NEXT_YEAR_FROM_MONTH
  const year = next ? thisYear + 1 : thisYear
  const months: MonthForTwo[] = monthWindows(
    { start: `${year}-01-01`, end: `${year}-12-31` },
    options.timeZone
  )
    .filter((w) => w.startDate > options.today && w.startDate.startsWith(`${year}-`))
    .map((w) => ({
      from: w.startDate,
      to: w.endDate,
      branch: w.branch,
      luck: [luckOf(a, w), luckOf(b, w)],
    }))

  const worse = (m: MonthForTwo) => Math.min(m.luck[0].points, m.luck[1].points)
  const sum = (m: MonthForTwo) => m.luck[0].points + m.luck[1].points
  const inOrder = (x: MonthForTwo, y: MonthForTwo) => (x.from < y.from ? -1 : 1)

  const [best = null] = months
    .filter((m) => m.luck.every((l) => l.tone !== 'pressing'))
    .sort((x, y) => worse(y) - worse(x) || sum(y) - sum(x) || inOrder(x, y))
  const [slow = null] = months
    .filter((m) => best && m.from < best.from)
    .filter((m) => m.luck.every((l) => l.tone === 'pressing' && l.people === 'rubs'))
    .sort((x, y) => sum(x) - sum(y) || inOrder(x, y))
  return { year, rest: !next, best, slow }
}
