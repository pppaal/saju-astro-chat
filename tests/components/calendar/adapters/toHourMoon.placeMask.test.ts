/**
 * buildHourMoon — 출생시각·출생지 미상(natal.astro.placeUnreliable)이면 달 × 본명 ASC·MC 각을
 * 내지 않는다(리뷰 engine-1). 본명 ASC·MC 는 정오 앵커·타임존 기준점 좌표로 만든 날조라,
 * 월 캘린더(placeMask SSOT)·시진 상승궁처럼 여기서도 빠져야 한다. 행성 각은 그대로 남는다.
 */
import { describe, it, expect, vi } from 'vitest'
import type { Chart } from '@/lib/astrology/foundation/types'
import type { NatalContext } from '@/lib/calendar-engine/context/types'

// 시진마다 같은 트랜짓 차트 — 달 100°(게자리). 본명 점과의 각만 본다.
const transitChart = {
  planets: [{ name: 'Moon', longitude: 100, sign: 'Cancer', speed: 13, house: 0 }],
  ascendant: { name: 'Ascendant', longitude: 0, sign: 'Aries', house: 1 },
  mc: { name: 'MC', longitude: 270, sign: 'Capricorn', house: 10 },
} as unknown as Chart

vi.mock('@/lib/calendar-engine/ephe-cache', () => ({
  getCachedTransitChart: vi.fn(async () => transitChart),
}))

import { buildHourMoon } from '@/components/calendar/adapters/toHourMoon'

// 본명: ASC 100°(달과 합) · MC 190°(사각) · 금성 220°(삼각) · 태양 40°(각 없음).
const natalChart = {
  planets: [
    { name: 'Sun', longitude: 40, sign: 'Taurus', speed: 1, house: 0 },
    { name: 'Venus', longitude: 220, sign: 'Scorpio', speed: 1, house: 0 },
  ],
  ascendant: { name: 'Ascendant', longitude: 100, sign: 'Cancer', house: 1 },
  mc: { name: 'MC', longitude: 190, sign: 'Libra', house: 10 },
} as unknown as Chart

const natalOf = (placeUnreliable?: boolean) =>
  ({
    astro: {
      location: { latitude: 34.05, longitude: -118.24, timeZone: 'America/Los_Angeles' },
      chart: natalChart,
      ...(placeUnreliable ? { placeUnreliable: true } : {}),
    },
  }) as unknown as NatalContext

describe('buildHourMoon — placeUnreliable 마스킹', () => {
  it('출생시각·출생지를 알면 ASC·MC 각도 낸다 (대조군)', async () => {
    const bodies = (await buildHourMoon('2026-12-04', natalOf(false))).map((e) => e.body)
    expect(bodies).toEqual(expect.arrayContaining(['Ascendant', 'MC', 'Venus']))
  })

  it('placeUnreliable 이면 Ascendant·MC 각은 없고 행성 각만 남는다', async () => {
    const events = await buildHourMoon('2026-12-04', natalOf(true))
    const bodies = events.map((e) => e.body)
    expect(bodies).not.toContain('Ascendant')
    expect(bodies).not.toContain('MC')
    expect(bodies).toContain('Venus')
    for (const e of events) {
      expect(e.natalPointKo).not.toMatch(/상승점|중천/)
      expect(e.natalPointEn).not.toMatch(/ASC|MC/)
    }
  })
})
