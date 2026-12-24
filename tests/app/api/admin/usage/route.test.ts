/**
 * Tests for Admin Usage Analytics API
 * GET /api/admin/usage?days=N — service/hour/topic aggregates from real activity.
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
    counselorChatSession: { groupBy: vi.fn() },
    tarotReading: { count: vi.fn(), groupBy: vi.fn() },
    $queryRaw: vi.fn(),
  },
}))

vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/usage/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'

function createRequest(query: Record<string, string> = {}): NextRequest {
  const url = new URL('http://localhost:3000/api/admin/usage')
  Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v))
  return new NextRequest(url)
}

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function setupHappyPath() {
  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)

  vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([
    { type: 'love', _count: { id: 30 } },
    { type: 'career', _count: { id: 12 } },
  ] as any)

  vi.mocked(prisma.tarotReading.count).mockResolvedValue(100)
  vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([
    { spreadId: 'single-card', _count: { id: 4 }, _max: { spreadTitle: 'Single Card' } },
    { spreadId: 'three-card', _count: { id: 9 }, _max: { spreadTitle: 'Past · Present · Future' } },
  ] as any)

  // $queryRaw is called 3 times in route order: hourly, daily, credits by apiRoute.
  vi.mocked(prisma.$queryRaw)
    .mockResolvedValueOnce([
      { hour: 9, source: 'counselor', count: 5n },
      { hour: 9, source: 'tarot', count: 2n },
      { hour: 21, source: 'counselor', count: 3n },
    ] as any)
    .mockResolvedValueOnce([
      { day: '2026-05-02', source: 'counselor', count: 1n },
      { day: '2026-05-01', source: 'counselor', count: 5n },
      { day: '2026-05-01', source: 'tarot', count: 2n },
    ] as any)
    .mockResolvedValueOnce([
      // 차감은 'counselor/realtime', 환급은 '/api/counselor/realtime' 로 기록된다.
      { route: 'counselor/realtime', type: 'CONSUME', amount: -1812n },
      { route: '/api/counselor/realtime', type: 'REFUND', amount: 7n },
      { route: 'compatibility/counselor', type: 'CONSUME', amount: -345n },
      { route: '/api/compatibility/counselor', type: 'REFUND', amount: 3n },
      { route: 'tarot/interpret-stream', type: 'CONSUME', amount: -135n },
      { route: 'tarot/followup', type: 'CONSUME', amount: -41n },
      { route: '/api/tarot/interpret-stream', type: 'REFUND', amount: 3n },
      { route: null, type: 'CONSUME', amount: -2n },
      // 신년 리포트 — 차감은 'year-report', 환급은 '/api/year-report' → 사주.
      { route: 'year-report', type: 'CONSUME', amount: -50n },
      { route: '/api/year-report', type: 'REFUND', amount: 25n },
    ] as any)
}

describe('GET /api/admin/usage', () => {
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
    })
  })

  describe('days parameter validation', () => {
    it('defaults to 30 days', async () => {
      setupHappyPath()
      const data = (await (await GET(createRequest())).json()).data
      expect(data.rangeDays).toBe(30)
    })

    it('accepts a valid days value', async () => {
      setupHappyPath()
      const data = (await (await GET(createRequest({ days: '7' }))).json()).data
      expect(data.rangeDays).toBe(7)
    })

    // zod 검증 도입 후: 잘못된 days 는 silent clamp(→30) 대신 422 거부.
    // 오타가 기본값으로 흡수되면 운영자가 잘못된 기간을 보고 있는 걸 모른다.
    // setupHappyPath() 의 $queryRaw Once 큐는 422 가 DB 도달 전에 끊겨
    // 소비되지 않고 다음 테스트로 새므로, 세션/어드민 mock 만 직접 세팅.
    it.each(['400', '0', '-5', 'abc'])('rejects invalid days=%s with 422', async (days) => {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(true)
      const res = await GET(createRequest({ days }))
      expect(res.status).toBe(422)
      expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
    })
  })

  describe('Aggregation', () => {
    beforeEach(() => setupHappyPath())

    it('builds a services list sorted by count desc (tarot + counselor types)', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(data.services).toEqual([
        { service: '타로', count: 100 },
        { service: '상담:love', count: 30 },
        { service: '상담:career', count: 12 },
      ])
    })

    it('normalizes hourly buckets to 24 hours, splitting counselor/tarot', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(data.hourly).toHaveLength(24)
      expect(data.hourly[9]).toEqual({ hour: 9, counselor: 5, tarot: 2, total: 7 })
      expect(data.hourly[21]).toEqual({ hour: 21, counselor: 3, tarot: 0, total: 3 })
      expect(data.hourly[0]).toEqual({ hour: 0, counselor: 0, tarot: 0, total: 0 })
    })

    it('merges daily rows by KST date and zero-fills every day in the window', async () => {
      // 2026-05-02 12:00 KST 로 고정 — 30일 윈도 = 04-03 ~ 05-02 (KST 달력일 30개).
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-05-02T03:00:00Z'))
      try {
        const data = (await (await GET(createRequest())).json()).data
        expect(data.daily).toHaveLength(30)
        expect(data.daily[0]).toEqual({ day: '2026-04-03', counselor: 0, tarot: 0, total: 0 })
        expect(data.daily[28]).toEqual({ day: '2026-05-01', counselor: 5, tarot: 2, total: 7 })
        expect(data.daily[29]).toEqual({ day: '2026-05-02', counselor: 1, tarot: 0, total: 1 })
        expect(data.since).toBe('2026-04-02T15:00:00.000Z')
        expect(data.timeZone).toBe('Asia/Seoul')
      } finally {
        vi.useRealTimers()
      }
    })

    it('converts the UTC timestamp to KST twice-explicitly in every bucketing query', async () => {
      // createdAt 은 timestamp WITHOUT time zone(UTC 값). 'Asia/Seoul' 한 번만 쓰면
      // −9h 로 밀린다 → 반드시 AT TIME ZONE 'UTC' 를 먼저.
      await GET(createRequest())
      const sqlTexts = vi
        .mocked(prisma.$queryRaw)
        .mock.calls.map((c) => (c[0] as unknown as string[]).join('?'))
      const bucketing = sqlTexts.filter((t) => t.includes("'Asia/Seoul'"))
      expect(bucketing.length).toBeGreaterThanOrEqual(2)
      for (const t of bucketing) {
        const single = t.match(/"createdAt" AT TIME ZONE 'Asia\/Seoul'/g) ?? []
        expect(single).toHaveLength(0)
        expect(t).toContain(`("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul'`)
      }
    })

    it('returns tarot spread counts sorted desc instead of raw customer questions', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(data.tarotSpreads).toEqual([
        { spreadId: 'three-card', title: 'Past · Present · Future', count: 9 },
        { spreadId: 'single-card', title: 'Single Card', count: 4 },
      ])
      // 고객 자유 텍스트(질문 원문)와 기록되지 않는 keyTopics 는 응답에 없다.
      expect(data).not.toHaveProperty('topTarotQuestions')
      expect(data).not.toHaveProperty('topTopics')
      const sqlTexts = vi
        .mocked(prisma.$queryRaw)
        .mock.calls.map((c) => (c[0] as unknown as string[]).join('?'))
      for (const t of sqlTexts) {
        expect(t).not.toMatch(/"question"/)
        expect(t).not.toMatch(/keyTopics/)
      }
    })

    it('reports consumed credits per service from the ledger, net of service-failure refunds', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(data.creditsByService).toEqual({
        saju: { consumed: 1862, refunded: 32, net: 1830 },
        compat: { consumed: 345, refunded: 3, net: 342 },
        tarot: { consumed: 176, refunded: 3, net: 173 },
        other: { consumed: 2, refunded: 0, net: 2 },
      })
      const creditSql = vi
        .mocked(prisma.$queryRaw)
        .mock.calls.map((c) => (c[0] as unknown as string[]).join('?'))
        .find((t) => t.includes('"CreditTransaction"'))
      expect(creditSql).toContain("'CONSUME', 'REFUND'")
    })

    it('includes a generatedAt timestamp', async () => {
      const data = (await (await GET(createRequest())).json()).data
      expect(typeof data.generatedAt).toBe('string')
    })
  })

  describe('Error handling', () => {
    it('returns 500 when a query throws, without the text of the database', async () => {
      vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
      vi.mocked(isAdminUser).mockResolvedValue(true)
      vi.mocked(prisma.counselorChatSession.groupBy).mockRejectedValue(
        Object.assign(new Error("Can't reach database server at db.example.test:5432"), {
          code: 'P1001',
        })
      )
      const res = await GET(createRequest())
      expect(res.status).toBe(500)
      const body = await res.json()
      expect(body.error.code).toBe('INTERNAL_ERROR')
      expect(JSON.stringify(body)).not.toMatch(/P1001|example\.test|reach database/)
    })
  })
})
