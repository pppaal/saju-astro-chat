/**
 * GET /api/year-report/[id]/ics — 주인만 · 로그인 필수 · 완성된 v3 만 · 판매 플래그와 무관 · 과금 없음.
 * 파일은 화면 모델이 만든 일정 그대로(같은 UID · 날짜), 생일과 출생 값은 없다.
 * 저장소는 진짜 store.findForOwner(가짜 prisma) — where 에 userId 를 거는지 본다.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { buildYearCalendarView } from '@/lib/destiny/yearReport/calendarView'
import { buildIcs } from '@/lib/destiny/yearReport/ics'
import { serializeYearReportContent } from '@/lib/destiny/yearReport/reportSchema'

const session = { current: { user: { id: 'user-A' } } as { user: { id: string } } | null }
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => session.current) }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const NOW = new Date('2027-01-20T17:00:00Z')
const fx = (n: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../../../fixtures/yearReport', n), 'utf-8'))
const A = fx('A.json')
const TEXT = fx('A.writer.en.json')
const CAL = buildYearCalendar(A.cross, A.facts, A.cross.datesTz, NOW)
const V3 = serializeYearReportContent({
  lang: 'en',
  cross: A.cross,
  calendar: CAL,
  text: TEXT,
  fallbacks: [],
})
const ID = 'ckreportowner0001'
/** 화면(/year-report/[id])이 같은 저장본으로 만드는 모델 — 파일은 이것과 같아야 한다. */
const VIEW = buildYearCalendarView({ calendar: CAL, text: TEXT, lang: 'en', uidBase: ID })

// 합성 출생 값(실제 사람 아님) — 응답 어디에도 나오면 안 된다.
const ROW = {
  id: ID,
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
    datesTz: 'America/Chicago',
  },
  content: V3,
  status: 'completed',
  chargedCredits: 25,
  failReason: null,
  createdAt: new Date('2027-01-20T17:00:00Z'),
  completedAt: new Date('2027-01-20T17:02:00Z'),
  refundedAt: null,
}
const findFirst = vi.fn(async ({ where }: { where: { id: string; userId: string } }) =>
  where.id === ROW.id && where.userId === ROW.userId ? ROW : null
)
vi.mock('@/lib/db/prisma', () => ({ prisma: { yearReport: { findFirst } } }))

const { GET } = await import('@/app/api/year-report/[id]/ics/route')

const call = (id: string, ref: string | null) =>
  GET(
    new NextRequest(
      `http://localhost/api/year-report/${id}/ics${ref === null ? '' : `?ref=${encodeURIComponent(ref)}`}`
    ),
    { params: Promise.resolve({ id }) }
  )

const BIRTHDAY = Object.values(VIEW.days).find((d) => d.kind === 'birthday')

describe('GET /api/year-report/[id]/ics', () => {
  beforeEach(() => {
    session.current = { user: { id: 'user-A' } }
    ROW.status = 'completed'
    ROW.content = V3
    findFirst.mockClear()
  })
  afterEach(() => {
    delete process.env.YEAR_REPORT_2027
  })

  it('ref=all → one calendar file with every event the screen offers (same UIDs, same bytes)', async () => {
    const res = await call(ID, 'all')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8')
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="destinypal-2027.ics"'
    )
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const body = await res.text()
    expect(body).toBe(buildIcs(VIEW.files.all, VIEW.files.stamp))
    expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(VIEW.files.all.length)
    expect(body).toContain(`UID:${ID}-kd04-2027@destinypal.com\r\n`)
    for (const s of VIEW.stretches) expect(body).toContain(`UID:${ID}-${s.ref}-2027@destinypal.com`)
    // 주인 조회는 where 에 userId 를 건다.
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: ID, userId: 'user-A' } })
    )
  })

  it('no birthday and no birth data in the file', async () => {
    expect(BIRTHDAY).toBeTruthy()
    const body = await (await call(ID, 'all')).text()
    expect(body).not.toContain(BIRTHDAY!.date.replace(/-/g, ''))
    expect(body).not.toContain(`${ID}-${BIRTHDAY!.ref}-`)
    expect(body).not.toMatch(/1994|14:20|41\.87|87\.62|Chicago|female/i)
    // 생일 ref 를 직접 줘도 파일은 없다.
    expect((await call(ID, BIRTHDAY!.ref)).status).toBe(404)
  })

  it('one day → one all-day event; the new year is a timed UTC event', async () => {
    const res = await call(ID, 'kd04')
    expect(res.status).toBe(200)
    const kd04 = VIEW.days.kd04
    expect(res.headers.get('content-disposition')).toBe(
      `attachment; filename="${kd04.ics!.file}"`
    )
    const body = await res.text()
    expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(1)
    expect(body).toContain('DTSTART;VALUE=DATE:20270213\r\nDTEND;VALUE=DATE:20270214')
    expect(body).toBe(buildIcs([kd04.ics!], VIEW.files.stamp))

    const ny = Object.values(VIEW.days).find((d) => d.kind === 'new')!
    const nyBody = await (await call(ID, ny.ref)).text()
    expect(nyBody).toMatch(/DTSTART:\d{8}T\d{6}Z\r\nDTEND:\d{8}T\d{6}Z/)
    expect(nyBody).not.toContain('VALUE=DATE')
  })

  it('a stretch and a your-call span → one all-day event each', async () => {
    const s = VIEW.stretches[0]
    const body = await (await call(ID, s.ref)).text()
    expect(body).toBe(buildIcs([s.ics], VIEW.files.stamp))
    expect(body).toContain(`DTSTART;VALUE=DATE:${s.from.replace(/-/g, '')}`)
    const span = VIEW.yourCall?.spans[0]
    if (span) {
      const callBody = await (await call(ID, span.ref)).text()
      expect(callBody).toBe(buildIcs([span.ics], VIEW.files.stamp))
    }
  })

  it('sales flag off → the owner still gets the file', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    expect((await call(ID, 'all')).status).toBe(200)
  })

  it('signed out → 401, no DB read', async () => {
    session.current = null
    expect((await call(ID, 'all')).status).toBe(401)
    expect(findFirst).not.toHaveBeenCalled()
  })

  it('another user → 404 (no leak that the report exists)', async () => {
    session.current = { user: { id: 'user-B' } }
    const res = await call(ID, 'all')
    expect(res.status).toBe(404)
    expect(await res.text()).not.toContain('VCALENDAR')
  })

  it('malformed id → 404 without a DB read; bad or missing ref → 400', async () => {
    expect((await call('not-a-cuid!', 'all')).status).toBe(404)
    expect(findFirst).not.toHaveBeenCalled()
    expect((await call(ID, null)).status).toBe(400)
    expect((await call(ID, '')).status).toBe(400)
    expect((await call(ID, '../kd04')).status).toBe(400)
    expect((await call(ID, 'kd04,kd05')).status).toBe(400)
  })

  it('unknown refs → 404 (including object keys)', async () => {
    expect((await call(ID, 'kd99')).status).toBe(404)
    expect((await call(ID, 'constructor')).status).toBe(404)
    expect((await call(ID, 'toString')).status).toBe(404)
  })

  it('not finished → 409; an older (non-calendar) report → 404', async () => {
    ROW.status = 'generating'
    expect((await call(ID, 'all')).status).toBe(409)
    ROW.status = 'completed'
    ROW.content = '# Your 2027 Fire Goat Year\n\nA steady year.'
    expect((await call(ID, 'all')).status).toBe(404)
  })
})
