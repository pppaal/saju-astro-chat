/**
 * Tests for Admin Refund Credit Pack API
 * POST /api/admin/refund-credit-pack — refund the whole charge of a credit-pack
 * purchase and revoke the granted bonus credits.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import Stripe from 'stripe'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 19,
    reset: Date.now() + 60000,
    limit: 20,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    bonusCreditPurchase: { findFirst: vi.fn(), count: vi.fn(), updateMany: vi.fn() },
    userCredits: { findUnique: vi.fn() },
    creditTransaction: { findMany: vi.fn(), update: vi.fn() },
    $transaction: vi.fn(),
  },
}))

vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/auth/adminAudit', () => ({ logAdminAction: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/lib/stripe/client', () => ({ getStripeOrNull: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { POST } from '@/app/api/admin/refund-credit-pack/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'
import { logAdminAction } from '@/lib/auth/adminAudit'
import { getStripeOrNull } from '@/lib/stripe/client'

// 원자적 claim+reclaim / 롤백 트랜잭션 mock (me/refund-credit-pack 과 동일 패턴).
// updateMany 의 count 가 claim 성공/TOCTOU 실패를 가른다.
let txMock: {
  bonusCreditPurchase: { updateMany: ReturnType<typeof vi.fn> }
  $executeRaw: ReturnType<typeof vi.fn>
  creditTransaction: { create: ReturnType<typeof vi.fn> }
}

function setupTx(claimCount = 1) {
  txMock = {
    bonusCreditPurchase: { updateMany: vi.fn().mockResolvedValue({ count: claimCount }) },
    $executeRaw: vi.fn().mockResolvedValue(1),
    creditTransaction: { create: vi.fn().mockResolvedValue({}) },
  }
  vi.mocked(prisma.$transaction).mockImplementation(
    // @ts-expect-error — interactive-transaction callback form
    async (cb: (tx: typeof txMock) => unknown) => cb(txMock)
  )
}

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost:3000/api/admin/refund-credit-pack', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'vitest' },
    body: JSON.stringify(body),
  })
}

let stripeMock: {
  refunds: { create: ReturnType<typeof vi.fn>; list: ReturnType<typeof vi.fn> }
}

function stripeRefund(over: Record<string, unknown> = {}) {
  return {
    id: 're_test_123',
    status: 'succeeded',
    amount: 999,
    currency: 'usd',
    charge: { id: 'ch_1', amount: 999, currency: 'usd' },
    metadata: { type: 'credit_pack', purchaseId: 'purchase-1' },
    ...over,
  }
}

type RawError = ConstructorParameters<typeof Stripe.errors.StripeError>[0]
const refusedByStripe = () =>
  new Stripe.errors.StripeInvalidRequestError({
    message: 'charge disputed',
    type: 'invalid_request_error',
    statusCode: 400,
    code: 'charge_disputed',
  } as RawError)
const tooMany = () =>
  new Stripe.errors.StripeRateLimitError({
    message: 'slow down',
    type: 'invalid_request_error',
    statusCode: 429,
  } as RawError)
const connectionLost = () =>
  new Stripe.errors.StripeConnectionError({ message: 'hang up', type: 'api_error' } as RawError)

function setupHappyPath(overrides?: { used?: number; ageDays?: number }) {
  const { used = 0, ageDays = 1 } = overrides ?? {}
  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)

  vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue({
    id: 'purchase-1',
    userId: 'user-1',
    amount: 100,
    remaining: 100 - used,
    expired: false,
    expiresAt: new Date(Date.now() + 80 * 24 * 60 * 60 * 1000),
    createdAt: new Date(Date.now() - ageDays * 24 * 60 * 60 * 1000),
  } as any)

  vi.mocked(prisma.userCredits.findUnique).mockResolvedValue({ userId: 'user-1' } as any)

  // 기본: claim 성공(count 1). TOCTOU 테스트에서 setupTx(0) 로 덮어쓴다.
  setupTx(1)

  vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([])
  vi.mocked(prisma.bonusCreditPurchase.updateMany).mockResolvedValue({ count: 1 })
  // Friend bonuses given after this purchase that were used: none.
  vi.mocked(prisma.bonusCreditPurchase.count).mockResolvedValue(0)

  stripeMock = {
    refunds: {
      create: vi.fn().mockResolvedValue(stripeRefund()),
      list: vi.fn().mockResolvedValue({ data: [] }),
    },
  }
  vi.mocked(getStripeOrNull).mockReturnValue(stripeMock as any)
}

describe('POST /api/admin/refund-credit-pack', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.ADMIN_EMAILS = 'admin@example.com'
  })
  afterEach(() => {
    delete process.env.ADMIN_EMAILS
  })

  describe('Authentication & Authorization', () => {
    it('rejects unauthenticated requests', async () => {
      vi.mocked(getServerSession).mockResolvedValue(null)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(401)
    })

    it('rejects non-admin users', async () => {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(false)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(403)
    })
  })

  describe('Input validation & preconditions', () => {
    beforeEach(() => setupHappyPath())

    it('requires stripePaymentId', async () => {
      const res = await POST(makeRequest({}))
      expect(res.status).toBe(422)
      expect((await res.json()).error.message).toContain('stripePaymentId')
    })

    it('returns 500 when Stripe is not configured', async () => {
      vi.mocked(getStripeOrNull).mockReturnValue(null)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(500)
      expect((await res.json()).error.message).toBe('stripe_not_configured')
    })

    it('returns 404 when the purchase is not found', async () => {
      vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue(null)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_missing' }))
      expect(res.status).toBe(404)
      expect((await res.json()).error.message).toBe('purchase_not_found')
    })

    it('returns 400 when the purchase is already refunded (expired)', async () => {
      vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue({
        id: 'p',
        userId: 'user-1',
        amount: 100,
        remaining: 100,
        expired: true,
        createdAt: new Date(),
      } as any)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('already_refunded')
    })

    it('returns 400 when the user credits row is missing (deleted user)', async () => {
      vi.mocked(prisma.userCredits.findUnique).mockResolvedValue(null)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toContain('user_credits_missing')
    })

    it('returns 400 for a partially used pack without force', async () => {
      setupHappyPath({ used: 20 })
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toContain('partially_used')
    })

    it('returns 400 when outside the refund window without force', async () => {
      setupHappyPath({ ageDays: 30 })
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('refund_window_expired')
    })

    it('returns 400 when the friend bonus that came with the pack was used, without force', async () => {
      setupHappyPath()
      vi.mocked(prisma.bonusCreditPurchase.count).mockResolvedValue(1)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('referral_bonus_used')
      expect(prisma.$transaction).not.toHaveBeenCalled()
      expect(stripeMock.refunds.create).not.toHaveBeenCalled()
    })

    it('force=true skips the friend bonus check too', async () => {
      setupHappyPath()
      vi.mocked(prisma.bonusCreditPurchase.count).mockResolvedValue(1)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1', force: true }))
      expect(res.status).toBe(200)
      expect(prisma.bonusCreditPurchase.count).not.toHaveBeenCalled()
    })

    it('bypasses eligibility checks when force=true', async () => {
      setupHappyPath({ used: 50, ageDays: 90 })
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1', force: true }))
      expect(res.status).toBe(200)
    })
  })

  describe('Refund execution', () => {
    beforeEach(() => setupHappyPath())

    it('refunds the whole charge, reports Stripe amount and currency, and revokes credits', async () => {
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      const data = (await res.json()).data

      expect(res.status).toBe(200)
      expect(data).toMatchObject({
        success: true,
        refundAmount: 999,
        originalAmount: 999,
        currency: 'usd',
        stripeRefundId: 're_test_123',
        creditsRevoked: 100,
        alreadyUsedCredits: 0,
      })
      const [params, options] = stripeMock.refunds.create.mock.calls[0]
      expect(params).toMatchObject({ payment_intent: 'pi_1' })
      expect(params).not.toHaveProperty('amount')
      expect(options).toMatchObject({ idempotencyKey: 'refund_pack_purchase-1' })
      // 회수는 Stripe 환불 *전에* 원자적 claim 으로(비-force → remaining===amount 가드).
      expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'purchase-1', expired: false, remaining: 100 }),
          data: expect.objectContaining({ remaining: 0, expired: true }),
        })
      )
      expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    })

    it('answers in the currency that was charged', async () => {
      stripeMock.refunds.create.mockResolvedValue(
        stripeRefund({
          amount: 5900,
          currency: 'krw',
          charge: { id: 'ch_1', amount: 5900, currency: 'krw' },
        })
      )
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect((await res.json()).data).toMatchObject({
        refundAmount: 5900,
        originalAmount: 5900,
        currency: 'krw',
      })
    })

    it('Stripe 가 거절하면 500 — claim 을 롤백해 크레딧을 복원한다', async () => {
      stripeMock.refunds.create.mockRejectedValue(refusedByStripe())
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(500)
      expect((await res.json()).error.message).toBe('stripe_refund_failed')
      // claim + 롤백 = 2회. 롤백은 claim 이 적은 시각일 때만 pack 을 연다.
      expect(prisma.$transaction).toHaveBeenCalledTimes(2)
      const [claim, rollback] = txMock.bonusCreditPurchase.updateMany.mock.calls.map(([c]) => c)
      expect(rollback).toMatchObject({
        where: { id: 'purchase-1', expired: true, expiresAt: claim.data.expiresAt },
        data: { remaining: 100, expired: false },
      })
    })

    it('거절당한 사이 다른 요청이 이 환불을 이어받았으면 크레딧을 돌려주지 않는다', async () => {
      txMock.bonusCreditPurchase.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 })
      stripeMock.refunds.create.mockRejectedValue(tooMany())
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(502)
      expect((await res.json()).error.message).toBe('refund_unconfirmed')
      expect(txMock.creditTransaction.create).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['찾아볼 수도 없으면', connectionLost()],
      ['찾아보기를 Stripe 가 막으면', tooMany()],
    ])('답이 애매하고 %s 502 — 크레딧은 거둔 채로, 감사 로그엔 실패로', async (_name, error) => {
      stripeMock.refunds.create.mockRejectedValue(connectionLost())
      stripeMock.refunds.list.mockRejectedValue(error)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(502)
      expect((await res.json()).error.message).toBe('refund_unconfirmed')
      expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledTimes(1)
      expect(logAdminAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'refund_credit_pack',
          targetId: 'pi_1',
          success: false,
          errorMessage: 'refund_unconfirmed',
        })
      )
    })

    /** 크레딧은 거뒀고, 원장이 Stripe 환불을 이렇게 적어 둔 팩. */
    function setupClosed(stripeRefund: string) {
      vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue({
        id: 'purchase-1',
        userId: 'user-1',
        amount: 100,
        remaining: 0,
        expired: true,
        expiresAt: new Date(),
        createdAt: new Date(),
      } as any)
      vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
        { id: 'tx-1', type: 'REVOKE', amount: -70, sourceRef: 'pi_1', metadata: { stripeRefund } },
      ] as any)
    }

    it('끝난 환불을 다시 누르면 400 — 감사 로그에 두 번 남지 않는다', async () => {
      setupClosed('re_test_123')
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1', force: true }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('already_refunded')
      expect(stripeMock.refunds.list).not.toHaveBeenCalled()
      expect(logAdminAction).not.toHaveBeenCalled()
    })

    it('끝나지 않은 환불을 다른 요청이 막 이어받았으면 Stripe 를 부르지 않는다', async () => {
      setupClosed('open')
      vi.mocked(prisma.bonusCreditPurchase.updateMany).mockResolvedValue({ count: 0 })
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('refund_in_progress')
      expect(stripeMock.refunds.list).not.toHaveBeenCalled()
    })

    it('끝나지 않은 환불을 다시 누르면 이어서 끝낸다 — 크레딧을 두 번 거두지 않는다', async () => {
      setupClosed('open')
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(200)
      expect((await res.json()).data).toMatchObject({
        refundAmount: 999,
        creditsRevoked: 70,
        alreadyUsedCredits: 30,
      })
      expect(prisma.$transaction).not.toHaveBeenCalled()
      expect(stripeMock.refunds.create).toHaveBeenCalledTimes(1)
    })

    it('TOCTOU 방어 — claim 직전 사용되면(count 0) 400, Stripe 미호출', async () => {
      setupTx(0)
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('partially_used_or_already_refunded')
      expect(stripeMock.refunds.create).not.toHaveBeenCalled()
    })

    it('force=true 는 현재 remaining 만 회수 대상으로 claim 한다(부분 사용 pack)', async () => {
      setupHappyPath({ used: 30 }) // remaining = 70
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1', force: true }))
      expect(res.status).toBe(200)
      // 비-force 면 100 가드지만 force 는 현재 remaining(70)으로 claim.
      expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ remaining: 70 }) })
      )
      const data = (await res.json()).data
      expect(data).toMatchObject({ creditsRevoked: 70, alreadyUsedCredits: 30 })
      // 일부 쓴 팩도 결제 전액을 돌려준다.
      expect(stripeMock.refunds.create.mock.calls[0][0]).not.toHaveProperty('amount')
    })

    it('다 쓴 팩의 강제 환불이 애매하면 팩을 열어 둔다 — 다시 누를 수 있다', async () => {
      setupHappyPath({ used: 100 })
      stripeMock.refunds.create.mockRejectedValue(connectionLost())
      stripeMock.refunds.list.mockRejectedValue(connectionLost())
      const res = await POST(makeRequest({ stripePaymentId: 'pi_1', force: true }))
      expect((await res.json()).error.message).toBe('refund_unconfirmed')
      expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ remaining: 0, expired: false }) })
      )
    })

    it('writes a successful audit log entry', async () => {
      await POST(makeRequest({ stripePaymentId: 'pi_1' }))
      expect(logAdminAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'refund_credit_pack',
          success: true,
          metadata: expect.objectContaining({
            originalAmount: 999,
            refundAmount: 999,
            currency: 'usd',
            feeWithheld: 0,
          }),
        })
      )
    })
  })
})
