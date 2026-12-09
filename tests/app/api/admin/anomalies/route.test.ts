/**
 * Tests for Admin Anomaly Detection API
 * GET /api/admin/anomalies?days=N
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
    creditTransaction: { groupBy: vi.fn(), findMany: vi.fn() },
    bonusCreditPurchase: { findMany: vi.fn() },
    user: { findMany: vi.fn() },
  },
}))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/anomalies/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function req(days?: string): NextRequest {
  const url = new URL('http://localhost:3000/api/admin/anomalies')
  if (days !== undefined) url.searchParams.set('days', days)
  return new NextRequest(url)
}

function setupAdmin() {
  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)
  // CONSUME 는 음수. u1 가장 많이 소비(-50, 오류 환급 +2), u2 -10, u3 0(필터됨)
  vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
    { userId: 'u1', type: 'CONSUME', _sum: { amount: -50 } },
    { userId: 'u1', type: 'REFUND', _sum: { amount: 2 } },
    { userId: 'u2', type: 'CONSUME', _sum: { amount: -10 } },
    { userId: 'u3', type: 'CONSUME', _sum: { amount: 0 } },
  ] as any)
  // 무료 지급 lot: u2 운영자 200, u1 추천 30, u4 가입 보너스만 5
  vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
    { id: 'lot-a', userId: 'u2', amount: 200, source: 'promotion' },
    { id: 'lot-b', userId: 'u1', amount: 30, source: 'referral' },
    { id: 'lot-c', userId: 'u4', amount: 5, source: 'signup' },
  ] as any)
  vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([] as any)
  vi.mocked(prisma.user.findMany).mockResolvedValue([
    { id: 'u1', email: 'a@b.com', name: 'A' },
    { id: 'u2', email: 'c@d.com', name: 'C' },
  ] as any)
}

describe('GET /api/admin/anomalies', () => {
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
    setupAdmin()
    const res = await GET(req(days))
    expect(res.status).toBe(422)
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
  })

  it('ranks top consumers by absolute consumption and attaches emails', async () => {
    setupAdmin()
    const data = (await (await GET(req('30'))).json()).data
    expect(data.topConsumers).toHaveLength(2) // u3 (0) filtered out
    expect(data.topConsumers[0]).toMatchObject({
      userId: 'u1',
      consumed: 50,
      serviceRefunded: 2,
      email: 'a@b.com',
    })
    expect(data.topConsumers[1]).toMatchObject({ userId: 'u2', consumed: 10 })
  })

  it('ranks top free-grant receivers and filters via stripePaymentId null', async () => {
    setupAdmin()
    const data = (await (await GET(req())).json()).data
    expect(data.topGranted[0]).toMatchObject({ userId: 'u2', granted: 200 })
    const where = vi.mocked(prisma.bonusCreditPurchase.findMany).mock.calls[0][0] as any
    expect(where.where.stripePaymentId).toBeNull()
    expect(where.where.createdAt.gte).toBeInstanceOf(Date)
  })

  it('splits free credits by source, drops signup-only users and subtracts revoked lots', async () => {
    setupAdmin()
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
      { id: 'g1', userId: 'u41', amount: 300, source: 'gift' },
      { id: 'g2', userId: 'u41', amount: 250, source: 'promotion' },
      { id: 's41', userId: 'u41', amount: 5, source: 'signup' },
      { id: 'r1', userId: 'u01', amount: 10, source: 'referral' },
      { id: 'r2', userId: 'u01', amount: 10, source: 'referral' },
      { id: 's2', userId: 'u02', amount: 5, source: 'signup' },
      { id: 's3', userId: 'u03', amount: 5, source: 'signup' },
    ] as any)
    // u01 의 추천 lot 하나는 피추천인 환불로 회수됨
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { amount: -10, metadata: { purchaseId: 'r2', reclaimed: 10 } },
      { amount: -30, metadata: { purchaseId: 'paid-lot', reclaimed: 30 } },
    ] as any)
    const data = (await (await GET(req('30'))).json()).data
    expect(data.topGranted.map((r: any) => r.userId)).toEqual(['u41', 'u01'])
    expect(data.topGranted[0]).toMatchObject({
      granted: 550,
      grantBreakdown: { admin: 550, referral: 0, signup: 5, other: 0, revoked: 0 },
    })
    expect(data.topGranted[1]).toMatchObject({
      granted: 10,
      grantBreakdown: { referral: 10, revoked: 10 },
    })
    expect(data.topGrantedTotal).toBe(2)
    expect(data.signupOnlyCount).toBe(2)
    const revokeWhere = vi.mocked(prisma.creditTransaction.findMany).mock.calls[0][0] as any
    expect(revokeWhere.where.type).toBe('REVOKE')
  })

  it('returns the same alert thresholds the cron uses', async () => {
    setupAdmin()
    process.env.ANOMALY_CONSUME_THRESHOLD = '1200'
    try {
      const data = (await (await GET(req('1'))).json()).data
      expect(data.rangeDays).toBe(1)
      expect(data.thresholds).toEqual({ windowHours: 24, consume: 1200, freeGrant: 500 })
    } finally {
      delete process.env.ANOMALY_CONSUME_THRESHOLD
    }
  })

  it('returns 500 on db error', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.creditTransaction.groupBy).mockRejectedValue(new Error('boom'))
    expect((await GET(req())).status).toBe(500)
  })
})
