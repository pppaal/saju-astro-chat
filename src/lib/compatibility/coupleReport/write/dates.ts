/** The dates for two, from the marks of both calendars. */
import { getNowInTimezone } from '@/lib/datetime/timezone'
import { markDays } from '../dates/dayMarks'
import {
  daysFrom,
  pickGoodDays,
  plusDays,
  weekdayOf,
  type DayForTwo,
  type DaysOf,
} from '../dates/pickDays'
import { pickMonths } from '../dates/pickMonths'
import { NO_GOOD_DAY } from '../text/dates'
import { DAY_MARK } from '../text/days'
import { bi } from '../text/fill'
import type { CoupleReportOptions, IsoDate, SharedDates } from '../types'
import { canAskFor, writeDaysToAsk } from './askDays'
import type { Couple } from './couple'
import { Proposed, specialDay, writeDayList } from './dayList'
import { writeOpening } from './lead'
import { writeMonths } from './months'
import { writeTogether } from './together'
import { writeWeek } from './week'

const DAYS_SEARCHED = 56
/** "Write two days before": so the first day to ask for is three days away. */
const DAYS_TO_ASK_AHEAD = 3
/** Nobody waits eight weeks to ask somebody out when there is a good Friday sooner. */
const DAYS_TO_ASK_WITHIN = 28
/** The day after a no, or the day before, is no second choice. */
const DAYS_BETWEEN_ASKS = 3
const FRIDAY = 5

export function todayIn({ now, timeZone }: CoupleReportOptions): IsoDate {
  const { year, month, day } = getNowInTimezone(timeZone, now)
  const two = (part: number) => String(part).padStart(2, '0')
  return `${year}-${two(month)}-${two(day)}`
}

/**
 * One Friday, because the message says Friday, and one other day. Without a Friday two others, on two
 * different weekdays: the line under each is: Write “Monday” instead of “Friday.”
 */
function daysToAsk(couple: Couple, a: DaysOf, b: DaysOf, today: IsoDate): DayForTwo[] {
  const first = plusDays(today, DAYS_TO_ASK_AHEAD)
  const soon = plusDays(today, DAYS_TO_ASK_WITHIN)
  const oneWhere = (fits: (date: IsoDate) => boolean): DayForTwo[] => {
    const allowed = (date: IsoDate) =>
      date >= first && !specialDay(date) && fits(date) && canAskFor(couple, date)
    const best = (inTime: (date: IsoDate) => boolean) =>
      pickGoodDays(a, b, { most: 1, allowed: (date) => allowed(date) && inTime(date) })
    const near = best((date) => date <= soon)
    return near.length ? near : best((date) => date > soon)
  }
  const isFriday = (date: IsoDate) => weekdayOf(date) === FRIDAY
  const friday = oneWhere(isFriday)
  const apartFrom = (days: DayForTwo[]) => (date: IsoDate) =>
    !isFriday(date) &&
    days.every(
      ({ date: taken }) =>
        weekdayOf(date) !== weekdayOf(taken) && Math.abs(daysFrom(taken, date)) >= DAYS_BETWEEN_ASKS
    )
  const other = oneWhere(apartFrom(friday))
  const third = friday.length ? [] : other.flatMap((taken) => oneWhere(apartFrom([taken])))
  return [...friday, ...other, ...third].sort((p, q) => (p.date < q.date ? -1 : 1))
}

/** The marks of the next eight weeks for both. This is the part that takes seconds. */
export interface MarkedDays {
  today: IsoDate
  from: IsoDate
  to: IsoDate
  timeZone: string
  marks: readonly [DaysOf, DaysOf]
  /** The days of the easiest month that both calendars mark "take it easy". */
  easyInMonth: readonly IsoDate[]
}

export async function markForBoth(
  { form, people: [a, b] }: Couple,
  options: CoupleReportOptions
): Promise<MarkedDays> {
  const { timeZone } = options
  const today = todayIn(options)
  const [from, to] = [plusDays(today, 1), plusDays(today, DAYS_SEARCHED)]
  const mark = async (range: { from: IsoDate; to: IsoDate }) =>
    [
      await markDays(a, { ...range, ...options }),
      await markDays(b, { ...range, ...options }),
    ] as const
  const marks = await mark({ from, to })

  const best = form === 'crush' ? null : pickMonths(a, b, { today, timeZone }).best
  const isMarked = best && best.from >= from && best.to <= to
  const [ofA, ofB] = !best || isMarked ? marks : await mark(best)
  const easyInMonth = best
    ? [...ofA.keys()]
        .filter((date) => date >= best.from && date <= best.to)
        .filter((date) => ofA.get(date)!.easy && ofB.get(date)?.easy)
        .sort()
    : []
  return { today, from, to, timeZone, marks, easyInMonth }
}

export function writeDates(couple: Couple, marked: MarkedDays): SharedDates {
  const { today, from, to, timeZone } = marked
  const [a, b] = marked.marks
  const none = bi(NO_GOOD_DAY)

  if (couple.form === 'crush') {
    const good = writeDaysToAsk(couple, daysToAsk(couple, a, b, today))
    return { from, to, days: null, good, none: good ? null : none, months: null }
  }

  const opening = writeOpening(couple)
  const { pickUps } = writeWeek(couple, opening)
  const proposed = new Proposed()
  const days = writeDayList(couple, marked, pickUps, proposed)
  /** A day to keep small, all alone, would not say what became of the good ones. */
  const hasGood = days?.some(({ mark }) => mark.en !== DAY_MARK.slowBoth[0])
  return {
    from,
    to,
    days,
    good: null,
    none: hasGood ? null : none,
    months: writeMonths(
      couple,
      pickMonths(couple.people[0], couple.people[1], { today, timeZone }),
      proposed,
      marked.easyInMonth
    ),
    together: writeTogether(couple, today),
  }
}
