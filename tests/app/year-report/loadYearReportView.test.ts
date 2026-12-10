/**
 * /year-report/[id] — 주인만 본다. 남의 id · 없는 id · 형식이 틀린 id 는 모두 404(missing),
 * 비로그인은 로그인 유도, 플래그 꺼짐은 404(off). 저장소의 주인 조회는 where 에 userId 를 건다.
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
const session = { current: null as { user: { id: string } } | null }
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => session.current) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

// prisma 가짜 — 실제 store.findForOwner 가 where 에 { id, userId } 를 거는지 본다.
const ROWS = [
  {
    id: 'ckreportowner0001',
    userId: 'user-A',
    year: 2027,
    inputHash: 'h',
    locale: 'en',
    birthSnapshot: {
      v: 1,
      birthDate: '1994-03-12',
      birthTime: '14:20',
      timeUnknown: false,
      gender: 'female',
      latitude: 41.8781,
      longitude: -87.6298,
      birthTz: 'America/Chicago',
      cityUnknown: false,
      datesTz: 'America/New_York',
    },
    content: '# Your 2027 Fire Goat Year\n\n## Your 2027 at a glance\n\nA steady year.',
    status: 'completed',
    chargedCredits: 25,
    failReason: null,
    createdAt: new Date('2027-01-20T17:00:00Z'),
    completedAt: new Date('2027-01-20T17:02:00Z'),
    refundedAt: null,
  },
]
const findFirst = vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
  return ROWS.find((r) => r.id === where.id && r.userId === where.userId) ?? null
})
vi.mock('@/lib/db/prisma', () => ({ prisma: { yearReport: { findFirst } } }))
const settle = vi.fn(async () => 0)
vi.mock('@/lib/destiny/yearReport/service', async (orig) => {
  const actual = await orig<typeof import('@/lib/destiny/yearReport/service')>()
  return { ...actual, settleStaleYearReports: settle }
})

const { loadYearReportView } = await import('@/app/year-report/[id]/loadYearReportView')

const NOW = new Date('2027-01-20T18:00:00Z')

describe('loadYearReportView (owner-only)', () => {
  beforeEach(() => {
    process.env.YEAR_REPORT_2027 = 'on'
    session.current = { user: { id: 'user-A' } }
    findFirst.mockClear()
    settle.mockClear()
    ROWS[0].status = 'completed'
    ROWS[0].createdAt = new Date('2027-01-20T17:00:00Z')
  })
  afterEach(() => {
    delete process.env.YEAR_REPORT_2027
  })

  it('flag off → off (404) without touching the DB', async () => {
    delete process.env.YEAR_REPORT_2027
    expect(await loadYearReportView('ckreportowner0001', NOW)).toEqual({ kind: 'off' })
    expect(findFirst).not.toHaveBeenCalled()
  })

  it('signed out → login prompt, no DB read', async () => {
    session.current = null
    expect(await loadYearReportView('ckreportowner0001', NOW)).toEqual({
      kind: 'login',
      lang: 'en',
    })
    expect(findFirst).not.toHaveBeenCalled()
  })

  it('owner → the stored report', async () => {
    const r = await loadYearReportView('ckreportowner0001', NOW)
    if (r.kind !== 'ok') throw new Error(r.kind)
    expect(r.report).toMatchObject({
      id: 'ckreportowner0001',
      status: 'completed',
      chargedCredits: 25,
      refunded: false,
      datesTz: 'America/New_York',
    })
    expect(r.report.content).toContain('at a glance')
    // 보기 모델에 출생 값은 싣지 않는다(datesTz 만).
    expect(JSON.stringify(r)).not.toContain('1994-03-12')
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'ckreportowner0001', userId: 'user-A' } })
    )
  })

  it('another signed-in user → missing (404), same as a non-existent id', async () => {
    session.current = { user: { id: 'user-B' } }
    expect(await loadYearReportView('ckreportowner0001', NOW)).toEqual({ kind: 'missing' })
    expect(await loadYearReportView('ckdoesnotexist001', NOW)).toEqual({ kind: 'missing' })
  })

  it('malformed id → missing without a DB read', async () => {
    expect(await loadYearReportView('../../etc', NOW)).toEqual({ kind: 'missing' })
    expect(await loadYearReportView('x', NOW)).toEqual({ kind: 'missing' })
    expect(findFirst).not.toHaveBeenCalled()
  })

  it('in-progress report: no content; a stale one is settled first', async () => {
    ROWS[0].status = 'generating'
    const fresh = await loadYearReportView('ckreportowner0001', new Date('2027-01-20T17:05:00Z'))
    if (fresh.kind !== 'ok') throw new Error(fresh.kind)
    expect(fresh.report.content).toBe('')
    expect(settle).not.toHaveBeenCalled()
    await loadYearReportView('ckreportowner0001', NOW)
    expect(settle).toHaveBeenCalledWith(NOW, { userId: 'user-A', limit: 5 })
  })
})

describe('/year-report/[id] page', () => {
  it('flag off → notFound() (404)', async () => {
    delete process.env.YEAR_REPORT_2027
    const { default: Page } = await import('@/app/year-report/[id]/page')
    await expect(
      Page({ params: Promise.resolve({ id: 'ckreportowner0001' }) })
    ).rejects.toMatchObject({ digest: expect.stringContaining('404') })
  })
  it("someone else's report → notFound() (404)", async () => {
    process.env.YEAR_REPORT_2027 = 'on'
    session.current = { user: { id: 'user-B' } }
    const { default: Page } = await import('@/app/year-report/[id]/page')
    await expect(
      Page({ params: Promise.resolve({ id: 'ckreportowner0001' }) })
    ).rejects.toMatchObject({ digest: expect.stringContaining('404') })
    delete process.env.YEAR_REPORT_2027
  })
})
