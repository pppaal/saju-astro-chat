/**
 * Eclipse text names the real aspect (v21): a square is "square to" a natal point, not "on"
 * it, and the line makes no duration promise (the old text said "effect ~6 months").
 */
import { describe, it, expect, vi } from 'vitest'

const impact = vi.hoisted(() => ({ aspectType: 'square' as string, affectedPoint: 'Saturn' }))

vi.mock('@/lib/astrology/foundation/eclipses', () => {
  const eclipse = {
    type: 'solar',
    date: '2027-02-06',
    peakUtc: '2027-02-06T15:59:00Z',
    longitude: 317.6,
    sign: 'Aquarius',
    degree: 17.6,
    description: '2027-02-06 금환일식',
    kind: 'annular',
  }
  return {
    getEclipsesBetween: () => [eclipse],
    findEclipseImpact: () => [
      {
        eclipse,
        affectedPoint: impact.affectedPoint,
        aspectType: impact.aspectType,
        orb: 0.6,
        house: 5,
        interpretation: 'synthetic',
      },
    ],
  }
})

import astroEclipseExtractor from '@/lib/calendar-engine/extractors/astro-eclipse'
import type { ExtractorContext } from '@/lib/calendar-engine/types'

const ctx = {
  natal: {
    input: { timeZone: 'America/New_York' },
    astro: { chart: {} },
  } as unknown as ExtractorContext['natal'],
  range: { start: '2027-02-01', end: '2027-02-28', granularity: 'day' },
  cache: { get: () => undefined, set: () => {} },
} as ExtractorContext

async function textFor(aspectType: string) {
  impact.aspectType = aspectType
  const [s] = await astroEclipseExtractor.extract(ctx)
  return { en: s!.english!, ko: s!.korean! }
}

describe('astro-eclipse — wording follows the aspect', () => {
  it('square reads "square to", not "on"', async () => {
    const { en, ko } = await textFor('square')
    expect(en).toMatch(/^Solar eclipse square to natal Saturn — in astrology, a turning point/)
    expect(en).not.toMatch(/eclipse on natal/)
    expect(ko).toContain('90° 각(스퀘어)을 이뤄요')
  })

  it('conjunction reads "on", opposition reads "opposite"', async () => {
    expect((await textFor('conjunction')).en).toMatch(/^Solar eclipse on natal Saturn/)
    expect((await textFor('opposition')).en).toMatch(/^Solar eclipse opposite natal Saturn/)
    expect((await textFor('opposition')).ko).toContain('맞은편(충)을 이뤄요')
  })

  it('makes no duration promise and stays a tendency', async () => {
    for (const a of ['conjunction', 'opposition', 'square']) {
      const { en, ko } = await textFor(a)
      expect(en).not.toMatch(/month|~|will /i)
      expect(ko).not.toMatch(/개월|~/)
      expect(en).toContain('tends to')
    }
  })
})
