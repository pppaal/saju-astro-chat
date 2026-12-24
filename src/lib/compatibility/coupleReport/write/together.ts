/**
 * The day on which all days the two have been alive, added up, pass a round number. Whoever knows
 * one of the two birthdays can work out the other from it, so it never goes behind a link.
 */
import { fullDate } from '../dates/labels'
import { plusDays } from '../dates/pickDays'
import { TOGETHER } from '../text/dates'
import { fill } from '../text/fill'
import type { IsoDate, SharedDates } from '../types'
import type { Couple } from './couple'

/** The next full thousand, or, where that is more than a year away, the next five hundred. */
const [ROUND, HALF] = [1000, 500]
/** Two people live two days a day. */
const DAYS_IN_A_YEAR = 730
const DAY_MS = 86_400_000

const noon = (date: IsoDate) => Date.parse(`${date}T12:00:00Z`)

export function writeTogether(
  couple: Couple,
  today: IsoDate
): NonNullable<SharedDates['together']> {
  const lived = (date: IsoDate) =>
    couple.people.reduce((sum, { birthDate }) => sum + (noon(date) - noon(birthDate)) / DAY_MS, 0)
  const now = lived(today)
  const next = (round: number) => (Math.floor(now / round) + 1) * round
  const days = next(ROUND) - now > DAYS_IN_A_YEAR ? next(HALF) : next(ROUND)
  const wait = Math.ceil((days - now) / 2)
  const date = plusDays(today, wait)
  const n = days.toLocaleString('en-US')
  const row = lived(date) === days ? TOGETHER.exact : TOGETHER.passes
  return { date, days, text: fill(row, { D: fullDate(date), n: { en: n, ko: n } }) }
}
