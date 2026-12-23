/**
 * From an instant to the 時辰 and the day it belongs to. The default basis reads the same two
 * functions as the saju hour and day pillars, so one birth cannot have two hours in one app.
 * Rules: docs/doctrine/ziwei.md §1, docs/SOLAR_TIME_CONVENTION.md.
 */
import { utcOffsetMinutesAt } from '@/lib/datetime/resolveBirthInstant'
import {
  meanSolarMinuteOfDay,
  sajuDayOfInstant,
  SAJU_DAY_BOUNDARY_LMT_MIN,
} from '@/lib/saju/timezone'
import { isoDate, shiftDate } from './calendar'
import { equationOfTimeMinutes } from './equationOfTime'
import type { ZiweiOptions } from './options'

export interface ClockReading {
  /** Solar date the reading belongs to for counting days. */
  readonly date: string
  /** Minute of the day on the chosen basis, 0-1439. */
  readonly minute: number
  /** 時辰, 子=0 … 亥=11. */
  readonly hour: number
}

/** Civil clock at the place: date and minute of the day. */
export function wallClock(utc: Date, timeZone: string): { date: string; minute: number } {
  const local = new Date(utc.getTime() + utcOffsetMinutesAt(utc.getTime(), timeZone) * 60_000)
  return {
    date: isoDate(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate()),
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  }
}

function solarReading(
  utc: Date,
  timeZone: string,
  longitude: number | null | undefined
): { date: string; minute: number } {
  const { y, m, d } = sajuDayOfInstant(utc, longitude, timeZone)
  return { date: isoDate(y, m, d), minute: meanSolarMinuteOfDay(utc, longitude, timeZone) }
}

export function readClock(
  utc: Date,
  timeZone: string,
  longitude: number | null | undefined,
  options: Pick<ZiweiOptions, 'timeBasis' | 'dayBoundary'>
): ClockReading {
  let reading: { date: string; minute: number }
  if (options.timeBasis === 'clock') {
    const wall = wallClock(utc, timeZone)
    const late = wall.minute >= SAJU_DAY_BOUNDARY_LMT_MIN
    reading = { date: late ? shiftDate(wall.date, 1) : wall.date, minute: wall.minute }
  } else {
    // True solar time is mean solar time read a few minutes earlier or later.
    const shift = options.timeBasis === 'true-solar' ? equationOfTimeMinutes(utc) * 60_000 : 0
    reading = solarReading(new Date(utc.getTime() + shift), timeZone, longitude)
  }
  // The day is already the next one from 23:00. The midnight rule takes that step back.
  const keepsOldDay =
    options.dayBoundary === 'midnight' && reading.minute >= SAJU_DAY_BOUNDARY_LMT_MIN
  return {
    date: keepsOldDay ? shiftDate(reading.date, -1) : reading.date,
    minute: reading.minute,
    hour: Math.floor(((reading.minute + 60) % 1440) / 120),
  }
}

export const formatMinute = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
