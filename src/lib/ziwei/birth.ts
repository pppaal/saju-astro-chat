/**
 * Birth input to birth moment: instant, 時辰, day, lunar date, year pillar, and what the reader
 * should know about them. Rules: docs/doctrine/ziwei.md §1.
 */
import {
  resolveBirthInstantFromDate,
  type ResolvedBirthInstant,
} from '@/lib/datetime/resolveBirthInstant'
import { getSajuYearForDate } from '@/lib/saju/datePillars'
import { lunarDateToSolarString } from '@/lib/saju/lunarDate'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { normalizeGender } from '@/lib/utils/gender'
import { assertSolarDate, effectiveMonth, lunarDateOf } from './calendar'
import { formatMinute, readClock } from './clock'
import { sexagenaryOfYear } from './cycle'
import { branchAt, pillarOf } from './data/ganzhi'
import { GENDERS, notice } from './data/labels'
import { ZiweiInputError } from './errors'
import type { ZiweiOptions } from './options'
import { placeNotices, zoneOf } from './place'
import type { ZiweiBirthInput, ZiweiBirthMoment, ZiweiChart, ZiweiNotice } from './types'

/** Saju's supported birth years. The solar-term and offset tables are checked for this range. */
const FIRST_BIRTH_YEAR = 1900
const LAST_BIRTH_YEAR = 2050

/** Same rule as `calculateSajuData`: a blank time or an explicit flag means unknown. */
export const isTimeUnknown = (input: ZiweiBirthInput): boolean =>
  input.timeUnknown === true || !String(input.birthTime ?? '').trim()

/** Null when no gender is given: `other`, `prefer_not`, 'U', blank or anything else. */
export function genderOf(input: ZiweiBirthInput): ZiweiChart['gender'] {
  const gender = normalizeGender(input.gender)
  return gender === 'male' || gender === 'female' ? GENDERS[gender] : null
}

/** Solar civil birth date. A lunar birthday is read with the Korean table, as saju reads it. */
export function civilDateOf(input: ZiweiBirthInput): string {
  const date =
    input.calendarType === 'lunar'
      ? lunarDateToSolarString(input.birthDate, input.lunarLeap === true)
      : input.birthDate
  const solar = assertSolarDate(date)
  const year = Number(solar.slice(0, 4))
  if (year < FIRST_BIRTH_YEAR || year > LAST_BIRTH_YEAR) {
    throw new ZiweiInputError('birth-year-range', `birth year ${year}`)
  }
  return solar
}

/** Strict 'HH:MM' with optional AM/PM. The shared parser clamps bad values; here they are refused. */
export function parseClockTime(text: string): { h: number; m: number } {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?$/i.exec(text.trim())
  const hour = Number(match?.[1])
  const inRange =
    match && Number(match[2]) <= 59 && (match[3] ? hour >= 1 && hour <= 12 : hour <= 23)
  if (!inRange) throw new ZiweiInputError('time', `no such time ${text}`)
  return parseHourMinute(text.replace(/^(\s*\d{1,2}:\d{2}):\d{2}/, '$1'))
}

/** Everything the chart needs from one instant. */
export function momentAt(
  utc: Date,
  input: ZiweiBirthInput,
  civilDate: string,
  options: ZiweiOptions
): ZiweiBirthMoment {
  const timezone = zoneOf(input)
  const clock = readClock(utc, timezone, input.longitude, options)
  const lunar = lunarDateOf(clock.date, options.lunarCalendar)
  const pillarYear = options.yearBoundary === 'ipchun' ? getSajuYearForDate(utc) : lunar.year
  const pillar = sexagenaryOfYear(pillarYear)
  return {
    instant: utc.toISOString(),
    timezone,
    civilDate,
    chartDate: clock.date,
    solarTime: formatMinute(clock.minute),
    hour: branchAt(clock.hour),
    lunar,
    month: effectiveMonth(lunar, options.leapMonth),
    yearPillar: pillarOf(pillar % 10, pillar % 12),
  }
}

function noticesFor(
  moment: ZiweiBirthMoment,
  resolved: ResolvedBirthInstant,
  input: ZiweiBirthInput,
  options: ZiweiOptions
): ZiweiNotice[] {
  const { lunar } = moment
  const notices = placeNotices(input, resolved.utc, options.timeBasis)
  if (resolved.kind === 'gap') notices.push(notice('clockSkipped'))
  if (resolved.kind === 'overlap') notices.push(notice('clockRepeated'))
  if (moment.chartDate !== moment.civilDate) {
    const rule =
      options.timeBasis === 'clock'
        ? 'dayMovedClock'
        : options.dayBoundary === 'midnight'
          ? 'dayMovedMidnight'
          : 'dayMoved'
    notices.push(notice(rule, { civilDate: moment.civilDate, chartDate: moment.chartDate }))
  }
  if (options.timeBasis === 'mean-solar') {
    const other = readClock(resolved.utc, moment.timezone, input.longitude, {
      ...options,
      timeBasis: 'true-solar',
    })
    if (other.hour !== moment.hour.index || other.date !== moment.chartDate) {
      const facts = { hour: branchAt(other.hour).id, chartDate: other.date }
      notices.push(notice('trueSolar', { ...facts, solarTime: formatMinute(other.minute) }))
    }
  }
  const korean = lunarDateOf(moment.chartDate, 'korean').id
  const chinese = lunarDateOf(moment.chartDate, 'chinese').id
  if (korean !== chinese) {
    notices.push(notice('calendars', { used: options.lunarCalendar, korean, chinese }))
  }
  if (lunar.leap) {
    notices.push(notice('leapBirth', { leapMonth: lunar.month, countedAs: moment.month }))
  }
  const sajuYear = getSajuYearForDate(resolved.utc)
  if (options.yearBoundary === 'lunar-new-year' && sajuYear !== lunar.year) {
    notices.push(notice('sajuYear', { lunarYear: lunar.year, sajuYear }))
  }
  return notices
}

/** Birth moment of a birth with a known time. */
export function resolveBirthMoment(
  input: ZiweiBirthInput,
  options: ZiweiOptions
): { moment: ZiweiBirthMoment; notices: ZiweiNotice[] } {
  const { h, m } = parseClockTime(String(input.birthTime))
  const civilDate = civilDateOf(input)
  const resolved = resolveBirthInstantFromDate(civilDate, h, m, zoneOf(input))
  const moment = momentAt(resolved.utc, input, civilDate, options)
  return { moment, notices: noticesFor(moment, resolved, input, options) }
}
