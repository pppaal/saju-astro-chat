/**
 * Where a birth or a reader is. An unusable time zone or longitude is replaced exactly as saju
 * replaces it, so both systems keep one birth moment; the notices here say when that happened.
 * Rules: docs/doctrine/ziwei.md §1.
 */
import { normalizeTimeZone } from '@/lib/datetime/timezone'
import { meanSolarMinuteOfDay, zoneReferenceLongitude } from '@/lib/saju/timezone'
import { notice } from './data/labels'
import type { ZiweiOptions } from './options'
import type { ZiweiNotice } from './types'

export interface ZiweiLocation {
  /** IANA zone name. */
  readonly timezone: string
  /** East positive. Missing = the zone's reference longitude. */
  readonly longitude?: number | null
}

/** An unusable name becomes the saju base zone, the default of the shared helper. */
export const zoneOf = (at: ZiweiLocation): string => normalizeTimeZone(at.timezone)

/** Rounding of the instant, the zone offset and the longitude correction, together. */
const ROUNDING_MINUTES = 3

/** Mean solar time is UT + longitude × 4 min. A reading that is not, came from another longitude. */
function longitudeWasUsed(utc: Date, timezone: string, longitude: number): boolean {
  const expected = utc.getTime() / 60_000 + longitude * 4
  const off = Math.abs(meanSolarMinuteOfDay(utc, longitude, timezone) - expected) % 1440
  return Math.min(off, 1440 - off) < ROUNDING_MINUTES
}

export function placeNotices(
  at: ZiweiLocation,
  utc: Date,
  timeBasis: ZiweiOptions['timeBasis']
): ZiweiNotice[] {
  const timezone = zoneOf(at)
  const { longitude } = at
  const notices: ZiweiNotice[] = []
  if (timezone !== at.timezone) {
    notices.push(notice('zoneReplaced', { given: String(at.timezone ?? ''), used: timezone }))
  }
  // The clock basis reads no longitude at all.
  const given = longitude !== null && longitude !== undefined && timeBasis !== 'clock'
  if (given && !(Number.isFinite(longitude) && longitudeWasUsed(utc, timezone, longitude))) {
    const used = zoneReferenceLongitude(timezone)
    notices.push(notice('longitudeReplaced', { given: String(longitude), used }))
  }
  return notices
}
