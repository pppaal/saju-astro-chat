/** Days of the year that everybody has on the calendar, for a remark like "3 days before Thanksgiving". */
import {
  koreanFixedHolidays,
  nthWeekday,
  usFederalHolidays,
} from '@/lib/calendar-engine/plain/publicHolidays'
import { addDays, weekdayOf } from '../../facts/dates'
import type { AiLang } from '../types'

export interface Holiday {
  date: string
  name: string
  /** Printed in its month, never used to describe another day. */
  quiet?: true
}

const SUNDAY = 0
const MONDAY = 1
const FRIDAY = 5
const SATURDAY = 6

const US: Readonly<Record<string, string>> = {
  newYear: "New Year's Day",
  mlk: 'Martin Luther King Jr. Day',
  presidents: "Presidents' Day",
  memorial: 'Memorial Day',
  juneteenth: 'Juneteenth',
  independence: 'Independence Day',
  labor: 'Labor Day',
  columbus: "Columbus Day / Indigenous Peoples' Day",
  veterans: 'Veterans Day',
  thanksgiving: 'Thanksgiving',
  christmas: 'Christmas',
}
const KOREA: Readonly<Record<string, string>> = {
  newYear: '새해 첫날',
  krSamil: '삼일절',
  krChildren: '어린이날',
  krMemorial: '현충일',
  krLiberation: '광복절',
  krFoundation: '개천절',
  krHangul: '한글날',
  christmas: '성탄절',
}
/** Holidays by the moon, from the official calendar. A year without an entry prints the fixed ones only. */
const KOREA_BY_MOON: Readonly<Record<number, readonly Holiday[]>> = {
  2027: [
    { date: '2027-02-06', name: '설 연휴', quiet: true },
    { date: '2027-02-07', name: '설날' },
    { date: '2027-02-08', name: '설 연휴', quiet: true },
    { date: '2027-02-09', name: '설 대체공휴일', quiet: true },
    { date: '2027-05-13', name: '부처님오신날' },
    { date: '2027-09-14', name: '추석 연휴', quiet: true },
    { date: '2027-09-15', name: '추석' },
    { date: '2027-09-16', name: '추석 연휴', quiet: true },
  ],
}

/** Days between a holiday on a weekend and the free day for it, by the weekday of the holiday. */
const FREE_IN_US: Readonly<Record<number, number>> = { [SATURDAY]: -1, [SUNDAY]: 1 }
const FREE_IN_KOREA: Readonly<Record<number, number>> = { [SATURDAY]: 2, [SUNDAY]: 1 }

/** Sunday after the first full moon of spring, by the usual rule of the Gregorian calendar. */
export function easterOf(year: number): string {
  const golden = year % 19
  const century = Math.floor(year / 100)
  const rest = year % 100
  const moon =
    (19 * golden +
      century -
      Math.floor(century / 4) -
      Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3) +
      15) %
    30
  const toSunday = (32 + 2 * (century % 4) + 2 * Math.floor(rest / 4) - moon - (rest % 4)) % 7
  const late = Math.floor((golden + 11 * moon + 22 * toSunday) / 451)
  const n = moon + toSunday - 7 * late + 114
  return `${year}-0${Math.floor(n / 31)}-${String((n % 31) + 1).padStart(2, '0')}`
}

function american(year: number): Holiday[] {
  const on = (month: number, weekday: number, n: number) =>
    `${year}-${String(month).padStart(2, '0')}-${String(nthWeekday(year, month, weekday, n)).padStart(2, '0')}`
  const federal = usFederalHolidays(year).map((h) => ({ date: h.iso, name: US[h.key] }))
  const dayOff = federal.flatMap(({ date, name }): Holiday[] => {
    if (name !== US.juneteenth && name !== US.independence) return []
    const shift = FREE_IN_US[weekdayOf(date)]
    return shift ? [{ date: addDays(date, shift), name: `day off for ${name}`, quiet: true }] : []
  })
  const taxDay = `${year}-04-15`
  const weekday = weekdayOf(taxDay)
  return [
    ...federal,
    ...dayOff,
    { date: `${year}-02-14`, name: "Valentine's Day" },
    { date: easterOf(year), name: 'Easter' },
    { date: on(5, SUNDAY, 2), name: "Mother's Day" },
    { date: on(6, SUNDAY, 3), name: "Father's Day" },
    { date: `${year}-10-31`, name: 'Halloween' },
    {
      date: addDays(on(11, 4, 4), 1),
      name: 'day after Thanksgiving, many offices are closed',
      quiet: true,
    },
    { date: `${year}-12-24`, name: 'Christmas Eve' },
    { date: `${year}-12-31`, name: "New Year's Eve" },
    { date: on(3, SUNDAY, 2), name: 'clocks go forward', quiet: true },
    { date: on(11, SUNDAY, 1), name: 'clocks go back', quiet: true },
    // On a Friday or a weekend the day moves with a local holiday: then nothing is said.
    ...(weekday >= MONDAY && weekday < FRIDAY ? [{ date: taxDay, name: 'federal tax day' }] : []),
  ]
}

function korean(year: number): Holiday[] {
  const fixed = koreanFixedHolidays(year).map((h) => ({ date: h.iso, name: KOREA[h.key] }))
  // New Year's Day and Memorial Day get no day off in return when they fall on a weekend.
  const dayOff = fixed.flatMap(({ date, name }): Holiday[] => {
    if (name === KOREA.newYear || name === KOREA.krMemorial) return []
    const shift = FREE_IN_KOREA[weekdayOf(date)]
    return shift ? [{ date: addDays(date, shift), name: '대체공휴일', quiet: true }] : []
  })
  return [...fixed, ...dayOff, ...(KOREA_BY_MOON[year] ?? [])]
}

/** In order of time. American holidays for an English text, Korean ones for a Korean one. */
export const holidaysOf = (year: number, lang: AiLang): Holiday[] =>
  (lang === 'ko' ? korean(year) : american(year)).sort((a, z) => a.date.localeCompare(z.date))
