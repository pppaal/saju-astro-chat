/** Date arithmetic on 'YYYY-MM-DD' strings. No clock, no time zone. */
import { addDays } from '@/lib/calendar-engine/periodPillars'
import { usFederalHolidays } from '@/lib/calendar-engine/plain/publicHolidays'
import type { Span } from '../types'

export { addDays }

const DAY_MS = 86_400_000

/** Number of days in a span, both ends included. */
export const spanDays = (s: Span): number =>
  Math.round((Date.parse(s.to) - Date.parse(s.from)) / DAY_MS) + 1

/** Distance between two days, never negative. */
export const dayGap = (a: string, b: string): number =>
  Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / DAY_MS)

export function eachDay(s: Span): string[] {
  const out: string[] = []
  for (let d = s.from; d <= s.to; d = addDays(d, 1)) out.push(d)
  return out
}

/** The common part of two spans, or null. */
export function overlap(a: Span, b: Span): Span | null {
  const from = a.from > b.from ? a.from : b.from
  const to = a.to < b.to ? a.to : b.to
  return from <= to ? { from, to } : null
}

export const overlapDays = (a: Span, b: Span): number => {
  const o = overlap(a, b)
  return o ? spanDays(o) : 0
}

export const inside = (d: string, s: Span): boolean => d >= s.from && d <= s.to

/** 0 = Sunday. */
export const weekdayOf = (d: string): number => new Date(`${d}T12:00:00Z`).getUTCDay()

export const monthOf = (d: string): number => Number(d.slice(5, 7))
export const dayOf = (d: string): number => Number(d.slice(8, 10))

const pad2 = (n: number) => String(n).padStart(2, '0')

/** First and last day of a calendar month. */
export function monthSpan(year: number, month: number): Span {
  const from = `${year}-${pad2(month)}-01`
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${pad2(month + 1)}-01`
  return { from, to: addDays(next, -1) }
}

/** The nth given weekday of a month, or the last one for nth = -1. */
function nthWeekday(year: number, month: number, weekday: number, nth: number): string {
  const { from, to } = monthSpan(year, month)
  if (nth < 0) return addDays(to, -((weekdayOf(to) - weekday + 7) % 7))
  return addDays(from, ((weekday - weekdayOf(from) + 7) % 7) + (nth - 1) * 7)
}

/**
 * Days with a family plan of their own in the US: Thanksgiving, Christmas Eve and Day, New Year's Day.
 * No meeting and no work event is put there.
 */
export function isFamilyDay(d: string): boolean {
  const md = d.slice(5)
  return (
    md === '12-24' ||
    md === '12-25' ||
    md === '01-01' ||
    d === nthWeekday(Number(d.slice(0, 4)), 11, 4, 4)
  )
}

/**
 * Days that belong to somebody already: the family days, the day before and after Thanksgiving, the Fourth
 * of July and the last evening of the year. No talk and no paperwork is put there.
 */
export function isTakenDay(d: string): boolean {
  const thanksgiving = nthWeekday(Number(d.slice(0, 4)), 11, 4, 4)
  return (
    isFamilyDay(d) ||
    d === addDays(thanksgiving, -1) ||
    d === addDays(thanksgiving, 1) ||
    ['07-04', '12-31'].includes(d.slice(5))
  )
}

/** Weekdays on which most US offices are closed. They take the rows of a weekend. */
const isDayOff = (d: string): boolean => closedDays(Number(d.slice(0, 4))).includes(d)

function closedDays(year: number): string[] {
  const observed = (day: string) => {
    const w = weekdayOf(day)
    return w === 6 ? addDays(day, -1) : w === 0 ? addDays(day, 1) : day
  }
  return [
    nthWeekday(year, 1, 1, 3),
    nthWeekday(year, 2, 1, 3),
    nthWeekday(year, 5, 1, -1),
    observed(`${year}-06-19`),
    observed(`${year}-07-04`),
    nthWeekday(year, 9, 1, 1),
    addDays(nthWeekday(year, 11, 4, 4), 1),
  ]
}

export type DayKind = 'weekday' | 'weekend' | 'holiday'

/** Which row of a place table fits the day: December 24 to January 1 has its own rows. */
export function dayKindOf(d: string): DayKind {
  const md = d.slice(5)
  if (md >= '12-24' || md === '01-01') return 'holiday'
  const w = weekdayOf(d)
  return w === 0 || w === 6 || isDayOff(d) ? 'weekend' : 'weekday'
}

/** Offices, banks and authorities are all open. The ordinary office works on two more days, see workDays. */
export const isBusinessDay = (d: string): boolean =>
  dayKindOf(d) === 'weekday' &&
  !isTakenDay(d) &&
  !usFederalHolidays(Number(d.slice(0, 4))).some((h) => h.iso === d)

/** Days on which an office is open: no weekend, no holiday, not the last week of the year. */
export const workDays = (s: Span): number =>
  eachDay(s).filter((d) => dayKindOf(d) === 'weekday' && !isFamilyDay(d)).length

/** The long breaks of US schools, a little shorter than the longest ones. */
const BREAKS: ReadonlyArray<readonly [string, string]> = [
  ['01-01', '01-01'],
  ['06-15', '08-20'],
  ['12-20', '12-31'],
]

/** Most days of the stretch have no school: then nothing is said about lessons and teachers. */
export function inLongBreak(s: Span): boolean {
  const year = s.from.slice(0, 4)
  const free = BREAKS.reduce(
    (sum, [from, to]) => sum + overlapDays(s, { from: `${year}-${from}`, to: `${year}-${to}` }),
    0
  )
  return free * 2 > spanDays(s)
}
