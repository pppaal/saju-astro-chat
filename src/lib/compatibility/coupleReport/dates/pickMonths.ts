/**
 * The easiest month of a year for two people. Our rule: every month gets points from both birthdays,
 * and the highest sum among the months that are hard on neither of the two wins.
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
  /** True when another month does just as well. Then it is one of the easiest. */
  tied: boolean
}

/** From October on people plan the next year, so that is the one we look at. */
const NEXT_YEAR_FROM_MONTH = 10

export function pickMonths(
  a: PersonFacts,
  b: PersonFacts,
  options: { today: IsoDate; timeZone: string }
): PickedMonths {
  const [thisYear, thisMonth] = options.today.split('-').map(Number)
  const nextYear = thisMonth >= NEXT_YEAR_FROM_MONTH
  const year = nextYear ? thisYear + 1 : thisYear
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
  const kind = months
    .filter((m) => m.luck.every((l) => l.tone !== 'pressing'))
    .filter((m) => ![a, b].some((person) => rubsBirthday(person, m.branch)))
    .sort((x, y) => sum(y) - sum(x) || worse(y) - worse(x) || (x.from < y.from ? -1 : 1))
  const [best = null, next] = kind
  const tied = Boolean(best && next && sum(best) === sum(next) && worse(best) === worse(next))
  return { year, rest: !nextYear, best, only: kind.length === 1, tied }
}
