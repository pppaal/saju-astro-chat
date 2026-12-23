/**
 * Births before 1970 in zones whose history the built-in data merges (calc fix 4).
 *
 * Intl reads Europe/Oslo as Berlin and Atlantic/Reykjavik as Abidjan, also for years when those
 * places kept another clock. The expected instants below are worked out by hand from the legal time
 * of the day (offset in the last column), not from a tz database or the engine; the hour branch is
 * UTC + longitude x 4 minutes, the documented rule. Synthetic births.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import { pre1970OffsetMs } from '@/lib/datetime/pre1970Offsets'
import { PRE_1970_OFFSETS } from '@/lib/datetime/pre1970Offsets.generated'
import { resolveBirthInstantFromDate, utcOffsetMinutesAt } from '@/lib/datetime/resolveBirthInstant'
import { getOffsetMinutes, solarTimeCorrectionMinutes } from '@/lib/saju/timezone'
import { calculateSajuData } from '@/lib/saju/saju'

const NOW = new Date('2026-12-23T12:00:00Z')
const ZONES = Object.keys(PRE_1970_OFFSETS).flatMap((names) => names.split(' '))

/** place, date, time, zone, longitude, UTC instant, hour branch, legal offset in minutes */
const BIRTHS: Array<[string, string, string, string, number, string, string, number]> = [
  // Norway had summer time from 1959 to 1965; West Germany had none.
  ['Bergen', '1962-07-10', '12:10', 'Europe/Oslo', 5.324, '1962-07-10T10:10', '巳', 120],
  // Germany had summer time (and double summer time) in 1947, Norway did not.
  ['Oslo', '1947-07-24', '05:27', 'Europe/Oslo', 10.746, '1947-07-24T04:27', '卯', 60],
  // Iceland kept UTC-1 in winter until 1968.
  [
    'Reykjavik',
    '1955-02-24',
    '14:15',
    'Atlantic/Reykjavik',
    -21.895,
    '1955-02-24T15:15',
    '未',
    -60,
  ],
  // Sweden had no summer time between 1917 and 1979; Germany had it in 1946.
  ['Gothenburg', '1946-07-10', '13:20', 'Europe/Stockholm', 11.967, '1946-07-10T12:20', '未', 60],
]

describe('births before 1970 in merged zones', () => {
  it.each(BIRTHS)('%s %s %s', (_place, date, time, zone, longitude, utc, branch, offset) => {
    const [h, m] = time.split(':').map(Number)
    const got = resolveBirthInstantFromDate(date, h, m, zone)
    expect(got.utc.toISOString().slice(0, 16)).toBe(utc)
    expect(got.offsetMinutes).toBe(offset)
    // The solar-time correction must read the same offset, or the shift cancels wrongly.
    expect(getOffsetMinutes(got.utc, zone)).toBe(offset)
    expect(solarTimeCorrectionMinutes(got.utc, longitude, zone)).toBe(
      Math.round(longitude * 4 - offset)
    )
    const saju = calculateSajuData(date, time, 'female', 'solar', zone, false, longitude, NOW)
    expect(saju.pillars.time.earthlyBranch.name).toBe(branch)
  })

  it('reads the Amsterdam clock of 1935 to the second (summer, UTC+1:19:32)', () => {
    const got = resolveBirthInstantFromDate('1935-07-10', 13, 50, 'Europe/Amsterdam')
    expect(got.utc.toISOString()).toBe('1935-07-10T12:30:28.000Z')
  })

  it('has nothing to say from 1970 on, or for zones that Intl has right', () => {
    const outside = [
      'Asia/Seoul',
      'Asia/Tokyo',
      'Asia/Kolkata',
      'Asia/Manila',
      'Europe/Berlin',
      'Europe/Paris',
      'Europe/London',
      'America/New_York',
      'America/Chicago',
      'America/Los_Angeles',
      'America/Toronto',
      'Australia/Sydney',
      'UTC',
      'not/a-zone',
    ]
    for (const zone of outside) {
      expect(ZONES).not.toContain(zone)
      for (let year = 1900; year < 1970; year++) {
        expect(pre1970OffsetMs(Date.UTC(year, 5, 15), zone)).toBeUndefined()
      }
    }
    for (const zone of ZONES) {
      expect(pre1970OffsetMs(0, zone), zone).toBeUndefined()
      expect(pre1970OffsetMs(Date.UTC(2001, 6, 1), zone), zone).toBeUndefined()
      // No jump at the seam: the table's last offset is Intl's first.
      expect(utcOffsetMinutesAt(-1000, zone), zone).toBe(utcOffsetMinutesAt(0, zone))
    }
  })

  it('the table is well formed: steps in time order, offsets a clock can have', () => {
    expect(ZONES.length).toBe(new Set(ZONES).size)
    expect(ZONES.length).toBeGreaterThan(80)
    for (const [names, packed] of Object.entries(PRE_1970_OFFSETS)) {
      const [first, ...steps] = packed.split(' ')
      const offsets = [parseInt(first, 36)]
      let last = -Infinity
      for (const step of steps) {
        const [t, o] = step.split(':').map((x) => parseInt(x, 36))
        expect(t, names).toBeGreaterThan(last)
        expect(t, names).toBeLessThan(0)
        last = t
        offsets.push(o)
      }
      for (const o of offsets) expect(Math.abs(o), names).toBeLessThanOrEqual(14 * 3600)
      expect(() => new Intl.DateTimeFormat('en', { timeZone: names.split(' ')[0] })).not.toThrow()
    }
  })
})
