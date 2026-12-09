/**
 * A5: eclipse dates and kinds match the published canon (critic gap 12 / AY05).
 *
 * The counselor lists every eclipse in [today, +365 d) with its peak instant and the civil
 * date in the person's clock zone. 2027 has five eclipses (the brief listed four and
 * missed the Aug 17 penumbral lunar eclipse).
 *
 * Reference: F. Espenak, NASA/GSFC eclipse predictions (Five Millennium Canon of Solar /
 * Lunar Eclipses), as published per eclipse at eclipse.gsfc.nasa.gov and mirrored on
 * eclipsewise.com ("Greatest Eclipse … TD (… UT1)"). UT1 of greatest eclipse:
 *   2027-02-06 annular solar     16:00:48 TD (≈ 15:59:35 UT1)
 *   2027-02-20 penumbral lunar   23:14:05 TD (23:12:53 UT1)
 *   2027-07-18 penumbral lunar   16:04:10 TD (16:02:58 UT1)
 *   2027-08-02 total solar       10:07:50 TD (10:06:37 UT1)
 *   2027-08-17 penumbral lunar   07:14:58 TD (07:13:45 UT1)
 * 2029 has six eclipses (partial solar Jan 14, Jun 12, Jul 11, Dec 5; total lunar
 * Jun 26, Dec 20): a year with more than four must not be truncated.
 * Tolerance: kind and UT date exact; peak within 2 minutes (ΔT models differ by seconds).
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const { getEclipsesBetween } = await import('@/lib/astrology/foundation/eclipses')

const PUBLISHED_2027 = [
  { type: 'solar', kind: 'annular', ut1: '2027-02-06T15:59:35Z' },
  { type: 'lunar', kind: 'penumbral', ut1: '2027-02-20T23:12:53Z' },
  { type: 'lunar', kind: 'penumbral', ut1: '2027-07-18T16:02:58Z' },
  { type: 'solar', kind: 'total', ut1: '2027-08-02T10:06:37Z' },
  { type: 'lunar', kind: 'penumbral', ut1: '2027-08-17T07:13:45Z' },
] as const

const PUBLISHED_2029 = [
  { type: 'solar', kind: 'partial', date: '2029-01-14' },
  { type: 'solar', kind: 'partial', date: '2029-06-12' },
  { type: 'lunar', kind: 'total', date: '2029-06-26' },
  { type: 'solar', kind: 'partial', date: '2029-07-11' },
  { type: 'solar', kind: 'partial', date: '2029-12-05' },
  { type: 'lunar', kind: 'total', date: '2029-12-20' },
] as const

const TWO_MIN = 120_000

describeRealEphemeris('A5: eclipses vs the published canon', () => {
  it('2027: five eclipses, kinds, UT dates and greatest-eclipse instants', () => {
    const got = getEclipsesBetween(
      new Date('2027-01-01T00:00:00Z'),
      new Date('2028-01-01T00:00:00Z')
    )
    expect(got.map((e) => `${e.type}/${e.kind}`)).toEqual(
      PUBLISHED_2027.map((p) => `${p.type}/${p.kind}`)
    )
    got.forEach((e, i) => {
      const ref = Date.parse(PUBLISHED_2027[i].ut1)
      expect(e.date).toBe(PUBLISHED_2027[i].ut1.slice(0, 10))
      expect(e.peakUtc, e.date).toBeDefined()
      expect(
        Math.abs(Date.parse(e.peakUtc!) - ref),
        `${e.date} peak ${e.peakUtc}`
      ).toBeLessThanOrEqual(TWO_MIN)
    })
  })

  it('the counselor window [viewer day, +365 d) holds the same five', () => {
    const got = getEclipsesBetween(
      new Date('2026-12-07T03:00:00Z'),
      new Date('2027-12-07T03:00:00Z')
    )
    expect(got.map((e) => e.date)).toEqual(PUBLISHED_2027.map((p) => p.ut1.slice(0, 10)))
  })

  it('eclipse longitudes: solar at the Sun, lunar opposite the Sun (fresh ephemeris)', () => {
    for (const e of getEclipsesBetween(
      new Date('2027-01-01T00:00:00Z'),
      new Date('2028-01-01T00:00:00Z')
    )) {
      const sun = sky.lonAt('Sun', Date.parse(e.peakUtc!))
      const expected = e.type === 'solar' ? sun : (sun + 180) % 360
      expect(Math.abs(sky.signedArc(e.longitude, expected)), e.date).toBeLessThanOrEqual(0.6)
    }
  })

  it('civil dates follow the clock zone: 2027-02-06 15:59Z is 02-07 in Seoul, 02-06 in LA', () => {
    const feb = getEclipsesBetween(
      new Date('2027-02-01T00:00:00Z'),
      new Date('2027-02-10T00:00:00Z')
    )[0]
    expect(sky.ymdIn(Date.parse(feb.peakUtc!), 'Asia/Seoul')).toBe('2027-02-07')
    expect(sky.ymdIn(Date.parse(feb.peakUtc!), 'America/Los_Angeles')).toBe('2027-02-06')
    expect(sky.ymdIn(Date.parse(feb.peakUtc!), 'Europe/London')).toBe('2027-02-06')
  })

  it('2029: six eclipses, none truncated', () => {
    const got = getEclipsesBetween(
      new Date('2029-01-01T00:00:00Z'),
      new Date('2030-01-01T00:00:00Z')
    )
    expect(got.map((e) => `${e.date} ${e.type}/${e.kind}`)).toEqual(
      PUBLISHED_2029.map((p) => `${p.date} ${p.type}/${p.kind}`)
    )
  })
})
