import { describe, it, expect, afterEach, vi } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    bonusCreditPurchase: { findMany: vi.fn() },
    creditTransaction: { findMany: vi.fn() },
  },
}))

import {
  maxSlidingWindowSum,
  getAnomalyThresholds,
  loadFreeGrantLots,
  countsAsFreeGrant,
} from '@/lib/admin/anomaly'
import { prisma } from '@/lib/db/prisma'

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

  it('with endFrom, only counts windows that end at or after it', () => {
    const events = [
      { at: t(0), value: 600 },
      { at: t(1), value: 600 }, // 1200, ends at t(1)
      { at: t(30), value: 100 },
    ]
    expect(maxSlidingWindowSum(events, 24 * H, { endFrom: t(1) }).max).toBe(1200)
    // t(1) 이후에 끝나는 창은 t(30) 하나(창 안에 100 만)
    const r = maxSlidingWindowSum(events, 24 * H, { endFrom: t(2) })
    expect(r.max).toBe(100)
    expect(r.windowEnd).toEqual(t(30))
    // 새 이벤트가 옛 이벤트와 같은 창이면 합쳐서 본다
    expect(
      maxSlidingWindowSum([...events, { at: t(20), value: 50 }], 24 * H, { endFrom: t(2) }).max
    ).toBe(1250)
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

describe('loadFreeGrantLots', () => {
  it('returns each free lot with the revoked part taken off, keeping the signup lot', async () => {
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
      { id: 'lotA', userId: 'user43', amount: 400, source: 'referral', createdAt: t(1) },
      { id: 'lotB', userId: 'user43', amount: 5, source: 'signup', createdAt: t(0) },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { amount: -150, metadata: { purchaseId: 'lotA' } },
      { amount: -100, metadata: { purchaseId: 'lotA' } },
      { amount: -9, metadata: null },
    ] as any)
    const lots = await loadFreeGrantLots(t(-24))
    expect(lots).toEqual([
      expect.objectContaining({ id: 'lotA', amount: 400, revoked: 250, net: 150 }),
      expect.objectContaining({ id: 'lotB', amount: 5, revoked: 0, net: 5, source: 'signup' }),
    ])
    const lotWhere = (vi.mocked(prisma.bonusCreditPurchase.findMany).mock.calls[0][0] as any).where
    expect(lotWhere).toEqual({ stripePaymentId: null, createdAt: { gte: t(-24) } })
    expect(countsAsFreeGrant('signup')).toBe(false)
    expect(countsAsFreeGrant('referral')).toBe(true)
  })
})
