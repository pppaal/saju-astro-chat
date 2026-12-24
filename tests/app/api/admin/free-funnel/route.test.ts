/**
 * Tests for Admin Free Funnel API — GET /api/admin/free-funnel?days=N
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
    $queryRaw: vi.fn(),
    user: { count: vi.fn(), findMany: vi.fn() },
    referralReward: { count: vi.fn() },
  },
}))
vi.mock('@/lib/metrics/shareCounts', () => ({
  getShareCreatedCounts: vi.fn(async () => ({
    total: 0,
    byKind: { report: 0, compatibility: 0, tarot: 0, calendar: 0, life: 0, day: 0 },
    available: true,
  })),
  SHARE_KINDS: ['report', 'compatibility', 'tarot', 'calendar', 'life', 'day'],
}))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/free-funnel/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'
import { FREE_TOOL_DETAIL_PATHS, FREE_TOOL_PATHS } from '@/lib/free/freeToolPaths'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function req(days?: string): NextRequest {
  const url = new URL('http://localhost:3000/api/admin/free-funnel')
  if (days !== undefined) url.searchParams.set('days', days)
  return new NextRequest(url)
}

function sqlText(i: number): { text: string; values: unknown[] } {
  const q = vi.mocked(prisma.$queryRaw).mock.calls[i][0] as any
  return { text: (q.strings as string[]).join('?'), values: q.values as unknown[] }
}

function setupAdmin() {
  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)
  vi.mocked(prisma.user.count).mockResolvedValue(3)
  vi.mocked(prisma.user.findMany).mockResolvedValue([] as any)
  vi.mocked(prisma.referralReward.count).mockResolvedValue(0)
  vi.mocked(prisma.$queryRaw)
    // funnel
    .mockResolvedValueOnce([{ hub: 1315n, hub_tool: 778n, hub_counselor: 169n }])
    // paths
    .mockResolvedValueOnce([
      { path: '/free', visitors: 1315n, views: 1451n },
      { path: '/calendar', visitors: 755n, views: 1134n },
    ])
    // sources
    .mockResolvedValueOnce([{ source: 'www.threads.net', visitors: 319n }])
}

describe('GET /api/admin/free-funnel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$queryRaw).mockReset()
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

  it.each(['0', '999', 'abc'])('rejects invalid days=%s with 422', async (days) => {
    setupAdmin()
    expect((await GET(req(days))).status).toBe(422)
  })

  it('returns the three funnel steps with step-over-step rates', async () => {
    setupAdmin()
    const data = (await (await GET(req('30'))).json()).data
    expect(data.funnel).toEqual({
      hub: 1315,
      tool: 778,
      counselor: 169,
      toolRate: 59.2,
      counselorRate: 21.7,
    })
    expect(data.paths[1]).toEqual({ path: '/calendar', visitors: 755, views: 1134 })
    expect(data.sources[0]).toEqual({ source: 'www.threads.net', visitors: 319 })
  })

  it('counts every tool the /free hub shows, including sub-pages', async () => {
    setupAdmin()
    await GET(req('30'))
    const { values } = sqlText(0)
    for (const p of FREE_TOOL_PATHS) {
      expect(values).toContain(p)
      expect(values).toContain(`${p}/%`)
    }
    expect(FREE_TOOL_PATHS).toEqual(
      expect.arrayContaining(['/calendar', '/fortune', '/compatibility/zodiac', '/tarot/cards'])
    )
    // 경로별 방문도 같은 도구 목록(하위 경로는 도구 경로로 묶음)
    expect(sqlText(1).values).toContain('/calendar')
  })

  it('makes step 3 a subset of step 2 and requires the counselor visit after /free and after a tool', async () => {
    setupAdmin()
    await GET(req('30'))
    const { text } = sqlText(0)
    expect(text).toContain('MIN("createdAt") AS first_hub')
    expect(text).toContain('MIN(p."createdAt") AS first_tool')
    expect(text).toContain('JOIN hub_tool t ON t."visitorId" = p."visitorId"')
    expect(text).toContain('p."createdAt" >= h.first_hub')
    // 화면 라벨 '상담사(유료) 진입 (도구 사용 후, /free 이후)'와 같은 조건.
    expect(text).toContain('p."createdAt" >= t.first_tool')
    expect(text).toContain('(SELECT COUNT(*) FROM hub_tool_counselor) AS hub_counselor')
  })

  it('uses the KST calendar-day window that the overview uses', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      // 2026-12-09T15:30Z = 2026-12-10 00:30 KST → 7일 창 시작 = 12-04 00:00 KST
      const now = new Date('2026-12-09T15:30:00Z')
      vi.setSystemTime(now)
      setupAdmin()
      await GET(req('7'))
      const kstStart = new Date('2026-12-03T15:00:00Z')
      for (const i of [0, 1, 2]) {
        const dates = sqlText(i).values.filter((v): v is Date => v instanceof Date)
        expect(dates.length).toBeGreaterThan(0)
        for (const d of dates) expect(d.toISOString()).toBe(kstStart.toISOString())
      }
      const cohortWhere = (vi.mocked(prisma.user.findMany).mock.calls[0][0] as any).where
      expect(cohortWhere.createdAt.gte.toISOString()).toBe(kstStart.toISOString())
      const { getShareCreatedCounts } = await import('@/lib/metrics/shareCounts')
      expect(vi.mocked(getShareCreatedCounts).mock.calls[0]).toEqual([7, now])
    } finally {
      vi.useRealTimers()
    }
  })

  it('folds share-link landings (/r/{token}) into one /r path row', async () => {
    setupAdmin()
    await GET(req('30'))
    const { values } = sqlText(1)
    expect(values).toContain('/r/%')
    expect(values).toContain('/r')
  })

  // 성장 계획 #3 — 달력 예시 달과 출생 쿼리 결과(비콘 가상 경로)는 도구 경로로 묶지 않고 따로 센다.
  it('keeps the sample month and the result-view paths as their own rows', async () => {
    setupAdmin()
    await GET(req('30'))
    const { text, values } = sqlText(1)
    expect(text).toMatch(/CASE WHEN "path" IN \(/)
    for (const d of FREE_TOOL_DETAIL_PATHS) expect(values).toContain(d)
    // 따로 세는 조건이 도구 묶음(LIKE '/calendar/%')보다 먼저다.
    expect(text.indexOf('"path" IN (')).toBeLessThan(text.indexOf('LIKE'))
  })

  it('passes the share-count availability through to the page', async () => {
    setupAdmin()
    const { getShareCreatedCounts } = await import('@/lib/metrics/shareCounts')
    vi.mocked(getShareCreatedCounts).mockResolvedValueOnce({
      total: 0,
      byKind: { report: 0, compatibility: 0, tarot: 0, calendar: 0, life: 0, day: 0 },
      available: false,
    })
    const data = (await (await GET(req('7'))).json()).data
    expect(data.shares.available).toBe(false)
  })

  it('computes referral conversion on one signup cohort', async () => {
    setupAdmin()
    vi.mocked(prisma.user.findMany).mockResolvedValue([
      { id: 'u103' },
      { id: 'u87' },
      { id: 'u81' },
    ] as any)
    vi.mocked(prisma.referralReward.count).mockImplementation(async (args: any) =>
      args.where.status === 'completed' ? (1 as any) : (2 as any)
    )
    const data = (await (await GET(req('30'))).json()).data
    expect(data.referral).toEqual({ signups: 3, paid: 1, pending: 2, paidRate: 33.3 })
    // 결제·대기 모두 같은 코호트(기간 내 추천 가입자)로 한정
    for (const call of vi.mocked(prisma.referralReward.count).mock.calls) {
      expect((call[0] as any).where.referredUserId).toEqual({ in: ['u103', 'u87', 'u81'] })
      expect((call[0] as any).where.completedAt).toBeUndefined()
    }
    const cohortWhere = (vi.mocked(prisma.user.findMany).mock.calls[0][0] as any).where
    expect(cohortWhere.referrerId).toEqual({ not: null })
    expect(cohortWhere.createdAt.gte).toBeInstanceOf(Date)
  })

  it('answers null, not nobody, when the referral records cannot be read', async () => {
    setupAdmin()
    vi.mocked(prisma.user.findMany).mockRejectedValue(new Error('connection lost'))
    const res = await GET(req('30'))
    expect(res.status).toBe(200)
    const data = (await res.json()).data
    expect(data.referral).toBeNull()
    // 방문 숫자는 따로 읽으므로 그대로 온다.
    expect(data.funnel).toBeDefined()
    expect(data.unavailable).toBeUndefined()
  })

  it('reports zero referral conversion without querying rewards when nobody was referred', async () => {
    setupAdmin()
    const data = (await (await GET(req('7'))).json()).data
    expect(data.referral).toEqual({ signups: 0, paid: 0, pending: 0, paidRate: 0 })
    expect(prisma.referralReward.count).not.toHaveBeenCalled()
  })

  it('groups /free sources by social bucket (TikTok/YouTube bio links included), then host, then utm', async () => {
    setupAdmin()
    await GET(req('30'))
    const { text, values } = sqlText(2)
    // 버킷 판정식(visitSourceSql)을 그대로 쓰고, 이름 있는 버킷은 이름으로 묶는다.
    expect(text).toContain('CASE WHEN src IN (')
    expect(text).toContain(`NULLIF("referrerHost", '')`)
    expect(text).toContain('|| "utmSource"')
    for (const v of [
      'threads',
      'instagram',
      'tiktok',
      'youtube',
      'utm:',
      '(직접/북마크)',
      '/free',
    ]) {
      expect(values).toContain(v)
    }
  })

  it('falls back to the host-only sources query when the UTM columns are missing', async () => {
    setupAdmin()
    vi.mocked(prisma.$queryRaw).mockReset()
    vi.mocked(prisma.$queryRaw)
      .mockResolvedValueOnce([{ hub: 10n, hub_tool: 5n, hub_counselor: 1n }])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(
        Object.assign(new Error('column "utmSource" does not exist'), { code: '42703' })
      )
      .mockResolvedValueOnce([{ source: '(직접/북마크)', visitors: 4n }])
    const data = (await (await GET(req('7'))).json()).data
    expect(data.unavailable).toBeUndefined()
    expect(data.funnel.hub).toBe(10)
    expect(data.sources).toEqual([{ source: '(직접/북마크)', visitors: 4 }])
    expect(sqlText(3).text).not.toContain('utmSource')
  })

  it('falls back to empty data with unavailable when PageView cannot be read', async () => {
    setupAdmin()
    vi.mocked(prisma.$queryRaw).mockReset()
    vi.mocked(prisma.$queryRaw).mockRejectedValue(
      Object.assign(new Error('relation "PageView" does not exist'), { code: '42P01' })
    )
    const res = await GET(req('7'))
    expect(res.status).toBe(200)
    const data = (await res.json()).data
    expect(data.unavailable).toBe(true)
    expect(data.funnel.hub).toBe(0)
  })
})
