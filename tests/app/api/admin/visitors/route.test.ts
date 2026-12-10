/**
 * Tests for Admin Visitors API — GET /api/admin/visitors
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
  prisma: { $queryRaw: vi.fn(), $executeRawUnsafe: vi.fn(), user: { count: vi.fn() } },
}))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/visitors/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function req(days: number | string = 30): NextRequest {
  return new NextRequest(`http://localhost:3000/api/admin/visitors?days=${days}`, { method: 'GET' })
}

describe('GET /api/admin/visitors', () => {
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
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await GET(req())).status).toBe(403)
  })

  it('aggregates visitor data for admins (BigInt-safe)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // 2026-06-11 21:00 KST
    vi.setSystemTime(new Date('2026-06-11T12:00:00Z'))
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.$queryRaw)
      // totals
      .mockResolvedValueOnce([{ pageviews: 100n, visits: 40n, logged_in_visits: 15n }])
      // daily
      .mockResolvedValueOnce([
        { day: '2026-06-10', pageviews: 60n, visits: 25n, logged_in_visits: 10n },
        { day: '2026-06-11', pageviews: 40n, visits: 15n, logged_in_visits: 5n },
      ])
      // top paths
      .mockResolvedValueOnce([{ path: '/tarot', pageviews: 50n, visits: 20n }])
      // referrers
      .mockResolvedValueOnce([
        { source: 'Google', hosts: ['google.com', 'www.google.com'], pageviews: 30n, visits: 12n },
      ])
      // devices
      .mockResolvedValueOnce([
        { device: 'mobile', visits: 28n },
        { device: 'desktop', visits: 12n },
      ])
      // today
      .mockResolvedValueOnce([
        {
          today_visits: 8n,
          today_pageviews: 19n,
          today_logged_in: 3n,
          yesterday_visits: 6n,
          yesterday_same_time_visits: 5n,
        },
      ])
      // hourly
      .mockResolvedValueOnce([
        { hour: 9, pageviews: 12n, visits: 7n },
        { hour: 21, pageviews: 30n, visits: 18n },
      ])
      // countries
      .mockResolvedValueOnce([
        { country: 'KR', visits: 30n, pageviews: 80n },
        { country: 'US', visits: 8n, pageviews: 15n },
      ])
      // realtime active
      .mockResolvedValueOnce([{ active: 4n, pageviews: 9n }])
    vi.mocked(prisma.user.count).mockResolvedValue(10)

    const res = await GET(req(30))
    vi.useRealTimers()
    expect(res.status).toBe(200)
    const data = (await res.json()).data
    expect(data.today).toMatchObject({
      visits: 8,
      pageviews: 19,
      loggedInVisits: 3,
      anonymousVisits: 5,
      yesterdayVisits: 6,
      yesterdaySameTimeVisits: 5,
    })
    expect(data.realtime).toMatchObject({ active: 4, pageviews: 9 })
    // 전환: signups 10 / visits 40 = 25%
    expect(data.conversion).toMatchObject({ visits: 40, signups: 10, rate: 25 })
    expect(data.hourly).toHaveLength(24)
    expect(data.hourly[9]).toMatchObject({ hour: 9, visits: 7 })
    expect(data.hourly[0]).toMatchObject({ hour: 0, visits: 0 })
    expect(data.countries[0]).toMatchObject({ country: 'KR', visits: 30 })
    expect(data.summary).toMatchObject({
      pageviews: 100,
      visits: 40,
      loggedInVisits: 15,
      anonymousVisits: 25,
      loginShare: 37.5,
    })
    // 30개의 KST 달력일(빈 날 0) — 마지막 막대가 오늘(KST)
    expect(data.daily).toHaveLength(30)
    expect(data.daily[29].day).toBe('2026-06-11')
    expect(data.daily[0]).toMatchObject({ day: '2026-05-13', visits: 0 })
    expect(data.daily.find((d: any) => d.day === '2026-06-10')).toMatchObject({
      anonymousVisits: 15,
    })
    // SQL: 일별 키는 UTC→KST 이중 변환, 창 시작은 30일 전 KST 자정
    const sqlOf = (i: number) => {
      const q = vi.mocked(prisma.$queryRaw).mock.calls[i][0] as any
      return { text: (q.strings ?? q.sql ?? []).join('?'), values: q.values ?? [] }
    }
    expect(sqlOf(1).text).toContain(`AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul'`)
    expect(sqlOf(1).text).not.toContain('date_trunc')
    expect(sqlOf(0).values[0]).toEqual(new Date('2026-05-12T15:00:00Z'))
    // 오늘 쿼리: 어제 같은 시각(지금−24h) 필터
    expect(sqlOf(5).text).toContain('yesterday_same_time_visits')
    expect(sqlOf(5).values).toContainEqual(new Date('2026-06-10T12:00:00Z'))
    expect(data.topPaths[0]).toMatchObject({ path: '/tarot', visits: 20 })
    expect(data.topReferrers[0]).toEqual({
      host: 'Google',
      hosts: ['google.com', 'www.google.com'],
      pageviews: 30,
      visits: 12,
    })
    // 유입 출처는 호스트가 아니라 출처 단위로 묶는다
    const refQ = vi.mocked(prisma.$queryRaw).mock.calls[3][0] as any
    expect(refQ.strings.join('?')).toContain('CASE WHEN lower("referrerHost") ~')
    expect(refQ.strings.join('?')).toContain('GROUP BY 1')
    expect(data.devices).toHaveLength(2)
  })

  it('self-heals (creates table) and returns ready-empty when PageView is missing', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    const tableErr = Object.assign(new Error('relation "PageView" does not exist'), {
      code: '42P01',
    })
    vi.mocked(prisma.$queryRaw).mockRejectedValue(tableErr)
    vi.mocked(prisma.$executeRawUnsafe).mockResolvedValue(0 as never)

    const res = await GET(req())
    expect(res.status).toBe(200)
    const data = (await res.json()).data
    // 테이블 생성 성공 → notReady=false(정상 빈 상태), DDL 실행됨
    expect(prisma.$executeRawUnsafe).toHaveBeenCalled()
    expect(data.notReady).toBe(false)
    expect(data.daily).toEqual([])
    expect(data.summary.visits).toBe(0)
  })

  it('stays notReady when self-heal also fails', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    const tableErr = Object.assign(new Error('relation "PageView" does not exist'), {
      code: '42P01',
    })
    vi.mocked(prisma.$queryRaw).mockRejectedValue(tableErr)
    vi.mocked(prisma.$executeRawUnsafe).mockRejectedValue(new Error('no DDL permission'))

    const res = await GET(req())
    expect(res.status).toBe(200)
    expect((await res.json()).data.notReady).toBe(true)
  })

  it('supports days=all (전체 기간) → rangeDays "all"', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.$queryRaw)
      .mockResolvedValueOnce([{ pageviews: 5n, visits: 3n, logged_in_visits: 1n }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { today_visits: 1n, today_pageviews: 2n, today_logged_in: 0n, yesterday_visits: 0n },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ active: 0n, pageviews: 0n }])
      // 첫 방문 기록 시각
      .mockResolvedValueOnce([{ first: new Date('2026-10-11T03:00:00Z') }])
    vi.mocked(prisma.user.count).mockResolvedValue(2)

    const data = (await (await GET(req('all'))).json()).data
    expect(data.rangeDays).toBe('all')
    expect(data.summary.visits).toBe(3)
    expect(data.conversion).toMatchObject({
      visits: 3,
      signups: 2,
      signupsSince: '2026-10-11T03:00:00.000Z',
    })
    // 가입은 방문 기록이 시작된 뒤부터만 센다(그 전 가입자는 분모에 없다)
    const where = vi.mocked(prisma.user.count).mock.calls[0][0] as any
    expect(where.where.AND[1].createdAt.gte).toEqual(new Date('2026-10-11T03:00:00Z'))
  })

  it('handles empty data without dividing by zero', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.$queryRaw)
      .mockResolvedValueOnce([{ pageviews: 0n, visits: 0n, logged_in_visits: 0n }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { today_visits: 0n, today_pageviews: 0n, today_logged_in: 0n, yesterday_visits: 0n },
      ])
      .mockResolvedValueOnce([]) // hourly
      .mockResolvedValueOnce([]) // countries
      .mockResolvedValueOnce([{ active: 0n, pageviews: 0n }]) // realtime
    vi.mocked(prisma.user.count).mockResolvedValue(0)

    const data = (await (await GET(req())).json()).data
    expect(data.summary.loginShare).toBe(0)
    expect(data.summary.anonymousVisits).toBe(0)
    expect(data.today.visits).toBe(0)
    expect(data.conversion.rate).toBe(0)
    expect(data.hourly).toHaveLength(24)
    expect(data.daily).toEqual([])
  })

  function mockMainQueries() {
    vi.mocked(prisma.$queryRaw)
      .mockResolvedValueOnce([{ pageviews: 10n, visits: 5n, logged_in_visits: 1n }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { today_visits: 1n, today_pageviews: 2n, today_logged_in: 0n, yesterday_visits: 0n },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ active: 0n, pageviews: 0n }])
    vi.mocked(prisma.user.count).mockResolvedValue(0)
  }

  it('adds a by-source breakdown (threads/instagram/other/direct) on US Eastern days', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // 2026-12-10 03:00 UTC — KST 로는 10일 12시, ET 로는 아직 9일 밤 10시.
    vi.setSystemTime(new Date('2026-12-10T03:00:00Z'))
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    mockMainQueries()
    vi.mocked(prisma.$queryRaw)
      .mockResolvedValueOnce([
        { src: 'threads', visits: 6n, free_visits: 4n, today_visits: 2n, today_free_visits: 1n },
        { src: 'direct', visits: 9n, free_visits: 1n, today_visits: 3n, today_free_visits: 0n },
      ])
      .mockResolvedValueOnce([{ app: 'threads', visits: 6n }])
      .mockResolvedValueOnce([{ source: 'threads', medium: 'bio', campaign: null, visits: 4n }])

    const res = await GET(req(7))
    vi.useRealTimers()
    const data = (await res.json()).data
    expect(data.bySource).toMatchObject({
      timeZone: 'America/New_York',
      today: '2026-12-09',
      fromDay: '2026-12-03',
      site: { threads: 6, instagram: 0, other: 0, direct: 9 },
      free: { threads: 4, instagram: 0, other: 0, direct: 1 },
      todaySite: { threads: 2, direct: 3 },
      todayFree: { threads: 1 },
    })
    expect(data.bySource.inApp).toEqual([{ app: 'threads', visits: 6 }])
    expect(data.bySourceNotReady).toBe(false)
    // 다른 지표는 KST 그대로(이 화면만 ET).
    const dailyQ = vi.mocked(prisma.$queryRaw).mock.calls[1][0] as any
    expect(dailyQ.strings.join('?')).toContain(`AT TIME ZONE 'Asia/Seoul'`)
    const srcQ = vi.mocked(prisma.$queryRaw).mock.calls[9][0] as any
    expect(srcQ.values).toContain('America/New_York')
  })

  it('self-heals missing source columns and keeps the rest of the page', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    mockMainQueries()
    vi.mocked(prisma.$queryRaw).mockRejectedValueOnce(
      Object.assign(new Error('column "utmSource" does not exist'), { code: '42703' })
    )
    vi.mocked(prisma.$executeRawUnsafe).mockResolvedValue(0 as never)

    const res = await GET(req(30))
    expect(res.status).toBe(200)
    const data = (await res.json()).data
    expect(data.summary.visits).toBe(5)
    expect(data.bySource).toBeNull()
    expect(data.bySourceNotReady).toBe(true)
    const ddl = vi.mocked(prisma.$executeRawUnsafe).mock.calls.map((c) => String(c[0]))
    expect(ddl.some((d) => d.includes('ADD COLUMN IF NOT EXISTS "utmSource"'))).toBe(true)
    expect(ddl.some((d) => d.includes('ADD COLUMN IF NOT EXISTS "inApp"'))).toBe(true)
  })

  it('a by-source query error does not break the visitors page', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    mockMainQueries()
    vi.mocked(prisma.$queryRaw).mockRejectedValueOnce(new Error('statement timeout'))

    const res = await GET(req(30))
    expect(res.status).toBe(200)
    const data = (await res.json()).data
    expect(data.summary.visits).toBe(5)
    expect(data.bySource).toBeNull()
    expect(data.bySourceNotReady).toBe(false)
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled()
  })
})
