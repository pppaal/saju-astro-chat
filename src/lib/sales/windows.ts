// The time windows of the sales numbers. Days are US Eastern calendar days, with their 23 and 25 hour days.
import { recentSocialDayKeys, socialDayKey } from '@/lib/social/dayKey'
import { DEAD_BUTTONS, type SalesWindow, type WindowKey } from './types'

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
