// "Paid and got no credits": the same rule as the admin page 결제·웹훅. All payments are made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  stripeEventLog: { findMany: vi.fn() },
  bonusCreditPurchase: { findMany: vi.fn() },
  adminAuditLog: { findMany: vi.fn() },
}))
const warn = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db/prisma', () => ({ prisma: db }))
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn, error: vi.fn(), debug: vi.fn() } }))

import { countPaidWithoutCredits, paidWithoutCreditsText } from '@/lib/sales/watch'

const NOW = new Date('2027-02-15T11:10:00Z')
const SINCE = new Date('2027-01-18T05:00:00Z')
const event = (paymentIntentId?: string, sessionId?: string) => ({
  metadata: { paymentIntentId, sessionId },
})
const count = () => countPaidWithoutCredits(SINCE, NOW)

beforeEach(() => {
  db.stripeEventLog.findMany.mockReset().mockResolvedValue([])
  db.bonusCreditPurchase.findMany.mockReset().mockResolvedValue([])
  db.adminAuditLog.findMany.mockReset().mockResolvedValue([])
  warn.mockClear()
})

describe('countPaidWithoutCredits', () => {
  it('nothing failed: 0, without a second question', async () => {
    expect(await count()).toBe(0)
    expect(db.bonusCreditPurchase.findMany).not.toHaveBeenCalled()
    const { where } = db.stripeEventLog.findMany.mock.calls[0][0]
    expect(where.success).toBe(false)
    expect(where.processedAt).toEqual({ gte: SINCE, lt: new Date('2027-02-15T10:10:00Z') })
  })

  it('counts a payment once and leaves out what came later or was repaired by hand', async () => {
    db.stripeEventLog.findMany.mockResolvedValue([
      event('pi_open', 'cs_open'),
      event('pi_open', 'cs_open'),
      event('pi_later'),
      event('pi_hand'),
      event(undefined, 'cs_hand'),
    ])
    db.bonusCreditPurchase.findMany.mockResolvedValue([{ stripePaymentId: 'pi_later' }])
    db.adminAuditLog.findMany.mockResolvedValue([
      { targetId: 'pi_hand', metadata: { sessionId: 'cs_hand' } },
    ])
    expect(await count()).toBe(1)
  })

  it('a failed event that names no payment is no alarm', async () => {
    db.stripeEventLog.findMany.mockResolvedValue([event(), { metadata: null }])
    expect(await count()).toBe(0)
  })

  it('not read is not 0, and the log has no details', async () => {
    db.stripeEventLog.findMany.mockRejectedValue(new Error('made-up inner text'))
    expect(await count()).toBeUndefined()
    expect(JSON.stringify(warn.mock.calls)).not.toContain('inner text')
  })
})

describe('paidWithoutCreditsText', () => {
  it('speaks only of a number above 0', () => {
    expect(paidWithoutCreditsText(0)).toBe('')
    expect(paidWithoutCreditsText(undefined)).toBe('')
    expect(paidWithoutCreditsText(3)).toContain('3건')
  })
})
