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
const daysBetween = (a: IsoDate, b: IsoDate) =>
  Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000

const isFreeDay = (date: IsoDate) => [5, 6, 0].includes(weekdayOf(date))

export interface DayForTwo {
  date: IsoDate
  goodForBoth: boolean
}

export type DaysOf = Map<IsoDate, DayFor>

/** From here on a day has a reason for both of the two. */
const A_REASON_FOR_BOTH = 2
/** From here on a day has a fact of its own for one of the two, and a word for the other. */
const A_REAL_REASON = 3

/**
 * Up to three days, in calendar order. Days marked good for both come first, then those that can be
 * explained to both, then the better day for whoever has it harder. Two days that are good for both
 * are better company alone, and a third day without a real reason stays out of the list.
 */
export function pickGoodDays(
  a: DaysOf,
  b: DaysOf,
  {
    allowed = () => true,
    most = MOST_GOOD_DAYS,
    reasons,
  }: {
    allowed?: (date: IsoDate) => boolean
    most?: number
    /** How well the letters of the day explain the mark to both, 0 to 4. */
    reasons?: (date: IsoDate) => number
  } = {}
): DayForTwo[] {
  const days = [...a.keys()]
    .filter((date) => a.get(date)!.usable && b.get(date)?.usable && allowed(date))
    .map((date) => {
      const [x, y] = [a.get(date)!, b.get(date)!]
      return {
        date,
        goodForBoth: x.good && y.good,
        reasons: reasons?.(date) ?? 0,
        worse: Math.min(x.score, y.score) + (isFreeDay(date) ? FREE_DAY_POINTS : 0),
        sum: x.score + y.score,
      }
    })
    .sort(
      (p, q) =>
        Number(q.goodForBoth) - Number(p.goodForBoth) ||
        q.reasons - p.reasons ||
        q.worse - p.worse ||
        q.sum - p.sum ||
        (p.date < q.date ? -1 : 1)
    )
  const picked: DayForTwo[] = []
  for (const { date, goodForBoth, reasons: told } of days) {
    if (picked.length === most) break
    if (reasons && told < A_REAL_REASON && picked.length >= ENOUGH_GOOD_DAYS) continue
    const sameWeekday = picked.filter((p) => weekdayOf(p.date) === weekdayOf(date)).length
    if (sameWeekday >= MOST_ON_ONE_WEEKDAY) continue
    if (picked.some((p) => daysBetween(p.date, date) < DAYS_APART)) continue
    picked.push({ date, goodForBoth })
  }
  const best = picked.filter((day) => day.goodForBoth)
  return (best.length >= ENOUGH_GOOD_DAYS ? best : picked).sort((p, q) =>
    p.date < q.date ? -1 : 1
  )
}

/**
 * One day that both calendars mark "take it easy". Only one that can be explained to both, first
 * one of the weekend, because that is when people have plans to keep small, then the hardest one.
 */
export function pickEasyDay(
  a: DaysOf,
  b: DaysOf,
  { reasons = () => A_REAL_REASON }: { reasons?: (date: IsoDate) => number } = {}
): IsoDate | null {
  const [first] = [...a.keys()]
    .filter((date) => a.get(date)!.easy && b.get(date)?.easy && reasons(date) >= A_REASON_FOR_BOTH)
    .map((date) => ({
      date,
      reasons: Math.min(reasons(date), A_REAL_REASON),
      free: isFreeDay(date),
      score: a.get(date)!.score + b.get(date)!.score,
    }))
    .sort(
      (p, q) =>
        Number(q.free) - Number(p.free) ||
        q.reasons - p.reasons ||
        p.score - q.score ||
        (p.date < q.date ? -1 : 1)
    )
  return first?.date ?? null
}
