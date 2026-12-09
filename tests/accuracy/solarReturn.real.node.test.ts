/**
 * A6: the solar return instant has the Sun exactly on the natal Sun.
 *
 * The counselor prints the solar return in force and the next one, with the instant to
 * the minute and the civil date in the birth zone (AY02). Independent check: a fresh
 * Swiss Ephemeris Sun longitude at the engine's return instant vs the natal Sun from
 * calculateNatalChart (1 minute of time ≈ 0.0007° of Sun motion, so 0.001° pins the
 * instant to about 1.5 minutes).
 *
 * Fixtures: A (Seoul, May), B3 (Los Angeles), D (Seoul 23:59 on Dec 31: the return can fall
 * in the next civil year in UTC), and a Feb 29 birth (no birthday in common years).
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const { calculateNatalChart } = await import('@/lib/astrology/foundation/astrologyService')
const { calculateSolarReturn } = await import('@/lib/astrology/foundation/returns')

interface Birth {
  id: string
  year: number
  month: number
  date: number
  hour: number
  minute: number
  latitude: number
  longitude: number
  timeZone: string
}

const BIRTHS: Birth[] = [
  {
    id: 'A',
    year: 1990,
    month: 5,
    date: 15,
    hour: 14,
    minute: 30,
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  },
  // B3 has no birth city: the engine uses the zone reference point; the Sun does not care.
  {
    id: 'B3',
    year: 1995,
    month: 3,
    date: 10,
    hour: 9,
    minute: 15,
    latitude: 34.0522,
    longitude: -118.2437,
    timeZone: 'America/Los_Angeles',
  },
  {
    id: 'D',
    year: 1990,
    month: 12,
    date: 31,
    hour: 23,
    minute: 59,
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  },
  {
    id: 'Feb29',
    year: 1992,
    month: 2,
    date: 29,
    hour: 10,
    minute: 0,
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  },
]

describeRealEphemeris('A6: solar return instant = Sun on the natal Sun', () => {
  for (const b of BIRTHS) {
    it(`${b.id}: returns 2025-2028 put the Sun within 0.001° of the natal Sun`, async () => {
      const { id: _id, ...input } = b
      const natal = await calculateNatalChart(input)
      const natalSun = natal.planets.find((p) => p.name === 'Sun')!.longitude
      for (const year of [2025, 2026, 2027, 2028]) {
        const sr = await calculateSolarReturn({ natal: input, year })
        const at = Date.parse(sr.exactReturnTime)
        const err = Math.abs(sky.signedArc(sky.lonAt('Sun', at), natalSun))
        expect(err, `${b.id} ${year} ${sr.exactReturnTime}`).toBeLessThanOrEqual(0.001)
        // the return falls within two days of the civil birthday in the birth zone
        const bday = `${year}-${String(b.month).padStart(2, '0')}-${String(Math.min(b.date, b.month === 2 && year % 4 ? 28 : b.date)).padStart(2, '0')}`
        const local = sky.ymdIn(at, b.timeZone)
        const gapDays =
          Math.abs(Date.parse(`${local}T00:00:00Z`) - Date.parse(`${bday}T00:00:00Z`)) / sky.DAY_MS
        expect(gapDays, `${b.id} ${year}: ${local} vs birthday ${bday}`).toBeLessThanOrEqual(2)
      }
    })
  }

  it('D: the return in force at the viewer day began 2025-12-31 and the next is 2026-12-31 (Seoul)', async () => {
    const { id: _id, ...input } = BIRTHS[2]
    const r2025 = await calculateSolarReturn({ natal: input, year: 2025 })
    const r2026 = await calculateSolarReturn({ natal: input, year: 2026 })
    const viewer = Date.parse('2026-12-07T03:00:00Z')
    expect(Date.parse(r2025.exactReturnTime)).toBeLessThan(viewer)
    expect(Date.parse(r2026.exactReturnTime)).toBeGreaterThan(viewer)
    expect(sky.ymdIn(Date.parse(r2025.exactReturnTime), 'Asia/Seoul')).toBe('2025-12-31')
    expect(sky.ymdIn(Date.parse(r2026.exactReturnTime), 'Asia/Seoul')).toBe('2026-12-31')
  })
})
