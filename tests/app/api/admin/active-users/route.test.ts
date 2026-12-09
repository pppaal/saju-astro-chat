/**
 * Tests for Admin Active Users (today) API
 * GET /api/admin/active-users — who is active today (made a reading since midnight).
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
    tarotReading: { groupBy: vi.fn() },
    counselorChatSession: { groupBy: vi.fn() },
    creditTransaction: { groupBy: vi.fn() },
    user: { findMany: vi.fn() },
  },
}))

vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/active-users/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'

function createRequest(): NextRequest {
  return new NextRequest(new URL('http://localhost:3000/api/admin/active-users'))
}

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function setupHappyPath() {
  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)
  vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([
    { userId: 'u1', _count: { id: 2 }, _max: { createdAt: new Date('2026-06-02T09:00:00Z') } },
    { userId: 'u2', _count: { id: 5 }, _max: { createdAt: new Date('2026-06-02T11:00:00Z') } },
  ] as any)
  vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([] as any)
  vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([] as any)
  vi.mocked(prisma.user.findMany).mockResolvedValue([
    { id: 'u1', email: 'a@b.com', name: 'A' },
    { id: 'u2', email: 'c@d.com', name: null },
  ] as any)
}

describe('GET /api/admin/active-users', () => {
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
    })

    it('rejects non-admin users', async () => {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(false)
      const res = await GET(createRequest())
      expect(res.status).toBe(403)
      expect((await res.json()).error.code).toBe('FORBIDDEN')
    })

    it('allows admin users', async () => {
      setupHappyPath()
      const res = await GET(createRequest())
      expect(res.status).toBe(200)
      expect(isAdminUser).toHaveBeenCalledWith('admin-1', expect.anything())
    })
  })

  describe('Active users list', () => {
    beforeEach(() => setupHappyPath())

    it('returns users active today with reading counts, sorted by readings desc', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(data.count).toBe(2)
      // u2 has 5 readings → first
      expect(data.users[0]).toMatchObject({ id: 'u2', email: 'c@d.com', name: null, readings: 5 })
      expect(data.users[1]).toMatchObject({ id: 'u1', email: 'a@b.com', name: 'A', readings: 2 })
      expect(typeof data.users[0].lastActiveAt).toBe('string')
    })

    it('only counts activity since the start of today (Korea time)', async () => {
      await GET(createRequest())
      const where = vi.mocked(prisma.tarotReading.groupBy).mock.calls[0][0] as any
      const since = new Date(where.where.createdAt.gte)
      // KST 자정 = UTC 15:00 (전날). 서버 TZ(UTC)와 무관하게 한국시간 경계.
      expect((since.getTime() + 9 * 3600_000) % 86_400_000).toBe(0)
      expect(Date.now() - since.getTime()).toBeLessThan(86_400_000)
      expect(Date.now()).toBeGreaterThanOrEqual(since.getTime())
    })

    it('returns an empty list when nobody is active and does not query users', async () => {
      vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([] as any)
      vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([] as any)
      const data = (await (await GET(createRequest())).json()).data
      expect(data.count).toBe(0)
      expect(data.users).toEqual([])
      expect(prisma.user.findMany).not.toHaveBeenCalled()
    })

    it('tolerates a missing user record (orphaned activity)', async () => {
      vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([
        { userId: 'ghost', _count: { id: 1 }, _max: { createdAt: new Date() } },
      ] as any)
      vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([] as any)
      vi.mocked(prisma.user.findMany).mockResolvedValue([] as any)
      const data = (await (await GET(createRequest())).json()).data
      expect(data.users[0]).toMatchObject({ id: 'ghost', email: null, name: null, readings: 1 })
    })

    it('merges activity across tarot and counselor per user', async () => {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(true)
      // u1: 타로 3 + 상담 2 = 5, 마지막 활동은 타로(더 늦음)
      vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([
        { userId: 'u1', _count: { id: 3 }, _max: { createdAt: new Date('2026-06-02T12:00:00Z') } },
      ] as any)
      vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([
        {
          userId: 'u1',
          _count: { id: 2 },
          _max: { lastMessageAt: new Date('2026-06-02T09:00:00Z') },
        },
        {
          userId: 'u9',
          _count: { id: 1 },
          _max: { lastMessageAt: new Date('2026-06-02T10:00:00Z') },
        },
      ] as any)
      vi.mocked(prisma.user.findMany).mockResolvedValue([
        { id: 'u1', email: 'a@b.com', name: 'A' },
        { id: 'u9', email: 'i@j.com', name: 'I' },
      ] as any)

      const data = (await (await GET(createRequest())).json()).data
      expect(data.count).toBe(2)
      // u1 합산 5건으로 1위
      expect(data.users[0]).toMatchObject({ id: 'u1', readings: 5 })
      expect(data.users[0].lastActiveAt).toBe(new Date('2026-06-02T12:00:00Z').toISOString())
      expect(data.users[1]).toMatchObject({ id: 'u9', readings: 1 })
    })

    it('counts resumed chats by their last message, not by when the session started', async () => {
      await GET(createRequest())
      const args = vi.mocked(prisma.counselorChatSession.groupBy).mock.calls[0][0] as any
      expect(args.where.lastMessageAt.gte).toBeInstanceOf(Date)
      expect(args.where.createdAt).toBeUndefined()
      expect(args._max).toEqual({ lastMessageAt: true })
    })

    it('ranks by credits used today and takes the last activity from any source', async () => {
      // u2: 리딩 5회지만 23크레딧 / u1: 리딩 2회지만 176크레딧 → u1 이 위
      vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
        {
          userId: 'u1',
          _sum: { amount: -176 },
          _max: { createdAt: new Date('2026-06-02T13:00:00Z') },
        },
        {
          userId: 'u2',
          _sum: { amount: -23 },
          _max: { createdAt: new Date('2026-06-02T10:00:00Z') },
        },
      ] as any)
      const data = (await (await GET(createRequest())).json()).data
      expect(data.users.map((u: { id: string }) => u.id)).toEqual(['u1', 'u2'])
      expect(data.users[0]).toMatchObject({ creditsUsed: 176, readings: 2 })
      // 타로 09:00 보다 소비 13:00 이 늦다 → 마지막 활동 13:00
      expect(data.users[0].lastActiveAt).toBe('2026-06-02T13:00:00.000Z')
      const where = (vi.mocked(prisma.creditTransaction.groupBy).mock.calls[0][0] as any).where
      expect(where.type).toBe('CONSUME')
    })

    it('includes a user whose only activity today was spending credits', async () => {
      vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
        {
          userId: 'u7',
          _sum: { amount: -4 },
          _max: { createdAt: new Date('2026-06-02T08:00:00Z') },
        },
      ] as any)
      const data = (await (await GET(createRequest())).json()).data
      expect(data.count).toBe(3)
      expect(data.users.find((u: { id: string }) => u.id === 'u7')).toMatchObject({
        readings: 0,
        creditsUsed: 4,
      })
    })
  })

  describe('Error handling', () => {
    it('returns 500 when the query throws', async () => {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(true)
      vi.mocked(prisma.tarotReading.groupBy).mockRejectedValue(new Error('DB down'))
      const res = await GET(createRequest())
      expect(res.status).toBe(500)
      expect((await res.json()).error.code).toBe('INTERNAL_ERROR')
    })
  })
})
