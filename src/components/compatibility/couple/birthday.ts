/**
 * A birthday in one field. People type only the digits, the slashes come by themselves, in the order
 * they write a date anyway: month, day, year in English and year, month, day in Korean.
 * All functions are pure; `today` comes in from outside.
 */
import type { SiteLocale } from '@/components/site/links'

export interface Day {
  y: number
  m: number
  d: number
}

export type BirthdayRead =
  | { kind: 'empty' | 'unfinished' | 'old' | 'future' }
  | { kind: 'month'; month: number }
  | { kind: 'day'; month: string; days: number }
  | { kind: 'ok'; iso: string }

const OLDEST_YEAR = 1900
const MONTHS =
  'January February March April May June July August September October November December'.split(' ')

const digits = (text: string) => text.replace(/\D/g, '')
const two = (text: string) => text.padStart(2, '0')

type Parts = [year: string, month: string, day: string]

/**
 * "1992-03-14", "1992/3/14" and "19920314", as computers and half the world write it. No month begins
 * with 19 or 20. While somebody is still `typing`, "1992-03-1" can become the 14th, so it waits.
 */
function yearFirst(text: string, typing: boolean): Parts | null {
  const [, y, m, d] =
    text.match(/^\s*(\d{4})[\s/.-]+(\d{1,2})[\s/.-]+(\d{1,2})\s*$/) ??
    text.match(/^\s*((?:19|20)\d\d)(\d\d)(\d\d)\s*$/) ??
    []
  return y && !(typing && /^[0-3]$/.test(d)) ? [y, m, d] : null
}
const YEAR_FIRST_BEGUN = /^\s*(?:19|20)(?:\d{0,5}|\d\d[\s/.-][\d\s/.-]*)$/

/**
 * "July 4, 1990", "4 Jul 1990", "1990-07-04" (also the browser's own fill) and "1990년 7월 4일". In
 * Korean a date with the year first is what the field shows anyway.
 */
