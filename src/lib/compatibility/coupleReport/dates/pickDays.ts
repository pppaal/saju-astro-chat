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

/** Every day of a stretch. */
export function daysFrom({ from, to }: { from: IsoDate; to: IsoDate }): IsoDate[] {
  const days = [from]
  while (days[days.length - 1] < to) days.push(plusDays(days[days.length - 1], 1))
  return days
}

export interface DayForTwo {
  date: IsoDate
  goodForBoth: boolean
}

export type DaysOf = Map<IsoDate, DayFor>

/**
 * Up to three days, in calendar order. Days marked good for both come first, then the better day for
 * whoever has it harder. Two days that are good for both are better company alone.
 */
export function pickGoodDays(
  a: DaysOf,
  b: DaysOf,
  {
    allowed = () => true,
    most = MOST_GOOD_DAYS,
  }: { allowed?: (date: IsoDate) => boolean; most?: number } = {}
): DayForTwo[] {
  const days = [...a.keys()]
    .filter((date) => a.get(date)!.usable && b.get(date)?.usable && allowed(date))
    .map((date) => {
      const [x, y] = [a.get(date)!, b.get(date)!]
      return {
        date,
        goodForBoth: x.good && y.good,
        worse: Math.min(x.score, y.score) + (isFreeDay(date) ? FREE_DAY_POINTS : 0),
        sum: x.score + y.score,
      }
    })
    .sort(
      (p, q) =>
        Number(q.goodForBoth) - Number(p.goodForBoth) ||
        q.worse - p.worse ||
        q.sum - p.sum ||
        (p.date < q.date ? -1 : 1)
    )
  const picked: DayForTwo[] = []
  for (const { date, goodForBoth } of days) {
    if (picked.length === most) break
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
 * Days in a row that are good for neither of the two, where it is hardest for both together. First
 * a whole weekend, because that is when people have plans to keep small. Else three days, else two.
 */
export function pickEasyDays(a: DaysOf, b: DaysOf): { from: IsoDate; to: IsoDate } | null {
  const uneasy = (date: IsoDate) => Boolean(a.get(date)?.uneasy && b.get(date)?.uneasy)
  const windows = [3, 2].flatMap((length) =>
    [...a.keys()].flatMap((from) => {
      const days = Array.from({ length }, (_, i) => plusDays(from, i))
      if (!days.every(uneasy)) return []
      const score = days.reduce((sum, d) => sum + a.get(d)!.score + b.get(d)!.score, 0) / length
      return [{ from, to: days[length - 1], length, score, weekend: isWeekend(days) }]
    })
  )
  const [first] = windows.sort(
    (p, q) =>
      Number(q.weekend) - Number(p.weekend) ||
      q.length - p.length ||
      p.score - q.score ||
      (p.from < q.from ? -1 : 1)
  )
  return first ? { from: first.from, to: first.to } : null
}

const isWeekend = (days: IsoDate[]) => days.length === 2 && weekdayOf(days[0]) === 6
