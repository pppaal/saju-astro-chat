// @vitest-environment node
/**
 * 하늘 격자 기억(캘린더 속도, 2026-12) — 같은 달을 여는 두 번째 사람은 하늘을 다시 계산하지 않고,
 * 기억한 값은 Swiss Ephemeris 를 다시 부른 값과 비트까지 같다.
 */
import { describe, it, expect, vi } from 'vitest'

const calls = vi.fn()
vi.mock('@/lib/astrology/foundation/ephe', async (orig) => {
  const real = await orig<typeof import('@/lib/astrology/foundation/ephe')>()
  const sw = real.getSwisseph()
  const counted = new Proxy(sw, {
    get: (t, k) =>
      k === 'swe_calc_ut'
        ? (...a: Parameters<typeof sw.swe_calc_ut>) => (calls(), t.swe_calc_ut(...a))
        : Reflect.get(t, k),
  })
  return { ...real, getSwisseph: () => counted }
})

import {
  SKY_GRID_STEP,
  exactFastContacts,
  skyLongitudeAt,
  sweLongitudeAt,
  type FastBody,
} from '@/lib/calendar-engine/exactContacts'

const T0 = Date.UTC(2026, 11, 1)
const month = (timeZone: string, sun: number) => ({
  points: [{ name: 'Sun', longitude: sun }] as never,
  ascLongitude: null,
  timeZone,
  firstDate: '2026-12-01',
  lastDate: '2026-12-31',
})

describe('sky grid memo', () => {
  it('returns exactly what the ephemeris returns, on and off the grid', () => {
    for (const body of ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars'] as FastBody[]) {
      for (const t of [T0, T0 + 7 * SKY_GRID_STEP, T0 + 7 * SKY_GRID_STEP + 60_000]) {
        const direct = sweLongitudeAt(body, t)
        expect(skyLongitudeAt(body, t)).toBe(direct)
        expect(skyLongitudeAt(body, t)).toBe(direct)
      }
    }
  })

  it('the next person in the same month reuses the sky and gets the same contacts as alone', () => {
    exactFastContacts(month('America/New_York', 10))
    calls.mockClear()
    const shared = exactFastContacts(month('America/New_York', 200))
    const used = calls.mock.calls.length
    calls.mockClear()
    const alone = exactFastContacts({
      ...month('America/New_York', 200),
      longitudeAt: sweLongitudeAt,
    })
    expect(shared).toEqual(alone)
    expect(shared.length).toBeGreaterThan(0)
    // 격자(다섯 천체 × 약 373 순간)는 다시 부르지 않는다 — 접촉마다의 이분법만 남는다.
    expect(calls.mock.calls.length - used).toBeGreaterThan(1_800)
  })
})
