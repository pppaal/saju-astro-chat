import { describe, it, expect, afterEach } from 'vitest'
import { maxSlidingWindowSum, getAnomalyThresholds } from '@/lib/admin/anomaly'

const H = 3600_000
const t = (h: number) => new Date(Date.UTC(2026, 11, 9) + h * H)

describe('maxSlidingWindowSum', () => {
  it('finds the heaviest window of the given length', () => {
    const r = maxSlidingWindowSum(
      [
        { at: t(0), value: 300 },
        { at: t(10), value: 250 }, // 300 + 250 within 24h
        { at: t(30), value: 100 }, // 250 + 100 within 24h
      ],
      24 * H
    )
    expect(r.max).toBe(550)
    expect(r.windowStart).toEqual(t(0))
    expect(r.windowEnd).toEqual(t(10))
  })

  it('treats events exactly one window apart as separate windows', () => {
    const r = maxSlidingWindowSum(
      [
        { at: t(0), value: 600 },
        { at: t(24), value: 600 },
      ],
      24 * H
    )
    expect(r.max).toBe(600)
  })

  it('handles unsorted input and empty input', () => {
    expect(maxSlidingWindowSum([], 24 * H).max).toBe(0)
    expect(
      maxSlidingWindowSum(
        [
          { at: t(5), value: 1 },
          { at: t(1), value: 2 },
        ],
        24 * H
      ).max
    ).toBe(3)
  })
})

describe('getAnomalyThresholds', () => {
  afterEach(() => {
    delete process.env.ANOMALY_CONSUME_THRESHOLD
  })
  it('uses defaults and env overrides', () => {
    expect(getAnomalyThresholds()).toEqual({ windowHours: 24, consume: 1000, freeGrant: 500 })
    process.env.ANOMALY_CONSUME_THRESHOLD = '2000'
    expect(getAnomalyThresholds().consume).toBe(2000)
  })
})
