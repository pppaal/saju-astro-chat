/**
 * Natal aspects closer than 5° are all listed. The engine rounds the orb to two decimals, and testing
 * the rounded value dropped the ones between 4.995° and 5°. Synthetic births, real ephemeris.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { collectAstroFacts } = await import('@/lib/destiny/astroFacts')

const ANGLES = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 }

describeRealEphemeris('astroFacts — the 5° limit uses the orb before rounding', () => {
  // [Seoul date, time, the aspect at the limit]
  it.each([
    ['1967-10-15', '15:06', 'Mars trine Jupiter'],
    ['1979-07-13', '14:59', 'Jupiter trine Neptune'],
    ['1984-01-22', '11:29', 'Mars sextile Jupiter'],
    ['1990-06-15', '10:20', null],
  ])('%s %s', async (birthDate, birthTime, atLimit) => {
    const facts = await collectAstroFacts({
      birthDate,
      birthTime,
      latitude: 37.5665,
      longitude: 126.978,
      timezone: 'Asia/Seoul',
      now: new Date('2026-12-01T00:00:00Z'),
    })
    // The same rule written out here from the longitudes.
    const { planets } = facts!.natal
    const expected: string[] = []
    planets.forEach((a, i) =>
      planets.slice(i + 1).forEach((b) => {
        const d = Math.abs(a.longitude - b.longitude)
        const sep = Math.min(d, 360 - d)
        for (const [type, deg] of Object.entries(ANGLES)) {
          if (Math.abs(sep - deg) < 5) expected.push(`${a.name} ${type} ${b.name}`)
        }
      })
    )
    const names = new Set(planets.map((p) => p.name))
    const listed = [...facts!.aspects.strong, ...facts!.aspects.mid]
      .filter((x) => names.has(x.from) && names.has(x.to))
      .map((x) => `${x.from} ${x.type} ${x.to}`)
    expect(listed.sort()).toEqual(expected.sort())
    if (atLimit) expect(listed).toContain(atLimit)
  })
})
