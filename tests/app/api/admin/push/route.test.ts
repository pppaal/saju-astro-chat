/**
 * Tests for Admin push diagnostics — GET /api/admin/push
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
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
    pushSubscription: { count: vi.fn(), aggregate: vi.fn(), findMany: vi.fn() },
  },
}))
vi.mock('@/lib/push/webPush', () => ({ getWebPush: vi.fn(() => null) }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: vi.fn() }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/push/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'

const adminSession = { user: { id: 'admin-1', email: 'owner@example.test' }, expires: '2099-12-31' }

function req(): NextRequest {
  return new NextRequest(new URL('http://localhost:3000/api/admin/push'))
}

describe('GET /api/admin/push', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
  })

  it('rejects non-admin users', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await GET(req())).status).toBe(403)
  })

  it('reports the last real send, sends in 24h and failing subscriptions', async () => {
    vi.mocked(prisma.pushSubscription.count).mockImplementation(async (args?: any) => {
      if (!args) return 29 as any
      if (args.where?.failCount?.gt === 0) return 3 as any
      if (args.where?.failCount) return 29 as any
      if (args.where?.lastSentAt) return 26 as any
      return 0 as any
    })
    vi.mocked(prisma.pushSubscription.aggregate).mockResolvedValue({
      _max: { lastSentAt: new Date('2026-12-08T22:01:30Z') },
    } as any)
    vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([] as any)

    const data = (await (await GET(req())).json()).data
    expect(data.subscriptions).toEqual({ total: 29, active: 29, failing: 3 })
    expect(data.delivery).toEqual({ lastSentAt: '2026-12-08T22:01:30.000Z', sentLast24h: 26 })

    // 관리자 본인 구독(테스트 발송)은 실제 발송 집계에서 뺀다
    const aggWhere = (vi.mocked(prisma.pushSubscription.aggregate).mock.calls[0][0] as any).where
    expect(aggWhere).toEqual({ userId: { not: 'admin-1' } })
    const sentCall = vi
      .mocked(prisma.pushSubscription.count)
      .mock.calls.find((c) => (c[0] as any)?.where?.lastSentAt)![0] as any
    expect(sentCall.where.userId).toEqual({ not: 'admin-1' })
    expect(sentCall.where.lastSentAt.gte).toBeInstanceOf(Date)
  })

  it('returns a null last send when nothing has been delivered yet', async () => {
    vi.mocked(prisma.pushSubscription.count).mockResolvedValue(0)
    vi.mocked(prisma.pushSubscription.aggregate).mockResolvedValue({
      _max: { lastSentAt: null },
    } as any)
    vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([] as any)
    const data = (await (await GET(req())).json()).data
    expect(data.delivery).toEqual({ lastSentAt: null, sentLast24h: 0 })
  })
})
