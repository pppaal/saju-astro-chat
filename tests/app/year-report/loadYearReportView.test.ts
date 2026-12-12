/**
 * /year-report/[id] — 주인만 본다. 남의 id · 없는 id · 형식이 틀린 id 는 모두 404(missing),
 * 비로그인은 로그인 유도. 판매 플래그를 꺼도 산 사람은 계속 읽는다(salesOpen 만 false).
 * 저장소의 주인 조회는 where 에 userId 를 건다. 완성본엔 엔진이 계산한 네 기둥 카드가 붙는다.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { serializeYearReportContent } from '@/lib/destiny/yearReport/reportSchema'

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

  it('sales flag off → the owner still reads the report (salesOpen false)', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    const r = await loadYearReportView('ckreportowner0001', NOW)
    if (r.kind !== 'ok') throw new Error(r.kind)
    expect(r.salesOpen).toBe(false)
    expect(r.report.status).toBe('completed')
    expect(r.report.content).toContain('at a glance')
  })

  it('completed report carries the four-pillar card from the engine, not from the model', async () => {
    const r = await loadYearReportView('ckreportowner0001', NOW)
    if (r.kind !== 'ok') throw new Error(r.kind)
    expect(r.salesOpen).toBe(true)
    const cells = r.report.pillars
    expect(cells?.map((c) => c.key)).toEqual(['year', 'month', 'day', 'time'])
    const day = cells?.find((c) => c.key === 'day')
    expect(day).toMatchObject({ label: 'Day (you)', hanja: '丁酉' })
    expect(day?.words).toMatch(/Fire · Rooster/)
    expect(r.report.staleAt).toBe('2027-01-20T17:15:00.000Z')
  })

  it('a v2 envelope ({v:2, cross, text}) is shown as markdown with the engine dates', async () => {
    const saved = ROWS[0].content
    const cross = {
      targetYear: 2027,
      seasons: [{ key: 'spring', from: '2027-02-03', to: '2027-05-04', meetingIds: [] }],
      keyDates: [{ id: 'kd01', date: '2027-02-03' }],
    }
    const chapter = { season: 'spring', title: 'Open door', saju: 'S.', sky: 'K.', meet: 'M.' }
    ROWS[0].content = JSON.stringify({
      v: 2,
      cross,
      text: {
        title: 'Steady Hands',
        oneLine: 'One line.',
        signature: 'Sig.',
        threshold: 'Thr.',
        yearFrame: { saju: 'a', sky: 'b', meet: 'c' },
        chapters: [{ ...chapter, meetRef: 'none', try: 'T.' }],
        keyDates: [{ ref: 'kd01', title: 'Ipchun', note: 'The year turns.' }],
        areas: { you: 'y', people: 'p', work: 'w', home: 'h', making: 'm' },
        closing: 'Close.',
        shareLine: 'Share.',
      },
    })
    try {
      const r = await loadYearReportView('ckreportowner0001', NOW)
      if (r.kind !== 'ok') throw new Error(r.kind)
      expect(r.report.content).toMatch(/^# Steady Hands\n/)
      expect(r.report.content).toContain('## Spring · Open door\n\n*Feb 3 – May 4*')
      expect(r.report.content).toContain('- **Feb 3** — Ipchun. The year turns.')
      expect(r.report.content).not.toContain('"v":2')
    } finally {
      ROWS[0].content = saved
    }
  })

  it('a v3 envelope → the calendar view (stored engine calendar + written text), no markdown, no pillar card', async () => {
    const saved = ROWS[0].content
    const fx = (n: string) =>
      JSON.parse(readFileSync(join(__dirname, '../../fixtures/yearReport', n), 'utf-8'))
    const A = fx('A.json')
    const text = fx('A.writer.en.json')
    const calendar = buildYearCalendar(A.cross, A.facts, A.cross.datesTz, NOW)
    ROWS[0].content = serializeYearReportContent({
      lang: 'en',
      cross: A.cross,
      calendar,
      text,
      fallbacks: [],
    })
    try {
      const r = await loadYearReportView('ckreportowner0001', NOW)
      if (r.kind !== 'ok') throw new Error(r.kind)
      expect(r.report.content).toBe('')
      expect(r.report.pillars).toBeNull()
      const c = r.report.calendar
      if (!c) throw new Error('expected a calendar view')
      expect(c.tz).toBe(calendar.tz)
      expect(c.serverToday).toBe('2027-01-20')
      expect(c.view.stretches.map((s) => s.title)).toEqual(
        text.stretches.map((s: { title: string }) => s.title)
      )
      expect(c.view.top3.map((t) => c.view.days[t.ref].date)).toEqual([
        '2027-02-13',
        '2027-07-24',
        '2027-08-19',
      ])
      // 파일 일정 UID 는 리포트 id 로 — 출생 값 없음.
      expect(JSON.stringify(c.view)).toContain('ckreportowner0001-')
      expect(JSON.stringify(r)).not.toContain('1994-03-12')
    } finally {
      ROWS[0].content = saved
    }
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
    expect(fresh.report.pillars).toBeNull()
    expect(settle).not.toHaveBeenCalled()
    await loadYearReportView('ckreportowner0001', NOW)
    expect(settle).toHaveBeenCalledWith(NOW, { userId: 'user-A', limit: 5 })
  })
})

describe('/year-report/[id] page', () => {
  it('sales flag off → the owner still gets the page', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    session.current = { user: { id: 'user-A' } }
    ROWS[0].status = 'completed'
    const { default: Page } = await import('@/app/year-report/[id]/page')
    await expect(
      Page({ params: Promise.resolve({ id: 'ckreportowner0001' }) })
    ).resolves.toBeTruthy()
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
