/**
 * A8: the natal Moon range of a time-unknown birth brackets the true Moon at local 00:00
 * and 23:59 (engine part; the rendered `Moon~` rows are checked in destinyRender and
 * compatRender).
 *
 * Independent source: the local wall clock is turned into a UTC instant with Intl
 * (sky.wallToMs, not the engine's resolveBirthInstant), so a DST day is checked against a
 * separate implementation: case C, 1988-08-08 Seoul, was on summer time (UTC+10). Then a
 * fresh Swiss Ephemeris Moon. Printed endpoints must agree to the arcminute.
 *
 * @vitest-environment node
 */
import { it, expect, vi, describe } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const gates = await import('./lib/gates')
const natalMoonRange = await import('@/lib/destiny/natalMoonRange')
const { moonRangeOverBirthDay, formatMoonPoint } = natalMoonRange

const ARCMIN = 1 / 60

interface Day {
  id: string
  ymd: string
  latitude: number
  longitude: number
  timeZone: string
}
const DAYS: Day[] = [
  {
    id: 'C (Seoul, DST +10)',
    ymd: '1988-08-08',
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  },
  // P2 person A: Los Angeles, time and city unknown (zone reference point)
  {
    id: 'P2-A (Los Angeles)',
    ymd: '1995-03-10',
    latitude: 34.0522,
    longitude: -118.2437,
    timeZone: 'America/Los_Angeles',
  },
  // a DST-start day: 02:00-02:59 does not exist in Los Angeles on 2021-03-14
  {
    id: 'LA DST start',
    ymd: '2021-03-14',
    latitude: 34.0522,
    longitude: -118.2437,
    timeZone: 'America/Los_Angeles',
  },
]

const inputOf = (d: Day) => {
  const [year, month, date] = d.ymd.split('-').map(Number)
  return { year, month, date, latitude: d.latitude, longitude: d.longitude, timeZone: d.timeZone }
}
const parsePoint = (s: string) => {
  const m = /^(\w+) (\d+)°(\d{2})'$/.exec(s)!
  return (
    sky.SIGNS.indexOf(m[1] as (typeof sky.SIGNS)[number]) * 30 + Number(m[2]) + Number(m[3]) / 60
  )
}

describeRealEphemeris('A8: natal Moon range over the birth day', () => {
  it('C: Seoul was on UTC+10 on 1988-08-08 (independent Intl check)', () => {
    expect(new Date(sky.wallToMs('1988-08-08', '00:00', 'Asia/Seoul')).toISOString()).toBe(
      '1988-08-07T14:00:00.000Z'
    )
  })

  for (const d of DAYS) {
    it(`${d.id}: 00:00 / 12:00 / 23:59 endpoints equal the fresh Moon to 1′`, () => {
      const r = moonRangeOverBirthDay(inputOf(d))
      expect(r).not.toBeNull()
      for (const [key, hm] of [
        ['start', '00:00'],
        ['noon', '12:00'],
        ['end', '23:59'],
      ] as const) {
        const fresh = sky.lonAt('Moon', sky.wallToMs(d.ymd, hm, d.timeZone))
        const p = r![key]
        expect(
          Math.abs(sky.signedArc(p.longitude, fresh)),
          `${d.id} ${key} longitude`
        ).toBeLessThanOrEqual(ARCMIN)
        // the printed degree-minute is within 1′ of the fresh value too
        expect(
          Math.abs(sky.signedArc(parsePoint(formatMoonPoint(p)), fresh)),
          `${d.id} ${key} printed`
        ).toBeLessThanOrEqual(ARCMIN)
        expect(p.sign).toBe(sky.signOf(fresh))
      }
    })
  }

  it('C: the range spans Gemini 19°32′ .. Cancer 2°08′ (the values the counselor prints)', () => {
    const r = moonRangeOverBirthDay(inputOf(DAYS[0]))!
    expect(formatMoonPoint(r.start)).toBe("Gemini 19°32'")
    expect(formatMoonPoint(r.end)).toBe("Cancer 2°08'")
  })
})
