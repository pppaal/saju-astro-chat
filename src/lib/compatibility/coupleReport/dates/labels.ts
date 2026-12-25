/** Dates in words, in both languages. */
import { bi, type Row } from '../text/fill'
import type { Bi, IsoDate } from '../types'
import { plusDays, weekdayOf } from './pickDays'

const WEEKDAYS: readonly Row[] = [
  ['Sunday', '일요일'],
  ['Monday', '월요일'],
  ['Tuesday', '화요일'],
  ['Wednesday', '수요일'],
  ['Thursday', '목요일'],
  ['Friday', '금요일'],
  ['Saturday', '토요일'],
]

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const partsOf = (date: IsoDate) => {
  const [year, month, day] = date.split('-').map(Number)
  return { year, month, day }
}

export const weekdayName = (date: IsoDate): Bi => bi(WEEKDAYS[weekdayOf(date)])

/** "January 15" */
export function monthDay(date: IsoDate): Bi {
  const { month, day } = partsOf(date)
  return { en: `${MONTHS[month - 1]} ${day}`, ko: `${month}월 ${day}일` }
}

/** "Friday, January 15" */
export function dayLabel(date: IsoDate): Bi {
  const { month, day } = partsOf(date)
  const weekday = weekdayName(date)
  return {
    en: `${weekday.en}, ${MONTHS[month - 1]} ${day}`,
    ko: `${month}월 ${day}일 ${weekday.ko}`,
  }
}

/** "Saturday, October 9, 2027" */
export function fullDate(date: IsoDate): Bi {
  const { year } = partsOf(date)
  const { en, ko } = dayLabel(date)
  return { en: `${en}, ${year}`, ko: `${year}년 ${ko}` }
}

/** "January 30 and 31", "January 22 to 24", "June 5 to July 6" */
export function spanLabel(from: IsoDate, to: IsoDate): Bi {
  if (from === to) return dayLabel(from)
  const [a, b] = [partsOf(from), partsOf(to)]
  const sameMonth = a.month === b.month
  const end = {
    en: sameMonth ? `${b.day}` : `${MONTHS[b.month - 1]} ${b.day}`,
    ko: sameMonth ? `${b.day}일` : `${b.month}월 ${b.day}일`,
  }
  const start = { en: `${MONTHS[a.month - 1]} ${a.day}`, ko: `${a.month}월 ${a.day}일` }
  return plusDays(from, 1) === to
    ? { en: `${start.en} and ${end.en}`, ko: `${start.ko}과 ${end.ko}` }
    : { en: `${start.en} to ${end.en}`, ko: `${start.ko}부터 ${end.ko}까지` }
}

/** "January 13, 14 and 31 and February 2" */
export function daysLabel(dates: readonly IsoDate[]): Bi {
  const months = [...new Set(dates.map((date) => partsOf(date).month))]
  const inWords = months.map((month) => {
    const numbers = dates.map(partsOf).flatMap((date) => (date.month === month ? date.day : []))
    const last = numbers.length > 1 ? ` and ${numbers.at(-1)}` : ''
    const first = numbers.length > 1 ? numbers.slice(0, -1) : numbers
    return {
      en: `${MONTHS[month - 1]} ${first.join(', ')}${last}`,
      ko: `${month}월 ${numbers.map((day) => `${day}일`).join(', ')}`,
    }
  })
  return {
    en: inWords.map(({ en }) => en).join(' and '),
    ko: inWords.map(({ ko }) => ko).join(', '),
  }
}

/** "June 5 to July 6, 2027", "December 7, 2027 to January 4, 2028" */
export function yearSpanLabel(from: IsoDate, to: IsoDate): Bi {
  const [first, last] = [partsOf(from).year, partsOf(to).year]
  if (first === last) {
    const { en, ko } = spanLabel(from, to)
    return { en: `${en}, ${first}`, ko: `${first}년 ${ko}` }
  }
  const [a, b] = [monthDay(from), monthDay(to)]
  return {
    en: `${a.en}, ${first} to ${b.en}, ${last}`,
    ko: `${first}년 ${a.ko}부터 ${last}년 ${b.ko}까지`,
  }
}
