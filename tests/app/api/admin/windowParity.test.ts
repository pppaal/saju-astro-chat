/**
 * 같은 '최근 7일'이면 개요(/api/admin/overview)와 가입 퍼널(/api/admin/funnel)의
 * 가입 수가 같아야 한다 — 둘 다 오늘(KST) 포함 KST 달력일 N개(kstWindowStart).
 *
 * 퍼널이 롤링 N×24h 를 쓰던 때는 KST 00:30 에 개요 7일 가입 13명, 퍼널 16명처럼
 * 어긋났다(롤링 창이 KST 자정보다 ~23.5시간 더 거슬러 올라감). 두 라우트를 같은
 * 인메모리 유저 목록 위에서 돌려 숫자를 비교한다. 데이터는 전부 합성.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: 0,
    limit: 30,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn(async () => true) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/admin/packRefunds', () => ({
  findPackRefunds: vi.fn(async () => new Map()),
  PACK_REFUND_REASON_LABEL: {},
}))
vi.mock('@/lib/admin/activeToday', () => ({ loadActiveToday: vi.fn(async () => new Map()) }))

// 인메모리 유저 — where 의 createdAt.gte(AND 안쪽 포함)만 평가한다. realUserWhere
// 같은 다른 조건은 "전원 실회원"으로 보고 통과시킨다.
const users: { id: string; createdAt: Date }[] = []

function matchesCreatedAt(where: unknown, createdAt: Date): boolean {
  if (!where || typeof where !== 'object') return true
  const w = where as Record<string, unknown>
  if (Array.isArray(w.AND) && !w.AND.every((c) => matchesCreatedAt(c, createdAt))) return false
  const ca = w.createdAt as { gte?: Date } | undefined
  if (ca?.gte && createdAt < ca.gte) return false
  return true
}

vi.mock('@/lib/db/prisma', () => {
  const filter = (args: { where?: unknown } | undefined) =>
    users.filter((u) => matchesCreatedAt(args?.where, u.createdAt))
  return {
    prisma: {
      user: {
        count: vi.fn(async (args?: { where?: unknown }) => filter(args).length),
        findMany: vi.fn(async (args?: { where?: unknown }) =>
          filter(args).map((u) => ({ id: u.id, createdAt: u.createdAt }))
        ),
      },
      tarotReading: { count: vi.fn(async () => 0), groupBy: vi.fn(async () => []) },
      counselorChatSession: { count: vi.fn(async () => 0), groupBy: vi.fn(async () => []) },
      bonusCreditPurchase: {
        aggregate: vi.fn(async () => ({ _sum: { remaining: 0 } })),
        count: vi.fn(async () => 0),
        groupBy: vi.fn(async () => []),
        findMany: vi.fn(async () => []),
      },
    },
  }
})

import { GET as overviewGET } from '@/app/api/admin/overview/route'
import { GET as funnelGET } from '@/app/api/admin/funnel/route'
import { getServerSession } from '@/lib/auth/session'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.test' }, expires: '2099-12-31' }
const HOUR = 60 * 60 * 1000

describe('admin 7-day windows: overview vs signup funnel', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    process.env.ADMIN_EMAILS = 'admin@example.test'
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    users.length = 0
  })
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.ADMIN_EMAILS
  })

  it('gives the same 7-day signup count at 00:30 KST', async () => {
    // 2026-12-09T15:30Z = 2026-12-10 00:30 KST. KST 7일 창 시작 = 12-04 00:00 KST
    // = 2026-12-03T15:00Z. 롤링 7×24h 라면 2026-12-02T15:30Z 부터였다.
    const now = new Date('2026-12-09T15:30:00Z')
    vi.setSystemTime(now)
    const windowStart = new Date('2026-12-03T15:00:00Z')
    const at = (ms: number, i: number) =>
      users.push({ id: `user${String(i).padStart(2, '0')}`, createdAt: new Date(ms) })
    let i = 0
    // 창 안: 13명 (KST 자정 직후 1명 포함)
    for (let k = 0; k < 12; k++) at(windowStart.getTime() + (k * 11 + 1) * HOUR, ++i)
    at(now.getTime() - 20 * 60 * 1000, ++i)
    // 롤링 창에만 걸리는 23.5시간 구간: 3명 → 예전 퍼널은 16명으로 셌다
    for (const h of [1, 10, 23]) at(windowStart.getTime() - h * HOUR, ++i)
    // 훨씬 이전 가입
    at(windowStart.getTime() - 5 * 24 * HOUR, ++i)

    const overview = (
      await (await overviewGET(new NextRequest('http://localhost/api/admin/overview'))).json()
    ).data
    const funnel = (
      await (await funnelGET(new NextRequest('http://localhost/api/admin/funnel?days=7'))).json()
    ).data

    expect(overview.users.last7d).toBe(13)
    expect(funnel.steps[0].count).toBe(overview.users.last7d)
  })
})
