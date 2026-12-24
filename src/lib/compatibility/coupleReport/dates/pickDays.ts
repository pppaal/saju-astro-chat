/**
 * Days for two people: what our own calendar marks good or ordinary for both, and one day it marks
 * "take it easy" for both. Only sorting happens here, the marks are the calendar's.
 */
import type { IsoDate } from '../types'
import type { DayFor } from './dayMarks'

const MOST_GOOD_DAYS = 3
const ENOUGH_GOOD_DAYS = 2
const MOST_ON_ONE_WEEKDAY = 2
/** Two good days next to each other say less than two apart. */
const DAYS_APART = 3
/** From Friday to Sunday two people can really use a good day, so between equals those win. */
const FREE_DAY_POINTS = 4

export const weekdayOf = (date: IsoDate) => new Date(`${date}T12:00:00Z`).getUTCDay()
export const plusDays = (date: IsoDate, days: number): IsoDate =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
/** Negative when `to` comes first. */
export const daysFrom = (from: IsoDate, to: IsoDate) =>
  (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000

const isFreeDay = (date: IsoDate) => [5, 6, 0].includes(weekdayOf(date))

export interface DayForTwo {
  date: IsoDate
  goodForBoth: boolean
}

export type DaysOf = Map<IsoDate, DayFor>

/**
 * Up to `most` days, in calendar order. Days marked good for both come first and are better company
 * alone. Only where there is just one of them, or none, the next best join it.
 */
export function pickGoodDays(
  a: DaysOf,
  b: DaysOf,
  {
    allowed = () => true,
    most = MOST_GOOD_DAYS,
    worth = () => 0,
  }: {
    allowed?: (date: IsoDate) => boolean
    most?: number
    /** Among days with the same marks the higher number wins, before the scores. */
    worth?: (date: IsoDate) => number
  } = {}
): DayForTwo[] {
  const days = [...a.keys()]
    .filter((date) => a.get(date)!.usable && b.get(date)?.usable && allowed(date))
    .map((date) => {
      const [x, y] = [a.get(date)!, b.get(date)!]
      return {
        date,
        goodForBoth: x.good && y.good,
        worth: worth(date),
        worse: Math.min(x.score, y.score) + (isFreeDay(date) ? FREE_DAY_POINTS : 0),
        sum: x.score + y.score,
      }
    })
    .sort(
      (p, q) =>
        Number(q.goodForBoth) - Number(p.goodForBoth) ||
        q.worth - p.worth ||
        q.worse - p.worse ||
        q.sum - p.sum ||
        (p.date < q.date ? -1 : 1)
    )
  const picked: DayForTwo[] = []
  for (const { date, goodForBoth } of days) {
    if (picked.length === most) break
    if (!goodForBoth && picked.length >= ENOUGH_GOOD_DAYS) break
    const sameWeekday = picked.filter((p) => weekdayOf(p.date) === weekdayOf(date)).length
    if (sameWeekday >= MOST_ON_ONE_WEEKDAY) continue
    if (picked.some((p) => Math.abs(daysFrom(p.date, date)) < DAYS_APART)) continue
    picked.push({ date, goodForBoth })
  }
  return picked.sort((p, q) => (p.date < q.date ? -1 : 1))
}

/**
 * One day that both calendars mark "take it easy". First one of the weekend, because that is when
 * people have plans to keep small, then the hardest one.
 */
export function pickEasyDay(
  a: DaysOf,
  b: DaysOf,
  { allowed = () => true }: { allowed?: (date: IsoDate) => boolean } = {}
): IsoDate | null {
  const [first] = [...a.keys()]
    .filter((date) => a.get(date)!.easy && b.get(date)?.easy && allowed(date))
    .map((date) => ({
      date,
      free: isFreeDay(date),
      score: a.get(date)!.score + b.get(date)!.score,
    }))
    .sort(
      (p, q) => Number(q.free) - Number(p.free) || p.score - q.score || (p.date < q.date ? -1 : 1)
    )
  return first?.date ?? null
}
