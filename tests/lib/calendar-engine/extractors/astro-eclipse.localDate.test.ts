/**
 * 일식·월식 정점 = 출생 tz 의 민용 날짜(캘린더 셀 규약 §3.1), UTC 날짜가 아니다
 * (캘린더 감사 engine-accuracy-18). 2027-02-06T15:59Z 금환일식은 서울 02-07 00:59 라
 * 서울·시드니 셀에서는 02-07 이 정점이어야 한다(예전엔 UTC 날짜 02-06).
 */
import { describe, it, expect, vi } from 'vitest'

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
        affectedPoint: 'Sun',
        aspectType: 'conjunction',
        orb: 0.6,
        house: 5,
        interpretation: 'synthetic',
      },
    ],
  }
})

import astroEclipseExtractor from '@/lib/calendar-engine/extractors/astro-eclipse'
import type { ExtractorContext } from '@/lib/calendar-engine/types'

function ctxFor(timeZone: string): ExtractorContext {
  return {
    natal: { input: { timeZone }, astro: { chart: {} } } as unknown as ExtractorContext['natal'],
    range: { start: '2027-02-01', end: '2027-02-28', granularity: 'day' },
    cache: { get: () => undefined, set: () => {} },
  } as ExtractorContext
}

async function peakOf(tz: string) {
  const [s] = await astroEclipseExtractor.extract(ctxFor(tz))
  return s!.active
}

describe('astro-eclipse — peak on the birthplace civil date', () => {
  it('Seoul reads the 15:59Z maximum as 02-07 and windows ±14 local days from it', async () => {
    const a = await peakOf('Asia/Seoul')
    expect(a.peak.slice(0, 10)).toBe('2027-02-07')
    expect(a.start.slice(0, 10)).toBe('2027-01-24')
    expect(a.end.slice(0, 10)).toBe('2027-02-21')
  })

  it('Sydney is also 02-07, New York stays 02-06', async () => {
    expect((await peakOf('Australia/Sydney')).peak.slice(0, 10)).toBe('2027-02-07')
    expect((await peakOf('America/New_York')).peak.slice(0, 10)).toBe('2027-02-06')
  })

  it('the peak carries the local wall clock, not a UTC instant (cell bucketing slices it)', async () => {
    expect((await peakOf('Asia/Seoul')).peak).toBe('2027-02-07T00:59:00')
  })
})
