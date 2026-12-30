/**
 * Solar dates, lunar dates and the leap-month rule. The Korean table is the one saju reads lunar
 * birthdays with (`lunarDate.ts`); the Chinese one is that table plus the months that differ.
 * Rules: docs/doctrine/ziwei.md §1.
 */
import KoreanLunarCalendar from 'korean-lunar-calendar'
import { lunarToSolar } from '@/lib/saju/lunarDate'
import { mod12 } from './cycle'
import { CHINESE_MONTHS_THAT_DIFFER } from './data/chineseCalendar'
import { ZiweiInputError } from './errors'
import type { ZiweiOptions } from './options'
import type { ZiweiLunarDate } from './types'

type LunarCalendar = ZiweiOptions['lunarCalendar']

const DAY_MS = 86_400_000
const pad = (n: number): string => String(n).padStart(2, '0')

export const isoDate = (year: number, month: number, day: number): string =>
  `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`

/** Whole days since 1970-01-01. */
const dayNumberOf = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / DAY_MS
const isoOfDayNumber = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10)
export const shiftDate = (iso: string, days: number): string =>
  isoOfDayNumber(dayNumberOf(iso) + days)

/** A real solar 'YYYY-MM-DD', or an error. */
export function assertSolarDate(date: string): string {
  const text = String(date ?? '').trim()
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(text) && Number.isFinite(dayNumberOf(text))
  if (!valid || isoOfDayNumber(dayNumberOf(text)) !== text) {
    throw new ZiweiInputError('date', `no such solar date ${text}`)
  }
  return text
}

const CHINESE_ROWS = CHINESE_MONTHS_THAT_DIFFER.map(([from, year, month, leap, days]) => {
  const start = dayNumberOf(from)
  return { start, end: start + days - 1, year, month, leap: leap === 1 }
})

interface LunarParts {
  year: number
  month: number
  day: number
  leap: boolean
}

/** Solar to lunar in the Korean table. Null past its end (solar 2050-12-31). */
function koreanLunarParts(solar: string): LunarParts | null {
  const [year, month, day] = solar.split('-').map(Number)
  const table = new KoreanLunarCalendar()
  if (!table.setSolarDate(year, month, day)) return null
  const lunar = table.getLunarCalendar()
  if (!lunar.year) return null
  return {
    year: lunar.year,
    month: lunar.month,
    day: lunar.day,
    leap: Boolean(lunar.intercalation),
  }
}

/** Null past the end of the lunar table. */
function lunarParts(dayNumber: number, calendar: LunarCalendar): LunarParts | null {
  if (calendar === 'chinese') {
    const row = CHINESE_ROWS.find((r) => r.start <= dayNumber && dayNumber <= r.end)
    if (row) {
      const { year, month, leap, start } = row
      return { year, month, day: dayNumber - start + 1, leap }
    }
  }
  return koreanLunarParts(isoOfDayNumber(dayNumber))
}

function lunarDate(parts: LunarParts, calendar: LunarCalendar): ZiweiLunarDate {
  const { year, month, day, leap } = parts
  const text = `${year}-${leap ? 'L' : ''}${pad(month)}-${pad(day)}`
  return {
    id: `lunar_${text}`,
    ko: `음력 ${year}년 ${leap ? '윤' : ''}${month}월 ${day}일`,
    en: `Lunar ${isoDate(year, month, day)}${leap ? ' (leap month)' : ''}`,
    hanja: `陰曆 ${year}年 ${leap ? '閏' : ''}${month}月 ${day}日`,
    year,
    month,
    day,
    leap,
    calendar,
  }
}

/** Lunar date of a solar date. Past the end of the table it is refused, never guessed. */
export function lunarDateOf(solarDate: string, calendar: LunarCalendar): ZiweiLunarDate {
  const parts = lunarParts(dayNumberOf(solarDate), calendar)
  if (!parts) {
    throw new ZiweiInputError('lunar-table-range', `${solarDate} is outside the lunar table`)
  }
  return lunarDate(parts, calendar)
}

