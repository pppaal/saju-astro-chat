/**
 * Days for two people: what our own calendar marks good or ordinary for both, and a short stretch it
 * marks good for neither. Only sorting happens here, the marks are the calendar's.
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

/**
 * Up to three days, in calendar order. Days marked good for both come first, then those with a reason
 * to tell, then the better day for whoever has it harder. Two days that are good for both are better
 * company alone, and a third day without a reason stays out of the list.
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
    /** For how many of the two the letters of the day explain the mark. */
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
    if (reasons && told === 0 && picked.length >= ENOUGH_GOOD_DAYS) continue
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
 * Two days in a row that are good for neither of the two, where it is hardest for both together.
 * First a weekend, because that is when people have plans to keep small.
 */
export function pickEasyDays(
  a: DaysOf,
  b: DaysOf,
  hasReason: (days: [IsoDate, IsoDate]) => boolean = () => true
): [IsoDate, IsoDate] | null {
  const uneasy = (date: IsoDate) => Boolean(a.get(date)?.uneasy && b.get(date)?.uneasy)
  const windows = [...a.keys()].flatMap((from) => {
    const days: [IsoDate, IsoDate] = [from, plusDays(from, 1)]
    if (!days.every(uneasy) || !hasReason(days)) return []
    const score = days.reduce((sum, day) => sum + a.get(day)!.score + b.get(day)!.score, 0)
    return [{ days, score, weekend: weekdayOf(from) === 6 }]
  })
  const [first] = windows.sort(
    (p, q) =>
      Number(q.weekend) - Number(p.weekend) || p.score - q.score || (p.days[0] < q.days[0] ? -1 : 1)
  )
  return first ? first.days : null
}
