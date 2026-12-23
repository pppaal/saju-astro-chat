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

const ROUND = 5000
/** Two people live two days a day, so this is one year ahead. */
const DAYS_AHEAD = 365
const DAY_MS = 86_400_000

const noon = (date: IsoDate) => Date.parse(`${date}T12:00:00Z`)

export function writeTogether(couple: Couple, today: IsoDate): SharedDates['together'] {
  const lived = (date: IsoDate) =>
    couple.people.reduce((sum, { birthDate }) => sum + (noon(date) - noon(birthDate)) / DAY_MS, 0)
  const now = lived(today)
  const days = (Math.floor(now / ROUND) + 1) * ROUND
  const wait = Math.ceil((days - now) / 2)
  if (wait > DAYS_AHEAD) return undefined
  const date = plusDays(today, wait)
  const n = days.toLocaleString('en-US')
  const row = lived(date) === days ? TOGETHER.exact : TOGETHER.passes
  return { date, days, text: fill(row, { D: fullDate(date), n: { en: n, ko: n } }) }
}
