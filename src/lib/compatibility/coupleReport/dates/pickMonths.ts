/**
 * The easiest and the hardest month of a year for two people. Our rule: every month gets points from
 * both birthdays, and the page says exactly that. The highest sum among the months that are hard on
 * neither is the easiest, the lowest sum of all is the hardest.
 */
import { monthWindows } from '@/lib/calendar-engine/periodPillars'
import { rubsBirthday, type PersonFacts } from '../facts/person'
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
  /** True when every other month is hard on one of the two. */
  only: boolean
  /** Null when no month is hard on the two together. */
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

  const kind = months
    .filter((m) => m.luck.every((l) => l.tone !== 'pressing'))
    .filter((m) => ![a, b].some((person) => rubsBirthday(person, m.branch)))
  const [best = null] = kind.sort((x, y) => sum(y) - sum(x) || worse(y) - worse(x) || inOrder(x, y))
  const [slow = null] = months
    .filter((m) => sum(m) < 0)
    .sort((x, y) => sum(x) - sum(y) || worse(x) - worse(y) || inOrder(x, y))
  return { year, rest: !next, best, only: kind.length === 1, slow }
}
