/**
 * 이상징후 화면(/api/admin/anomalies)과 자동 경보 크론(/api/cron/anomaly-check)이
 * "무료 크레딧 과다 수령"을 같은 정의로 보는지 — 같은 lot·회수 행을 두 라우트에
 * 넣고, 화면 24시간 보기에서 기준 초과로 표시되는 유저 = 크론이 경보하는 유저인지
 * 확인한다. 데이터는 전부 합성.
 *
 * 예전엔 크론이 가입 보너스를 포함하고 회수분을 빼지 않아, 화면엔 기준 미만인 유저로
 * 경보가 울리거나 그 반대가 생길 수 있었다.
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
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn(async () => true) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(true),
}))
vi.mock('@/lib/admin/adminAlert', () => ({
  raiseAdminAlert: vi.fn(async () => 'sent'),
  deliverHeldAdminAlerts: vi.fn(async () => ({})),
}))

// 인메모리 lot·회수 — 두 라우트가 같은 행을 본다.
const lots: { id: string; userId: string; amount: number; source: string; createdAt: Date }[] = []
const revokes: { amount: number; metadata: unknown; createdAt: Date }[] = []
const since = (args: any): Date => args?.where?.createdAt?.gte ?? new Date(0)

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    bonusCreditPurchase: {
      findMany: vi.fn(async (args: any) =>
        lots.filter((l) => args?.where?.stripePaymentId === null && l.createdAt >= since(args))
      ),
    },
    creditTransaction: {
      groupBy: vi.fn(async () => []),
      findMany: vi.fn(async (args: any) =>
        args?.where?.type === 'REVOKE' ? revokes.filter((r) => r.createdAt >= since(args)) : []
      ),
    },
    user: { findMany: vi.fn(async () => []) },
  },
}))

import { GET as anomaliesGET } from '@/app/api/admin/anomalies/route'
import { GET as cronGET } from '@/app/api/cron/anomaly-check/route'
import { getServerSession } from '@/lib/auth/session'
import { cacheSet } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'

const HOUR = 60 * 60 * 1000

describe('free-grant anomalies: admin page vs cron', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T06:00:00Z'))
    process.env.ADMIN_EMAILS = 'admin@example.test'
    process.env.CRON_SECRET = 'test-cron-secret'
    process.env.ANOMALY_FREE_THRESHOLD = '300'
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@example.test' },
      expires: '2099-12-31',
    } as any)
    lots.length = 0
    revokes.length = 0
    vi.mocked(logger.warn).mockClear()
    vi.mocked(cacheSet).mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.ADMIN_EMAILS
    delete process.env.CRON_SECRET
    delete process.env.ANOMALY_FREE_THRESHOLD
  })

  it('flags the same users on the 24h view as the cron alerts', async () => {
    const ago = (h: number) => new Date(Date.now() - h * HOUR)
    // user41: 프로모션 300 + 250 → 550, 둘 다 경보
    lots.push({
      id: 'l41a',
      userId: 'user41',
      amount: 300,
      source: 'promotion',
      createdAt: ago(17),
    })
    lots.push({ id: 'l41b', userId: 'user41', amount: 250, source: 'promotion', createdAt: ago(1) })
    // user42: 296 + 가입 보너스 5 = 301 — 가입 보너스는 세지 않으므로 둘 다 경보 안 함
    lots.push({ id: 'l42a', userId: 'user42', amount: 296, source: 'gift', createdAt: ago(3) })
    lots.push({ id: 'l42b', userId: 'user42', amount: 5, source: 'signup', createdAt: ago(3) })
    // user43: 추천 400 중 250 회수 + 선물 50 → 순 200, 둘 다 경보 안 함
    lots.push({ id: 'l43a', userId: 'user43', amount: 400, source: 'referral', createdAt: ago(10) })
    lots.push({ id: 'l43b', userId: 'user43', amount: 50, source: 'gift', createdAt: ago(9) })
    revokes.push({ amount: -250, metadata: { purchaseId: 'l43a' }, createdAt: ago(2) })
    // user44: 선물 320 → 둘 다 경보
    lots.push({ id: 'l44a', userId: 'user44', amount: 320, source: 'gift', createdAt: ago(5) })

    const page = (
      await (
        await anomaliesGET(new NextRequest('http://localhost/api/admin/anomalies?days=1'))
      ).json()
    ).data
    const threshold = page.thresholds.freeGrant
    expect(threshold).toBe(300)
    const pageFlagged = (page.topGranted as { userId: string; granted: number }[])
      .filter((r) => r.granted >= threshold)
      .map((r) => r.userId)
      .sort()

    const cron = await (
      await cronGET(
        new Request('http://localhost/api/cron/anomaly-check', {
          headers: { authorization: 'Bearer test-cron-secret' },
        })
      )
    ).json()
    // 로그에는 누구인지 적지 않는다 — 크론이 누구를 봤는지는 "이미 알렸음" 열쇠에 있다.
    const cronFlagged = vi
      .mocked(cacheSet)
      .mock.calls.flatMap(([key]) => /^anomaly:free_grant:([^:]+):/.exec(key)?.[1] ?? [])
      .sort()

    expect(cron.breaches).toBe(2)
    expect(pageFlagged).toEqual(['user41', 'user44'])
    expect(cronFlagged).toEqual(pageFlagged)
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toMatch(/user4\d/)
  })
})
