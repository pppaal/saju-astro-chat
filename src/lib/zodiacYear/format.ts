/** Days and times as people read them. No Intl here: the same text on every machine and in every test. */
import type { Clock, Day, DayRange, Localized } from './types'

export type Locale = keyof Localized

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
const WEEKDAYS: Record<Locale, string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  ko: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
}

export const weekdayName = (day: Day, locale: Locale) =>
  WEEKDAYS[locale][new Date(`${day}T12:00:00Z`).getUTCDay()]

interface DayStyle {
  /** Jan 26 instead of January 26. */
  short?: boolean
  /** With its year. */
  year?: boolean
  /** With its weekday in front (English) or behind (Korean). */
  weekday?: boolean
}

export function dayText(day: Day, locale: Locale, style: DayStyle = {}): string {
  const [y, m, d] = day.split('-').map(Number)
  const weekday = weekdayName(day, locale)
  if (locale === 'ko')
    return [style.year && `${y}년`, `${m}월 ${d}일`, style.weekday && weekday]
      .filter(Boolean)
      .join(' ')
  const month = style.short ? MONTHS[m - 1].slice(0, 3) : MONTHS[m - 1]
  const name = style.weekday ? `${style.short ? weekday.slice(0, 3) : weekday}, ` : ''
  // Spaces that don't break keep "February", "6" and "2027" on one line.
  return `${name}${month}\u00a0${d}${style.year ? `,\u00a0${y}` : ''}`
}

/** "8:46 p.m.", "오후 8시 46분". */
export function timeText({ time }: Pick<Clock, 'time'>, locale: Locale): string {
  const [hour, minute] = time.split(':').map(Number)
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  if (locale === 'ko') return `${hour < 12 ? '오전' : '오후'} ${twelve}시 ${minute}분`
  return `${twelve}:${String(minute).padStart(2, '0')}\u00a0${hour < 12 ? 'a.m.' : 'p.m.'}`
}

/** "Feb 19, 1996 to Feb 6, 1997". With `lastYear` the year stands once, behind the second day in English. */
export function rangeText(
  { first, last }: DayRange,
  locale: Locale,
  { lastYear, ...style }: DayStyle & { lastYear?: boolean } = {}
): string {
  const from = dayText(first, locale, {
    ...style,
    year: style.year || (lastYear && locale === 'ko'),
  })
  const until = dayText(last, locale, {
    ...style,
    year: style.year || (lastYear && locale === 'en'),
  })
  return locale === 'ko' ? `${from} ~ ${until}` : `${from} to ${until}`
}

/** The three lines of a calendar leaf: "Jul", "17", "Sat". */
export function leafText(day: Day, locale: Locale) {
  const [, m, d] = day.split('-').map(Number)
  const weekday = weekdayName(day, locale)
  return locale === 'ko'
    ? { month: `${m}월`, date: `${d}`, weekday: weekday.slice(0, 1) }
    : { month: MONTHS[m - 1].slice(0, 3), date: `${d}`, weekday: weekday.slice(0, 3) }
}

/** The name of a month, with the year when it isn't the page's: "August", "January 2028". */
export function monthText(day: Day, locale: Locale, pageYear: number): string {
  const [y, m] = day.split('-').map(Number)
  if (locale === 'ko') return y === pageYear ? `${m}월` : `${y}년 ${m}월`
  return y === pageYear ? MONTHS[m - 1] : `${MONTHS[m - 1]} ${y}`
}

/** "April, August and January 2028", "4월, 8월, 2028년 1월". */
export function listText(items: readonly string[], locale: Locale): string {
  if (locale === 'ko' || items.length < 2) return items.join(', ')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}
