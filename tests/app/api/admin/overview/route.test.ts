/**
 * Tests for Admin Overview API
 * GET /api/admin/overview — lightweight DB aggregates for the /admin page.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: Date.now() + 60000,
    limit: 30,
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
    user: { count: vi.fn(), findMany: vi.fn() },
    tarotReading: { count: vi.fn(), groupBy: vi.fn() },
    counselorChatSession: { count: vi.fn(), groupBy: vi.fn() },
    creditTransaction: { groupBy: vi.fn() },
    bonusCreditPurchase: {
      aggregate: vi.fn(),
      count: vi.fn(),
      groupBy: vi.fn(),
      findMany: vi.fn(),
    },
  },
}))

vi.mock('@/lib/admin/packRefunds', () => ({
  findPackRefunds: vi.fn(async () => new Map()),
}))

vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/overview/route'
import { findPackRefunds } from '@/lib/admin/packRefunds'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'
import { logger } from '@/lib/logger'

function createRequest(): NextRequest {
  return new NextRequest(new URL('http://localhost:3000/api/admin/overview'))
}

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function setupHappyPath(overrides?: {
  usersTotal?: number
  usersToday?: number
  users7d?: number
  users30d?: number
  readingsTotal?: number
  readingsToday?: number
  activeToday?: number
  bonusOutstanding?: number
  purchaseCount?: number
  purchasesToday?: number
  purchases7d?: number
  purchases30d?: number
  payingUsers?: number
}) {
  const o = {
    usersTotal: 250,
    usersToday: 3,
    users7d: 20,
    users30d: 60,
    readingsTotal: 5000,
    readingsToday: 42,
    activeToday: 15,
    bonusOutstanding: 1234,
    purchaseCount: 80,
    purchasesToday: 2,
    purchases7d: 10,
    purchases30d: 25,
    payingUsers: 40,
    ...overrides,
  }

  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)

  // user.count: 1st call (realUserWhere, no AND) = total; subsequent AND-windowed
  // calls in route order are today, 7d, 30d.
  let windowedUserCalls = 0
  vi.mocked(prisma.user.count).mockImplementation(async (args?: any) => {
    const hasAnd = Array.isArray(args?.where?.AND)
    if (!hasAnd) return o.usersTotal
    windowedUserCalls += 1
    return [o.usersToday, o.users7d, o.users30d][windowedUserCalls - 1] ?? 0
  })

  // 활동 집계 = tarot + counselor (reading 은 타로 중복이라 제외). 테스트는
  // tarot 에만 값을 주고 counselor 는 0/[] 로 둬, 합산이 tarot 단독값과 같게 한다.
  // tarotReading.count: where(createdAt) 있으면 today, 없으면 total.
  vi.mocked(prisma.tarotReading.count).mockImplementation(async (args?: any) =>
    args?.where?.createdAt ? o.readingsToday : o.readingsTotal
  )
  vi.mocked(prisma.counselorChatSession.count).mockResolvedValue(0)
  vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue(
    Array.from({ length: o.activeToday }, (_, i) => ({
      userId: `u${i}`,
      _count: { id: 1 },
      _max: { createdAt: new Date() },
    })) as any
  )
  vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([] as any)
  vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([] as any)

  vi.mocked(prisma.bonusCreditPurchase.aggregate).mockResolvedValue({
    _sum: { remaining: o.bonusOutstanding },
  } as any)

  // bonusCreditPurchase.count order: total purchase, today, 7d, 30d
  let bcpCalls = 0
  vi.mocked(prisma.bonusCreditPurchase.count).mockImplementation(async () => {
    bcpCalls += 1
    return [o.purchaseCount, o.purchasesToday, o.purchases7d, o.purchases30d][bcpCalls - 1] ?? 0
  })

  vi.mocked(prisma.bonusCreditPurchase.groupBy).mockResolvedValue(
    Array.from({ length: o.payingUsers }, (_, i) => ({ userId: `p${i}` })) as any
  )

  vi.mocked(prisma.user.findMany).mockResolvedValue([
    { id: 'u1', email: 'a@b.com', name: 'A', createdAt: new Date('2026-05-01T00:00:00Z') },
    { id: 'u2', email: null, name: null, createdAt: new Date('2026-04-15T00:00:00Z') },
  ] as any)
}

describe('GET /api/admin/overview', () => {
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
      const res = await GET(createRequest())
      expect(res.status).toBe(401)
      expect((await res.json()).error.code).toBe('UNAUTHORIZED')
    })

    it('rejects non-admin users', async () => {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(false)
      const res = await GET(createRequest())
      expect(res.status).toBe(403)
      expect((await res.json()).error.code).toBe('FORBIDDEN')
    })

    it('counts unused bought credits with the filter that spending uses', async () => {
      setupHappyPath()
      await GET(createRequest())
      const wheres = vi
        .mocked(prisma.bonusCreditPurchase.aggregate)
        .mock.calls.map((c) => (c[0] as { where?: unknown }).where)
      expect(wheres).toContainEqual({
        stripePaymentId: { not: null },
        remaining: { gt: 0 },
        expired: false,
        OR: [
          { expiresAt: { gt: expect.any(Date) } },
          { stripePaymentId: { not: null }, createdAt: { gt: expect.any(Date) } },
        ],
      })
    })

    it('allows admin users', async () => {
      setupHappyPath()
      const res = await GET(createRequest())
      expect(res.status).toBe(200)
      expect(isAdminUser).toHaveBeenCalledWith('admin-1', expect.anything())
    })
  })

  describe('Aggregated data', () => {
    beforeEach(() => setupHappyPath())

    it('returns real user counts only for accounts that can log in', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(data.users.total).toBe(250)
      expect(data.users.today).toBe(3)
      expect(data.users.last7d).toBe(20)
      expect(data.users.last30d).toBe(60)
      expect(data.users.activeToday).toBe(15)
      expect(data.users.paying).toBe(40)

      // The "real user" filter must exclude shell accounts (OR accounts/passwordHash).
      const firstCall = vi.mocked(prisma.user.count).mock.calls[0][0] as any
      expect(firstCall.where.OR).toEqual([
        { accounts: { some: {} } },
        { passwordHash: { not: null } },
      ])
    })

    it('counts users active today through resumed chats or credit use, once each', async () => {
      // 15명 타로 + u0 이 상담도 이어서 함(중복) + c1 은 오래된 대화만 이어감 + k1 은 소비만
      vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([
        { userId: 'u0', _count: { id: 1 }, _max: { lastMessageAt: new Date() } },
        { userId: 'c1', _count: { id: 1 }, _max: { lastMessageAt: new Date() } },
      ] as any)
      vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
        { userId: 'k1', _sum: { amount: -3 }, _max: { createdAt: new Date() } },
      ] as any)
      const data = (await (await GET(createRequest())).json()).data
      expect(data.users.activeToday).toBe(17)
      const chatArgs = vi.mocked(prisma.counselorChatSession.groupBy).mock.calls[0][0] as any
      expect(chatArgs.where.lastMessageAt.gte).toBeInstanceOf(Date)
    })

    it('returns reading totals and outstanding credit liability', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(data.readings.total).toBe(5000)
      expect(data.readings.today).toBe(42)
      expect(data.credits.outstanding).toBe(1234)
    })

    it('counts only real Stripe purchases (stripePaymentId not null)', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(data.purchases.total).toBe(80)
      expect(data.purchases.today).toBe(2)
      expect(data.purchases.last7d).toBe(10)
      expect(data.purchases.last30d).toBe(25)
      // source 기본값이 'purchase' 라 신뢰 불가 → stripePaymentId 로 실결제 판별
      const purchaseWhere = vi.mocked(prisma.bonusCreditPurchase.count).mock.calls[0][0] as any
      expect(purchaseWhere.where.stripePaymentId).toEqual({ not: null })
      // paying users 도 동일 기준
      const payingWhere = vi.mocked(prisma.bonusCreditPurchase.groupBy).mock.calls[0][0] as any
      expect(payingWhere.where.stripePaymentId).toEqual({ not: null })
    })

    it('reports refunded purchases and paying users net of fully refunded buyers', async () => {
      const now = Date.now()
      vi.mocked(findPackRefunds).mockResolvedValueOnce(
        new Map([
          ['pi_a', { paymentId: 'pi_a' }],
          ['pi_b', { paymentId: 'pi_b' }],
        ]) as any
      )
      vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
        { createdAt: new Date(now - 60 * 1000) }, // 방금 결제 후 환불
        { createdAt: new Date(now - 20 * 24 * 60 * 60 * 1000) }, // 20일 전 결제
      ] as any)
      vi.mocked(prisma.bonusCreditPurchase.groupBy).mockImplementation(async (args: any) => {
        const n = args?.where?.stripePaymentId?.notIn ? 38 : 40
        return Array.from({ length: n }, (_, i) => ({ userId: `p${i}` })) as any
      })
      const data = (await (await GET(createRequest())).json()).data
      expect(data.users.paying).toBe(40)
      expect(data.users.payingNet).toBe(38)
      expect(data.purchases.refunded).toEqual({ total: 2, today: 1, last7d: 1, last30d: 2 })
      const refundedWhere = vi.mocked(prisma.bonusCreditPurchase.findMany).mock.calls[0][0] as any
      expect(refundedWhere.where.stripePaymentId).toEqual({ in: ['pi_a', 'pi_b'] })
    })

    it('returns aggregates only: no customer email or name in the payload', async () => {
      const res = await GET(createRequest())
      const text = await res.text()
      expect(text).not.toContain('a@b.com')
      expect(JSON.parse(text).data).not.toHaveProperty('recentSignups')
      // 가입자 조회는 일별 버킷용 createdAt 만 고른다
      for (const [args] of vi.mocked(prisma.user.findMany).mock.calls) {
        expect((args as any).select).toEqual({ createdAt: true })
      }
    })

    it('handles a zeroed-out instance', async () => {
      setupHappyPath({
        usersTotal: 0,
        usersToday: 0,
        users7d: 0,
        users30d: 0,
        readingsTotal: 0,
        readingsToday: 0,
        activeToday: 0,
        bonusOutstanding: 0,
        purchaseCount: 0,
        purchasesToday: 0,
        purchases7d: 0,
        purchases30d: 0,
        payingUsers: 0,
      })
      vi.mocked(prisma.user.findMany).mockResolvedValue([] as any)
      const res = await GET(createRequest())
      const data = (await res.json()).data
      expect(res.status).toBe(200)
      expect(data.users.total).toBe(0)
      expect(data.signupsDaily).toHaveLength(30)
    })
  })

  describe('Error handling', () => {
    it('returns 500 when a query throws', async () => {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(true)
      vi.mocked(prisma.user.count).mockRejectedValue(new Error('DB down'))
      const res = await GET(createRequest())
      expect(res.status).toBe(500)
      expect((await res.json()).error.code).toBe('INTERNAL_ERROR')
      expect(logger.error).toHaveBeenCalled()
    })
  })
})
