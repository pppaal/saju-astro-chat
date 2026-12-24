// @vitest-environment node
/**
 * A credit pack can be paid back by the customer (/api/me/refund-credit-pack) and by an admin
 * (/api/admin/refund-credit-pack). Both hold the same formula and the same steps, typed twice.
 * This test runs both, so that they cannot drift apart before they become one
 * (docs/REFACTOR_PLAN.md). It compares the two sums; it does not say the formula is right.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const steps = vi.hoisted(() => ({
  claim: vi.fn(),
  rollback: vi.fn(),
  lookup: vi.fn(),
  refund: vi.fn(),
  purchase: vi.fn(),
}))

vi.mock('@/lib/auth/session', () => ({
  getServerSession: vi.fn().mockResolvedValue({ user: { id: 'user-1', email: 'a@example.com' } }),
}))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn().mockResolvedValue(true) }))
vi.mock('@/lib/auth/adminAudit', () => ({ logAdminAction: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/referral', () => ({ reverseReferralRewardOnRefund: vi.fn() }))
vi.mock('@/lib/credits/creditService', () => ({
  claimBonusPurchaseForRefund: steps.claim,
  rollbackBonusPurchaseRefundClaim: steps.rollback,
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    bonusCreditPurchase: { findFirst: steps.purchase },
    userCredits: { findUnique: vi.fn().mockResolvedValue({ userId: 'user-1' }) },
  },
}))
vi.mock('@/lib/stripe/client', () => ({
  getStripeOrNull: () => ({
    paymentIntents: { retrieve: steps.lookup },
    refunds: { create: steps.refund },
  }),
}))

import { POST as byCustomer } from '@/app/api/me/refund-credit-pack/route'
import { POST as byAdmin } from '@/app/api/admin/refund-credit-pack/route'

const ROUTES = [
  { who: 'the customer', post: byCustomer, path: 'me', body: { purchaseId: 'pack-1' } },
  { who: 'an admin', post: byAdmin, path: 'admin', body: { stripePaymentId: 'pi_1' } },
]

const ask = ({ post, path, body }: (typeof ROUTES)[number]) =>
  post(
    new NextRequest(`http://localhost:3000/api/${path}/refund-credit-pack`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'vitest' },
      body: JSON.stringify(body),
    })
  )

const paid = (amount: number, fee?: number) =>
  steps.lookup.mockResolvedValue({
    amount_received: amount,
    latest_charge: fee === undefined ? null : { balance_transaction: { amount, fee } },
  })

beforeEach(() => {
  vi.clearAllMocks()
  steps.purchase.mockResolvedValue({
    id: 'pack-1',
    userId: 'user-1',
    amount: 30,
    remaining: 30,
    expired: false,
    expiresAt: null,
    source: 'purchase',
    createdAt: new Date(),
    stripePaymentId: 'pi_1',
  })
  steps.claim.mockResolvedValue({ claimed: true })
  steps.refund.mockResolvedValue({ id: 're_1' })
  paid(10000, 350)
})

describe('both ways to pay back a pack', () => {
  // Won, and cents of a dollar price.
  it.each([4900, 12900, 53900, 1290, 4999])(
    'give back the same sum when Stripe does not tell its fee (%i paid)',
    async (amount) => {
      paid(amount)
      const sums: number[] = []
      for (const route of ROUTES) {
        steps.refund.mockClear()
        expect((await ask(route)).status).toBe(200)
        sums.push(steps.refund.mock.calls[0][0].amount)
      }
      expect(sums[0]).toBe(sums[1])
      expect(sums[0]).toBeGreaterThan(0)
      expect(sums[0]).toBeLessThan(amount)
    }
  )
})

describe.each(ROUTES)('$who', (route) => {
  it('gets the sum without the fee that Stripe took', async () => {
    expect((await ask(route)).status).toBe(200)
    expect(steps.refund.mock.calls[0][0]).toMatchObject({ payment_intent: 'pi_1', amount: 9650 })
  })

  it('loses the credits first; then the money moves, once for each pack', async () => {
    await ask(route)
    expect(steps.claim.mock.calls[0][0]).toMatchObject({
      purchaseId: 'pack-1',
      ownerUserId: 'user-1',
      amount: 30,
      expectedRemaining: 30,
    })
    expect(steps.claim.mock.invocationCallOrder[0]).toBeLessThan(
      steps.refund.mock.invocationCallOrder[0]
    )
    expect(steps.refund.mock.calls[0][1]).toEqual({ idempotencyKey: 'refund_pack_pack-1' })
  })

  it('gets no money when the credits were used in the meantime', async () => {
    steps.claim.mockResolvedValue({ claimed: false })
    expect((await ask(route)).status).toBe(400)
    expect(steps.refund).not.toHaveBeenCalled()
  })

  it('has the credits back when Stripe refuses', async () => {
    steps.refund.mockRejectedValue(new Error('refused'))
    expect((await ask(route)).status).toBe(500)
    expect(steps.rollback).toHaveBeenCalledTimes(1)
    expect(steps.rollback.mock.calls[0][0]).toMatchObject({
      purchaseId: 'pack-1',
      reclaimed: 30,
      restoreRemaining: 30,
    })
  })
})
