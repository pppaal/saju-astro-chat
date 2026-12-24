/**
 * 셀프서비스 환불 — POST /api/me/refund-credit-pack
 *
 * 사용자가 자기 크레딧 팩(미사용 + 7일 이내 + source='purchase')을 직접
 * 환불하는 돈 흐름 라우트인데 커버리지 0% 였다. 자격 분기 전체와 Stripe
 * 멱등키(refund_pack_<purchaseId>) — 더블클릭/재시도 시 중복 환불을
 * Stripe 단에서 막는 핵심 — 를 잠근다. admin/refund-credit-pack 테스트와
 * 같은 mock 구성.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import Stripe from 'stripe'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 4,
    reset: Date.now() + 60000,
    limit: 5,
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
    bonusCreditPurchase: { findFirst: vi.fn(), count: vi.fn() },
    creditTransaction: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}))

vi.mock('@/lib/stripe/client', () => ({ getStripeOrNull: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { POST } from '@/app/api/me/refund-credit-pack/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { getStripeOrNull } from '@/lib/stripe/client'
import { creditExpiresAt, type CreditGrantSource } from '@/lib/config/creditValidity'
import { REFEREE_CREDITS } from '@/lib/referral/rewards'

// 원자적 claim+reclaim / 롤백 트랜잭션 mock. route 는 prisma.$transaction(cb)
// 를 interactive 형태로 호출하므로 cb(tx) 를 실행해 준다. updateMany 의 count
// 가 claim 성공/실패(TOCTOU)를 가른다.
let txMock: {
  bonusCreditPurchase: { updateMany: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> }
  $executeRaw: ReturnType<typeof vi.fn>
  creditTransaction: { create: ReturnType<typeof vi.fn> }
}

function setupTx(claimCount = 1) {
  txMock = {
    bonusCreditPurchase: {
      updateMany: vi.fn().mockResolvedValue({ count: claimCount }),
      update: vi.fn().mockResolvedValue({}),
    },
    $executeRaw: vi.fn().mockResolvedValue(1),
    creditTransaction: { create: vi.fn().mockResolvedValue({}) },
  }
  vi.mocked(prisma.$transaction).mockImplementation(
    // @ts-expect-error — interactive-transaction callback form
    async (cb: (tx: typeof txMock) => unknown) => cb(txMock)
  )
}

const userSession = { user: { id: 'user-1', email: 'user@example.com' }, expires: '2099-12-31' }

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost:3000/api/me/refund-credit-pack', {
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
    id: 're_1',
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
const connectionLost = () =>
  new Stripe.errors.StripeConnectionError({ message: 'hang up', type: 'api_error' } as RawError)

type PurchaseOverrides = {
  used?: number
  ageDays?: number
  source?: string
  expired?: boolean
  stripePaymentId?: string | null
}

function setupHappyPath(overrides: PurchaseOverrides = {}) {
  const {
    used = 0,
    ageDays = 1,
    source = 'purchase',
    expired = false,
    stripePaymentId = 'pi_1',
  } = overrides

  vi.mocked(getServerSession).mockResolvedValue(
    userSession as unknown as Awaited<ReturnType<typeof getServerSession>>
  )

  vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue({
    id: 'purchase-1',
    userId: 'user-1',
    amount: 100,
    remaining: 100 - used,
    expired,
    expiresAt: new Date(Date.now() + 80 * 24 * 60 * 60 * 1000),
    source,
    createdAt: new Date(Date.now() - ageDays * 24 * 60 * 60 * 1000),
    stripePaymentId,
  } as never)

  // 기본: claim 성공(count 1). TOCTOU 테스트에서 setupTx(0) 로 덮어쓴다.
  setupTx(1)

  vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([])
  // Friend bonuses given after this purchase that were used: none.
  vi.mocked(prisma.bonusCreditPurchase.count).mockResolvedValue(0)

  stripeMock = {
    refunds: {
      create: vi.fn().mockResolvedValue(stripeRefund()),
      list: vi.fn().mockResolvedValue({ data: [] }),
    },
  }
  vi.mocked(getStripeOrNull).mockReturnValue(stripeMock as never)
}

describe('POST /api/me/refund-credit-pack', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('인증/입력', () => {
    it('비로그인은 401', async () => {
      vi.mocked(getServerSession).mockResolvedValue(null)
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(401)
    })

    it('purchaseId 누락은 422', async () => {
      setupHappyPath()
      const res = await POST(makeRequest({}))
      expect(res.status).toBe(422)
      expect((await res.json()).error.message).toContain('purchaseId')
    })
  })

  describe('자격(eligibility) 분기', () => {
    it('내 구매가 아니거나 없으면 404 — 조회는 반드시 userId 로 스코프된다', async () => {
      setupHappyPath()
      vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue(null)

      const res = await POST(makeRequest({ purchaseId: 'someone-elses' }))

      expect(res.status).toBe(404)
      expect((await res.json()).error.message).toBe('purchase_not_found')
      // 소유권 우회 방지의 핵심: where 에 userId 가 포함되는지 잠근다.
      expect(prisma.bonusCreditPurchase.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'someone-elses', userId: 'user-1' },
        })
      )
    })

    it.each([
      ['referral', 'not_refundable_source'],
      ['promotion', 'not_refundable_source'],
      ['gift', 'not_refundable_source'],
    ])('source=%s 는 환불 불가(%s)', async (source, msg) => {
      setupHappyPath({ source })
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe(msg)
    })

    it('이미 만료/환불된 구매는 400', async () => {
      setupHappyPath({ expired: true })
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('already_refunded_or_expired')
    })

    it('일부 사용한 팩은 400 (used/total 표기)', async () => {
      setupHappyPath({ used: 30 })
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toContain('partially_used (used=30/100)')
    })

    it('7일 환불 기한 경과는 400', async () => {
      setupHappyPath({ ageDays: 8 })
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('refund_window_expired')
    })

    it('stripePaymentId 없는 레거시 구매는 셀프 환불 불가 안내', async () => {
      setupHappyPath({ stripePaymentId: null })
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('legacy_purchase_contact_support')
    })

    it('자격 미달이면 Stripe 환불·크레딧 회수가 절대 실행되지 않는다', async () => {
      setupHappyPath({ used: 30 })
      await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(stripeMock.refunds.create).not.toHaveBeenCalled()
      // claim 트랜잭션에도 진입하지 않는다(stale read 단계에서 컷).
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })
  })

  describe('환불 실행', () => {
    it('낸 돈을 전부 돌려준다 — 금액을 정하지 않고, Stripe 가 말한 금액과 통화를 답한다', async () => {
      setupHappyPath()
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      const data = (await res.json()).data

      expect(res.status).toBe(200)
      expect(data).toMatchObject({
        success: true,
        refundAmount: 999,
        currency: 'usd',
        stripeRefundId: 're_1',
        creditsRevoked: 100,
      })
      const [params] = stripeMock.refunds.create.mock.calls[0]
      expect(params).not.toHaveProperty('amount')
      // 회수는 Stripe 환불 *전에* 원자적 claim 으로 일어난다. claim 의 조건부
      // updateMany 가 "아직 완전 미사용"(remaining===amount, !expired)을 가드.
      expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'purchase-1', expired: false, remaining: 100 }),
          data: expect.objectContaining({ remaining: 0, expired: true }),
        })
      )
      expect(txMock.bonusCreditPurchase.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        stripeMock.refunds.create.mock.invocationCallOrder[0]
      )
      // claim 1회만(롤백 없음).
      expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    })

    it('손님이 자기 나라 돈으로 냈으면 그 통화로 답한다', async () => {
      setupHappyPath()
      stripeMock.refunds.create.mockResolvedValue(
        stripeRefund({
          presentment_details: { presentment_amount: 1200, presentment_currency: 'jpy' },
        })
      )
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect((await res.json()).data).toMatchObject({ refundAmount: 1200, currency: 'jpy' })
    })

    it('TOCTOU 방어 — claim 직전 일부 사용되면(count 0) 환불 거부, Stripe 미호출', async () => {
      setupHappyPath()
      // stale read 는 미사용처럼 보이지만 원자적 claim 시점엔 누가 써서 count 0.
      setupTx(0)
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))

      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('partially_used_or_already_refunded')
      // 현금 한 푼도 움직이지 않는다.
      expect(stripeMock.refunds.create).not.toHaveBeenCalled()
    })

    it('더블클릭/재시도 방어 — Stripe 멱등키가 purchaseId 에 고정된다', async () => {
      setupHappyPath()
      await POST(makeRequest({ purchaseId: 'purchase-1' }))

      // 같은 구매의 두 번째 시도는 같은 멱등키로 가서 Stripe 가 첫 환불
      // 결과를 재반환한다(이중 환불 불가). 키가 요청별 랜덤으로 바뀌는
      // 회귀가 가장 위험하므로 정확한 값으로 잠근다.
      expect(stripeMock.refunds.create).toHaveBeenCalledWith(
        expect.objectContaining({ payment_intent: 'pi_1', reason: 'requested_by_customer' }),
        { idempotencyKey: 'refund_pack_purchase-1' }
      )
    })

    it('Stripe 미설정이면 500 stripe_not_configured', async () => {
      setupHappyPath()
      vi.mocked(getStripeOrNull).mockReturnValue(null)
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(500)
      expect((await res.json()).error.message).toBe('stripe_not_configured')
    })

    it('Stripe 가 거절하면 500 — claim 을 되돌려 크레딧을 복원한다', async () => {
      setupHappyPath()
      stripeMock.refunds.create.mockRejectedValue(refusedByStripe())

      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))

      expect(res.status).toBe(500)
      expect((await res.json()).error.message).toBe('stripe_refund_failed')
      // claim 트랜잭션 + 롤백 트랜잭션 = 2회, pack 복원 update 호출.
      expect(prisma.$transaction).toHaveBeenCalledTimes(2)
      expect(txMock.bonusCreditPurchase.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'purchase-1' },
          data: expect.objectContaining({ remaining: 100, expired: false }),
        })
      )
    })
  })

  describe('Stripe 답이 애매할 때', () => {
    it('환불이 나간 걸 찾으면 환불로 답하고 크레딧은 거둔 채로 둔다', async () => {
      setupHappyPath()
      stripeMock.refunds.create.mockRejectedValue(connectionLost())
      stripeMock.refunds.list.mockResolvedValue({ data: [stripeRefund()] })

      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(200)
      expect((await res.json()).data).toMatchObject({ refundAmount: 999, currency: 'usd' })
      expect(txMock.bonusCreditPurchase.update).not.toHaveBeenCalled()
    })

    it('끝내 모르면 502 refund_unconfirmed — 크레딧을 돌려주지 않는다', async () => {
      setupHappyPath()
      stripeMock.refunds.create.mockRejectedValue(connectionLost())
      stripeMock.refunds.list.mockRejectedValue(connectionLost())

      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(502)
      expect((await res.json()).error.message).toBe('refund_unconfirmed')
      expect(prisma.$transaction).toHaveBeenCalledTimes(1)
      expect(txMock.bonusCreditPurchase.update).not.toHaveBeenCalled()
    })
  })

  describe('끝나지 않은 환불을 다시 누르면', () => {
    /** 크레딧은 거뒀고, 돈이 나갔는지는 모르는 팩. */
    function setupHeld() {
      setupHappyPath({ used: 100, expired: true, ageDays: 9 })
      vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
        { type: 'REVOKE', amount: -100 },
      ] as never)
    }

    it('이미 나간 환불을 찾아 금액을 답한다 — 새로 보내지 않는다', async () => {
      setupHeld()
      stripeMock.refunds.list.mockResolvedValue({ data: [stripeRefund()] })

      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(200)
      expect((await res.json()).data).toMatchObject({
        refundAmount: 999,
        currency: 'usd',
        creditsRevoked: 100,
      })
      expect(stripeMock.refunds.create).not.toHaveBeenCalled()
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('안 나갔으면 같은 키로 보낸다', async () => {
      setupHeld()
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(200)
      expect(stripeMock.refunds.create).toHaveBeenCalledWith(expect.anything(), {
        idempotencyKey: 'refund_pack_purchase-1',
      })
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('Stripe 가 거절해도 크레딧을 두 번 돌려줄 수 있는 되돌리기는 하지 않는다', async () => {
      setupHeld()
      stripeMock.refunds.create.mockRejectedValue(refusedByStripe())
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(502)
      expect((await res.json()).error.message).toBe('refund_unconfirmed')
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('그냥 만료된 팩은 여전히 환불 불가', async () => {
      setupHappyPath({ expired: true })
      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('already_refunded_or_expired')
      expect(stripeMock.refunds.create).not.toHaveBeenCalled()
    })
  })

  // A first purchase gives the friend bonus on top. The bonus ends before the pack, so it is spent
  // first. Once it has been used, the pack that brought it counts as used. The lots below get their
  // real end dates and are spent in the real order.
  describe('the friend bonus that came with a pack', () => {
    type Lot = {
      id: string
      userId: string
      source: CreditGrantSource
      amount: number
      remaining: number
      createdAt: Date
      expiresAt: Date
    }
    const DAY = 86_400_000

    const lot = (id: string, source: CreditGrantSource, amount: number, createdAt: Date): Lot => ({
      id,
      userId: 'user-1',
      source,
      amount,
      remaining: amount,
      createdAt,
      expiresAt: creditExpiresAt(source, createdAt),
    })

    function spend(lots: Lot[], n: number) {
      const order = lots
        .filter((l) => l.remaining > 0)
        .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())
      for (const l of order) {
        const take = Math.min(l.remaining, n)
        l.remaining -= take
        n -= take
      }
    }

    function firstPurchase() {
      const now = Date.now()
      const signup = lot('signup-1', 'signup', 5, new Date(now - 2 * DAY))
      const pack = lot('purchase-1', 'purchase', 8, new Date(now - DAY))
      const bonus = lot('referral-1', 'referral', REFEREE_CREDITS, new Date(now - DAY + 50))
      return { signup, pack, bonus, lots: [signup, pack, bonus] }
    }

    /** Both reads of the route answer from the list of lots. */
    function wire(lots: Lot[], target: Lot) {
      setupHappyPath()
      vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue({
        ...target,
        expired: false,
        stripePaymentId: 'pi_1',
      } as never)
      vi.mocked(prisma.bonusCreditPurchase.count).mockImplementation((async (args: {
        where: {
          userId: string
          source: string
          amount: number
          createdAt: { gte: Date }
          remaining: { lt: number }
        }
      }) => {
        const w = args.where
        return lots.filter(
          (l) =>
            l.userId === w.userId &&
            l.source === w.source &&
            l.amount === w.amount &&
            l.createdAt >= w.createdAt.gte &&
            l.remaining < w.remaining.lt
        ).length
      }) as never)
    }

    it('is spent before the pack', () => {
      const { signup, pack, bonus, lots } = firstPurchase()
      spend(lots, 10)
      expect([signup.remaining, bonus.remaining, pack.remaining]).toEqual([0, 0, 8])
    })

    it.each([
      ['all of it', 10],
      ['one credit of it', 6],
    ])('used (%s): the pack stays, no money moves', async (_name, credits) => {
      const { pack, lots } = firstPurchase()
      spend(lots, credits)
      wire(lots, pack)

      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))

      expect(res.status).toBe(400)
      expect((await res.json()).error.message).toBe('referral_bonus_used')
      expect(prisma.$transaction).not.toHaveBeenCalled()
      expect(stripeMock.refunds.create).not.toHaveBeenCalled()
    })

    it('not used, only sign-up credits spent: the pack is refunded', async () => {
      const { pack, lots } = firstPurchase()
      spend(lots, 5)
      wire(lots, pack)

      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(200)
      expect(stripeMock.refunds.create).toHaveBeenCalledTimes(1)
    })

    it('a pack bought later is refunded even when the bonus was used', async () => {
      const { lots } = firstPurchase()
      spend(lots, 18)
      const second = lot('purchase-2', 'purchase', 30, new Date(Date.now() - DAY / 2))
      lots.push(second)
      wire(lots, second)

      const res = await POST(makeRequest({ purchaseId: 'purchase-2' }))
      expect(res.status).toBe(200)
      expect(stripeMock.refunds.create).toHaveBeenCalledTimes(1)
    })

    it('a refund that is already under way is finished, not refused', async () => {
      const { pack, lots } = firstPurchase()
      spend(lots, 10)
      wire(lots, pack)
      vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue({
        ...pack,
        remaining: 0,
        expired: true,
        stripePaymentId: 'pi_1',
      } as never)
      vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
        {
          type: 'REVOKE',
          reason: 'self_refund',
          amount: -8,
          metadata: { purchaseId: 'purchase-1', initiatedBy: 'self' },
          createdAt: new Date(),
        },
      ] as never)

      const res = await POST(makeRequest({ purchaseId: 'purchase-1' }))
      expect(res.status).toBe(200)
      expect(prisma.bonusCreditPurchase.count).not.toHaveBeenCalled()
    })
  })
})