/** The month every rule reads: a leap month is split, moved on or kept, as the option says. */
export function effectiveMonth(
  lunar: { month: number; day: number; leap: boolean },
  rule: ZiweiOptions['leapMonth']
): number {
  const moves = lunar.leap && (rule === 'next' || (rule === 'split' && lunar.day > 15))
  return mod12(lunar.month - 1 + (moves ? 1 : 0)) + 1
}

/** Day number of lunar 1/1. */
function lunarNewYear(year: number, calendar: LunarCalendar): number {
  const korean = lunarToSolar(year, 1, 1)
  if (!korean.ok) {
    throw new ZiweiInputError('lunar-table-range', `lunar year ${year} is outside the lunar table`)
  }
  const { year: y, month, day } = korean.solar
  const start = dayNumberOf(isoDate(y, month, day))
  const isNewYear = (n: number): boolean => {
    const p = lunarParts(n, calendar)
    return p?.year === year && p.month === 1 && p.day === 1 && !p.leap
  }
  return [start, start - 1, start + 1].find(isNewYear) ?? start
}

export interface DateSpan {
  readonly from: string
  /** Null when the span runs past the lunar table. */
  readonly to: string | null
}

/**
 * A lunar year always has the same span and the same months, and one stored text of the counselor
 * asks for them hundreds of times. The table ends in 2050, so this stays small. Errors are not kept.
 */
const YEAR_SPANS = new Map<string, DateSpan>()
const MONTH_SPANS = new Map<string, ReadonlyMap<number, DateSpan>>()
function kept<T>(known: Map<string, T>, key: string, make: () => T): T {
  const before = known.get(key)
  if (before !== undefined) return before
  const made = make()
  known.set(key, made)
  return made
}

export const lunarYearSpan = (year: number, calendar: LunarCalendar): DateSpan =>
  kept(YEAR_SPANS, `${year} ${calendar}`, () => yearSpan(year, calendar))

function yearSpan(year: number, calendar: LunarCalendar): DateSpan {
  const from = isoOfDayNumber(lunarNewYear(year, calendar))
  const next = lunarToSolar(year + 1, 1, 1)
  return {
    from,
    to: next.ok ? isoOfDayNumber(lunarNewYear(year + 1, calendar) - 1) : null,
  }
}

/**
 * Solar dates of each effective month of a lunar year. A leap month adds its days to the month the
 * leap rule gives them to. Lunar 2050 has no 12th month here, because the table ends before it.
 */
export const effectiveMonthSpans = (
  year: number,
  options: Pick<ZiweiOptions, 'lunarCalendar' | 'leapMonth'>
): ReadonlyMap<number, DateSpan> =>
  kept(MONTH_SPANS, `${year} ${options.lunarCalendar} ${options.leapMonth}`, () =>
    monthSpans(year, options)
  )

function monthSpans(
  year: number,
  options: Pick<ZiweiOptions, 'lunarCalendar' | 'leapMonth'>
): ReadonlyMap<number, DateSpan> {
  const spans = new Map<number, { from: number; to: number | null }>()
  let start = lunarNewYear(year, options.lunarCalendar)
  for (;;) {
    const first = lunarParts(start, options.lunarCalendar)
    if (!first || first.year !== year) break
    const last = [start + 29, start + 28].find((n) => {
      const p = lunarParts(n, options.lunarCalendar)
      return p !== null && p.month === first.month && p.leap === first.leap
    })
    const pieces: { day: number; from: number; to: number | null }[] = [
      { day: 1, from: start, to: last ?? null },
    ]
    if (first.leap && options.leapMonth === 'split') {
      pieces[0].to = start + 14
      pieces.push({ day: 16, from: start + 15, to: last ?? null })
    }
    for (const piece of pieces) {
      const month = effectiveMonth({ ...first, day: piece.day }, options.leapMonth)
      const known = spans.get(month)
      spans.set(month, { from: known?.from ?? piece.from, to: piece.to })
    }
    if (last === undefined) break
    start = last + 1
  }
  return new Map(
    [...spans].map(([month, { from, to }]) => [
      month,
      { from: isoOfDayNumber(from), to: to === null ? null : isoOfDayNumber(to) },
    ])
  )
}