function wholeDate(text: string, locale: SiteLocale, typing: boolean): Parts | null {
  const korean = text.match(/^\s*(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?\s*$/)
  if (korean) return [korean[1], korean[2], korean[3]]
  const numbers = locale === 'en' && yearFirst(text, typing)
  if (numbers) return numbers
  const named =
    text.match(/^\s*([a-z]{3,})\.?\s*(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\s*$/i) ??
    text.match(/^\s*(\d{1,2})\s*(?:st|nd|rd|th)?[\s/.-]+([a-z]{3,})[\s/.,-]+(\d{4})\s*$/i)
  if (!named) return null
  const [name, day] = /^\d/.test(named[1]) ? [named[2], named[1]] : [named[1], named[2]]
  const month = MONTHS.findIndex((m) => m.toLowerCase().startsWith(name.toLowerCase().slice(0, 3)))
  return month < 0 ? null : [named[3], String(month + 1), day]
}

const inOrder = ([y, m, d]: Parts, locale: SiteLocale) =>
  (locale === 'ko' ? [y, two(m), two(d)] : [two(m), two(d), y]).join(' / ')

/** What the field shows after a key, a paste or the browser's own fill. */
export function typeBirthday(before: string, typed: string, locale: SiteLocale): string {
  const whole = wholeDate(typed, locale, typed.length <= before.length + 1)
  if (whole) return inOrder(whole, locale)
  // Letters or the year first: somebody is typing "July 4, 1990" or "1990-07-04". Wait for the rest.
  if (locale === 'en' && YEAR_FIRST_BEGUN.test(typed)) return typed
  if (/[a-z]/i.test(typed)) {
    // "31 Jan": the 31 was no month, so it stands there as "03 / 1" by now.
    const joined = (day: string) => (day.match(/\d+/g) ?? []).map(Number).join('')
    return typed.replace(/^\d[\d\s/]*(?=[a-z])/i, (day) => `${joined(day)} `)
  }

  const deleting = typed.length < before.length
  let text = typed
  if (deleting && digits(typed) === digits(before)) {
    // Only a slash went away: take the digit before it, too, or the key would seem dead.
    let at = 0
    while (at < typed.length && typed[at] === before[at]) at++
    text = typed.slice(0, at).replace(/\d(\D*)$/, '$1') + typed.slice(at)
  }

  const parts = text
    .replace(/[^\d/.-]/g, '')
    .replace(/[/.-]+$/, '/')
    .split(/[/.-]/)
  // A slash at the end says that the part before it is finished.
  const ended = parts.length > 1 && parts[parts.length - 1] === ''
  if (ended) parts.pop()
  const [size, thirdSize] = locale === 'ko' ? [4, 2] : [2, 4]
  /** Puts the 0 in front of a part that is finished, or that can only be one number: 7 is July. */
  const pad = (part: string, most: string, finished: boolean) =>
    !deleting && part.length === 1 && (finished || part > most) ? `0${part}` : part

  let [first, second = '', third = ''] = parts
  if (parts.length > 2) {
    // All three are there and somebody corrects one: it keeps its place, whatever its length.
    first = first.slice(-size)
    second = second.slice(-2)
    third = parts.slice(2).join('').slice(0, thirdSize)
    if (locale === 'ko') third = pad(third, '3', false)
    return digits(first + second + third) ? [first, second, third].join(' / ') : ''
  }
  // One or two parts: a part that is full runs over into the next one.
  const flow = locale === 'ko' ? first : pad(first, '1', ended || parts.length > 1)
  first = flow.slice(0, size)
  second = flow.slice(size) + second
  if (locale === 'ko' && second.length > 1 && second > '2') second = `0${second}`
  third = second.slice(2, 2 + thirdSize)
  second = second.slice(0, 2)
  if (!third) second = pad(second, locale === 'ko' ? '1' : '3', ended && parts.length > 1)

  let out = first
  if (first.length === size && (second || !deleting)) out += ' / '
  out += second
  if (second.length === 2 && (third || !deleting)) out += ' / '
  return out + third
}

/** When somebody leaves the field: "3 / 4 / 92" and "1992-3-4" become "03 / 04 / 1992". */
export function settleBirthday(text: string, locale: SiteLocale, today: Day): string {
  const whole = wholeDate(text, locale, false)
  if (whole) return inOrder(whole, locale)
  const typed = text.split(' / ')
  if (typed.length !== 3 || typed.some((part) => !/^\d+$/.test(part))) return text
  const [y, m, d] = locale === 'ko' ? typed : [typed[2], typed[0], typed[1]]
  const year = y.length === 2 ? `${Number(y) > today.y % 100 ? 19 : 20}${y}` : y
  return inOrder([year, m, d], locale)
}

/** The date in the field, or what is wrong with it. */
export function readBirthday(text: string, locale: SiteLocale, today: Day): BirthdayRead {
  if (!text.trim()) return { kind: 'empty' }
  const typed = text.split(' / ')
  const [y, m, d] = locale === 'ko' ? typed : [typed[2], typed[0], typed[1]]
  if (typed.length !== 3 || !/^\d{4}$/.test(y) || !/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d)) {
    return { kind: 'unfinished' }
  }
  const [year, month, day] = [Number(y), Number(m), Number(d)]
  if (month < 1 || month > 12) return { kind: 'month', month }
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  if (day < 1 || day > days) {
    const name = locale === 'ko' ? `${year}년 ${month}월` : `${MONTHS[month - 1]} ${year}`
    return { kind: 'day', month: name, days }
  }
  if (year < OLDEST_YEAR) return { kind: 'old' }
  const after = year - today.y || month - today.m || day - today.d
  if (after > 0) return { kind: 'future' }
  return { kind: 'ok', iso: `${y}-${two(m)}-${two(d)}` }
}

/** "1992-03-14" as it stands in the field. */
export function showBirthday(iso: string, locale: SiteLocale): string {
  return typeBirthday('', iso, locale)
}

/** What is still to type, in grey behind the digits: " / DD / YYYY". Not for another way to write it. */
export function restOfMask(text: string, mask: string): string {
  const otherOrder = !mask.startsWith('Y') && YEAR_FIRST_BEGUN.test(text)
  return otherOrder || /[^\d /]/.test(text) ? '' : mask.slice(text.length)
}
