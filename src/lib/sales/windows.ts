// The time windows of the sales numbers. Days are US Eastern calendar days, with their 23 and 25 hour days.
import { recentSocialDayKeys, socialDayKey } from '@/lib/social/dayKey'
import {
  DEAD_BUTTONS,
  FIRST_REVIEW_DAY,
  type MonthRow,
  type SalesWindow,
  type Span,
  type WindowKey,
} from './types'

export const DAY_MS = 24 * 60 * 60 * 1000

/** First moment of an Eastern day 'YYYY-MM-DD'. */
export function easternDayStart(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  // Midnight in New York is 04:00 UTC in summer and 05:00 UTC in winter. The clocks change at two in the morning,
  // so every day has exactly one midnight.
  const summer = new Date(Date.UTC(y, m - 1, d, 4))
  return socialDayKey(summer) === day ? summer : new Date(Date.UTC(y, m - 1, d, 5))
}

/** Eastern calendar days from `then` to `now`: yesterday gives 1, whatever the hour. */
export function daysSince(then: Date | string, now: Date): number {
  const number = (at: Date) => Date.parse(`${socialDayKey(at)}T00:00:00.000Z`) / DAY_MS
  return number(now) - number(new Date(then))
}

/** Whole Eastern days that lie between the day of `then` and today. Yesterday and today give 0. */
export function wholeDaysSince(then: Date, now: Date): number {
  return Math.max(0, daysSince(then, now) - 1)
}

// ── Calendar months ──────────────────────────────────────────────────────────

/** `n` months after 'YYYY-MM'; `n` may be negative. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}

/** The whole month 'YYYY-MM' in Eastern time. */
export const monthSpan = (month: string): Span => ({
  from: easternDayStart(`${month}-01`).toISOString(),
  to: easternDayStart(`${shiftMonth(month, 1)}-01`).toISOString(),
})

export function firstMonday(month: string): string {
  const weekday = new Date(`${month}-01T00:00:00Z`).getUTCDay()
  return `${month}-0${1 + ((8 - weekday) % 7)}`
}

/** The review looks at the last month that is over. */
const lastMonth = (now: Date) => shiftMonth(socialDayKey(now).slice(0, 7), -1)
const reviewed = (month: string, rows: readonly Pick<MonthRow, 'month'>[]) =>
  rows.some((row) => row.month === month)

/** The review of this month: on its first Monday, or never before FIRST_REVIEW_DAY. */
export const reviewDay = (month: string): string => {
  const monday = firstMonday(month)
  return monday < FIRST_REVIEW_DAY ? FIRST_REVIEW_DAY : monday
}

/** The month that has to be looked at now, or null. A missed day is made up by the next run. */
export function monthToReview(now: Date, rows: readonly Pick<MonthRow, 'month'>[]): string | null {
  const today = socialDayKey(now)
  const month = lastMonth(now)
  return today >= reviewDay(today.slice(0, 7)) && !reviewed(month, rows) ? month : null
}

/** The day 'YYYY-MM-DD' of the next review; today while one is due. */
export function nextReviewDay(now: Date, rows: readonly Pick<MonthRow, 'month'>[]): string {
  const today = socialDayKey(now)
  if (monthToReview(now, rows) !== null) return today
  const thisMonth = today.slice(0, 7)
  const day = reviewDay(thisMonth)
  return today < day ? day : reviewDay(shiftMonth(thisMonth, 1))
}

export function salesWindows(now: Date = new Date()): Record<WindowKey, SalesWindow> {
  const days = recentSocialDayKeys(29, now)
  const start = (daysAgo: number) => easternDayStart(days[daysAgo])
  const window = (from: Date, to: Date): SalesWindow => ({
    from: from.toISOString(),
    to: to.toISOString(),
    deadButtons: from < new Date(DEAD_BUTTONS.to) && to > new Date(DEAD_BUTTONS.from),
  })
  return {
    today: window(start(0), now),
    yesterday: window(start(1), start(0)),
    last7: window(start(7), start(0)),
    prev7: window(start(14), start(7)),
    last28: window(start(28), start(0)),
  }
}

export function isInside(window: SalesWindow, at: Date): boolean {
  return at >= new Date(window.from) && at < new Date(window.to)
}
