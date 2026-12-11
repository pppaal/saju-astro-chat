/**
 * Exact lunations (v21) — moon phases start on the local date of the exact boundary
 * instant, not on the first local noon that falls inside the phase.
 *
 * Reference instants are the published new and full moons for Dec 2026 - Jan 2027
 * (UTC, to the minute): new 2026-12-09 00:52, full 2026-12-24 01:28,
 * new 2027-01-07 20:24, full 2027-01-22 12:17. The old noon-sampled bucket put the
 * Seoul new moon of Jan 8 (05:24 local) right, but started the Chicago full moon of
 * Dec 23 (19:28 local) a day late, on Dec 24.
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { phaseBoundaries } = await import('@/lib/calendar-engine/lunations')
const { default: moonPhaseVoc } =
  await import('@/lib/calendar-engine/extractors/astro-moon-phase-voc')
const { createCache } = await import('@/lib/calendar-engine/cache')

const PUBLISHED: Array<{ phase: string; utc: string }> = [
  { phase: 'new_moon', utc: '2026-12-09T00:52Z' },
  { phase: 'full_moon', utc: '2026-12-24T01:28Z' },
  { phase: 'new_moon', utc: '2027-01-07T20:24Z' },
  { phase: 'full_moon', utc: '2027-01-22T12:17Z' },
]

const principal = (tz: string) =>
  phaseBoundaries(Date.UTC(2026, 11, 1), Date.UTC(2027, 1, 1), tz).filter(
    (b) => b.phase === 'new_moon' || b.phase === 'full_moon'
  )

function ctx(timeZone: string, latitude: number, longitude: number, start: string, end: string) {
  return {
    natal: { astro: { location: { timeZone, latitude, longitude } } },
    range: { start, end, granularity: 'day' },
    cache: createCache(),
  } as unknown as Parameters<typeof moonPhaseVoc.extract>[0]
}

describeRealEphemeris('exact lunations', () => {
  it('new and full moon instants match the published times within 2 minutes', () => {
    const got = principal('UTC')
    expect(got.map((b) => b.phase)).toEqual(PUBLISHED.map((p) => p.phase))
    got.forEach((b, i) => {
      expect(Math.abs(b.atMs - Date.parse(PUBLISHED[i].utc))).toBeLessThanOrEqual(2 * 60_000)
    })
  })

  it('the local date follows the zone of the instant', () => {
    expect(principal('Asia/Seoul').map((b) => b.date)).toEqual([
      '2026-12-09',
      '2026-12-24',
      '2027-01-08',
      '2027-01-22',
    ])
    expect(principal('America/Chicago').map((b) => b.date)).toEqual([
      '2026-12-08',
      '2026-12-23',
      '2027-01-07',
      '2027-01-22',
    ])
  })

  it('boundaries come in phase order, one every 3-5 days', () => {
    const all = phaseBoundaries(Date.UTC(2026, 11, 1), Date.UTC(2027, 1, 1), 'UTC')
    for (let i = 1; i < all.length; i++) {
      const gapDays = (all[i].atMs - all[i - 1].atMs) / 86_400_000
      expect(gapDays).toBeGreaterThan(2.5)
      expect(gapDays).toBeLessThan(5.5)
    }
  })

  it('the moon-phase signal starts on the exact local date and peaks at the exact minute', async () => {
    const out = await moonPhaseVoc.extract(
      ctx('America/Chicago', 41.88, -87.63, '2026-12-01T00:00:00.000Z', '2026-12-31T23:59:59.999Z')
    )
    const full = out.find(
      (s) =>
        s.kind === 'moon-phase' && (s.evidence.detail as { phase: string }).phase === 'full_moon'
    )!
    expect(full.active.start).toBe('2026-12-23T00:00:00.000Z')
    expect(full.active.peak).toBe('2026-12-23T19:28:00.000Z')
    expect(full.polarity).toBe(0)
    const d = full.evidence.detail as Record<string, string>
    expect(d.exactLocalDate).toBe('2026-12-23')
    expect(d.exactAt).toBe('2026-12-24T01:28:00.000Z')
    // The run ends the day before the next phase starts (waning gibbous).
    const next = out.find(
      (s) =>
        s.kind === 'moon-phase' &&
        (s.evidence.detail as { phase: string }).phase === 'waning_gibbous' &&
        s.active.start > full.active.start
    )!
    expect(Date.parse(full.active.end) + 1).toBe(Date.parse(next.active.start))
  })

  it('a one-day build sees the same run as the month build (range invariance)', async () => {
    const month = await moonPhaseVoc.extract(
      ctx('Asia/Seoul', 37.57, 126.98, '2026-12-01T00:00:00.000Z', '2026-12-31T23:59:59.999Z')
    )
    const day = await moonPhaseVoc.extract(
      ctx('Asia/Seoul', 37.57, 126.98, '2026-12-24T00:00:00.000Z', '2026-12-24T23:59:59.999Z')
    )
    const pick = (xs: typeof month) =>
      xs
        .filter((s) => s.kind === 'moon-phase' && s.active.start <= '2026-12-24T23:59:59.999Z')
        .filter((s) => s.active.end >= '2026-12-24T00:00:00.000Z')
        .map((s) => JSON.stringify(s))
    expect(pick(day)).toEqual(pick(month))
    expect(pick(day)).toHaveLength(1)
  })
})
