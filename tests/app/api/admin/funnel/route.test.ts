/**
 * Tests for Admin Conversion-funnel API
 * GET /api/admin/funnel?days=N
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
    user: { findMany: vi.fn() },
    tarotReading: { groupBy: vi.fn() },
    counselorChatSession: { groupBy: vi.fn() },
    bonusCreditPurchase: { findMany: vi.fn() },
  },
}))
vi.mock('@/lib/admin/packRefunds', () => ({
  findPackRefunds: vi.fn(async () => new Map()),
  PACK_REFUND_REASON_LABEL: {
    stripe_refund: 'Stripe 대시보드 환불',
    admin_refund: '관리자 환불',
    self_refund: '고객 셀프 환불',
  },
}))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/funnel/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'
import { findPackRefunds } from '@/lib/admin/packRefunds'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function req(days?: string): NextRequest {
  const url = new URL('http://localhost:3000/api/admin/funnel')
  if (days !== undefined) url.searchParams.set('days', days)
  return new NextRequest(url)
}

describe('GET /api/admin/funnel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.ADMIN_EMAILS = 'admin@example.com'
  })
  afterEach(() => {
    delete process.env.ADMIN_EMAILS
  })

  it('rejects unauthenticated requests', async () => {
    vi.mocked(getServerSession).mockResolvedValue(null)
    expect((await GET(req())).status).toBe(401)
  })

  it('rejects non-admin users', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await GET(req())).status).toBe(403)
  })

  // zod 검증 도입 후: 잘못된 days 는 silent clamp(→30) 대신 422 거부.
  it.each(['999', '0', 'abc'])('rejects invalid days=%s with 422', async (days) => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    const res = await GET(req(days))
    expect(res.status).toBe(422)
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
  })

  it('computes funnel counts and conversion rates with de-duped activation', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    // 코호트 4명
    const c = new Date('2026-01-01T00:00:00Z')
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: 'u1', createdAt: c },
      { id: 'u2', createdAt: c },
      { id: 'u3', createdAt: c },
      { id: 'u4', createdAt: c },
    ] as any)
    // u1,u2 타로 / u2,u3 상담(u2 중복) → activated distinct = {u1,u2,u3}=3
    // (Reading 모델 제거됨 — 활성 판정은 tarotReading + counselorChatSession)
    vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([
      { userId: 'u1', _max: { createdAt: null } },
      { userId: 'u2', _max: { createdAt: null } },
    ] as any)
    vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([
      { userId: 'u2', _max: { createdAt: null } },
      { userId: 'u3', _max: { createdAt: null } },
    ] as any)
    // u1 결제 → paid = 1
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([{ userId: 'u1' }] as any)

    const data = (await (await GET(req('30'))).json()).data
    expect(data.steps).toHaveLength(3)
    expect(data.steps[0]).toMatchObject({ key: 'signup', count: 4, fromStart: 100 })
    expect(data.steps[1]).toMatchObject({ key: 'activated', count: 3, fromStart: 75 })
    expect(data.steps[2]).toMatchObject({ key: 'paid', count: 1 })
    // 첫결제 fromStart = 1/4 = 25%, fromPrev = 1/3 ≈ 33.3%
    expect(data.steps[2].fromStart).toBe(25)
    expect(data.steps[2].fromPrev).toBeCloseTo(33.3, 1)
  })

  it('does not count a buyer whose payment was refunded as a first purchase', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    const c = new Date('2026-01-01T00:00:00Z')
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: 'u1', createdAt: c },
      { id: 'u2', createdAt: c },
    ] as any)
    vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([] as any)
    vi.mocked(findPackRefunds).mockResolvedValueOnce(
      new Map([['pi_refunded', { paymentId: 'pi_refunded' }]]) as any
    )
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([{ userId: 'u1' }] as any)
    const data = (await (await GET(req('30'))).json()).data
    const where = vi.mocked(prisma.bonusCreditPurchase.findMany).mock.calls[0][0] as any
    expect(where.where.stripePaymentId).toEqual({ not: null, notIn: ['pi_refunded'] })
    expect(data.steps[2]).toMatchObject({ key: 'paid', label: '첫 결제 (환불 제외)' })
  })

  it('computes retention (cohort users active >24h after signup)', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    const t0 = new Date('2026-01-01T00:00:00Z')
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: 'u1', createdAt: t0 },
      { id: 'u2', createdAt: t0 },
    ] as any)
    // u1: 가입 당일 + 2일 뒤 활동(재방문) / u2: 가입 1시간 뒤만(재방문 아님)
    vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([
      { userId: 'u1', _max: { createdAt: new Date(t0.getTime() + 2 * 24 * 3600 * 1000) } },
      { userId: 'u2', _max: { createdAt: new Date(t0.getTime() + 3600 * 1000) } },
    ] as any)
    vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)

    const data = (await (await GET(req('30'))).json()).data
    // returned = {u1} = 1, rate = 1/2 = 50%
    expect(data.retention).toMatchObject({ returned: 1, rate: 50, eligible: 2, pending: 0 })
  })

  it('leaves signups younger than 24h out of the retention denominator', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'))
    try {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(true)
      const old = new Date('2026-12-05T00:00:00Z')
      const fresh = new Date('2026-12-09T03:00:00Z') // 9시간 전 가입 → 아직 판정 불가
      vi.mocked(prisma.user.findMany).mockResolvedValue([
        { id: 'u1', createdAt: old },
        { id: 'u2', createdAt: old },
        { id: 'u3', createdAt: fresh },
        { id: 'u4', createdAt: fresh },
      ] as any)
      vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([
        { userId: 'u1', _max: { createdAt: new Date('2026-12-07T00:00:00Z') } },
        { userId: 'u3', _max: { createdAt: new Date('2026-12-09T04:00:00Z') } },
      ] as any)
      vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([] as any)
      vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)

      const data = (await (await GET(req('7'))).json()).data
      // 예전 방식이면 1/4 = 25%. 판정 가능한 2명 중 1명 → 50%.
      expect(data.retention).toEqual({ returned: 1, eligible: 2, pending: 2, rate: 50 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('counts a user who resumed an old counselor chat as returned (lastMessageAt)', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    const t0 = new Date('2026-01-01T00:00:00Z')
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: 'u1', createdAt: t0 }] as any)
    vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([] as any)
    // 상담은 가입 1시간 뒤 시작, 마지막 메시지는 3일 뒤
    vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([
      {
        userId: 'u1',
        _max: {
          createdAt: new Date(t0.getTime() + 3600 * 1000),
          lastMessageAt: new Date(t0.getTime() + 3 * 24 * 3600 * 1000),
        },
      },
    ] as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)

    const data = (await (await GET(req('30'))).json()).data
    expect(data.retention).toMatchObject({ returned: 1, rate: 100 })
    const args = vi.mocked(prisma.counselorChatSession.groupBy).mock.calls[0][0] as any
    expect(args._max).toEqual({ createdAt: true, lastMessageAt: true })
  })

  it('returns zeros when no one signed up (and skips activity queries)', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.user.findMany).mockResolvedValue([] as any)
    const data = (await (await GET(req())).json()).data
    expect(data.steps.map((s: { count: number }) => s.count)).toEqual([0, 0, 0])
    expect(prisma.tarotReading.groupBy).not.toHaveBeenCalled()
  })

  it('returns 500 on db error', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.user.findMany).mockRejectedValue(new Error('boom'))
    expect((await GET(req())).status).toBe(500)
  })
})
