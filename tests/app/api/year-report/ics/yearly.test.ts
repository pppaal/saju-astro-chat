/**
 * @vitest-environment node
 *
 * GET /api/year-report/[id]/ics for the new report: its owner gets the marked days of the version on
 * the screen. Nobody else gets anything, and no birth data is in the file.
 */
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { serializeYearly } from '@/lib/destiny/twoReports/stored'
import type { YearlyReport } from '@/lib/destiny/twoReports/types'
import { aiSample } from '../../../../components/twoReports/aiSample'
import adult from '../../../../fixtures/twoReports/year-single-and-with.json'

const session = vi.hoisted(() => ({ current: null as { user: { id: string } } | null }))
vi.mock('@/lib/auth/session', () => ({ getServerSession: async () => session.current }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))

const REPORT = adult as unknown as YearlyReport
const ROW = vi.hoisted(() => ({
  id: 'ckreportowner0004',
  userId: 'user-A',
  year: 2027,
  inputHash: 'h',
  locale: 'en',
  birthSnapshot: { v: 1, birthDate: '1994-08-19', birthTime: '09:55', birthTz: 'America/Denver' },
  content: '',
  status: 'completed',
  chargedCredits: 25,
  failReason: null,
  createdAt: new Date('2026-12-23T18:00:00Z'),
  completedAt: new Date('2026-12-23T18:00:01Z'),
  refundedAt: null,
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    yearReport: {
      findFirst: async ({ where }: { where: { id: string; userId: string } }) =>
        where.id === ROW.id && where.userId === ROW.userId ? ROW : null,
    },
  },
}))

const { GET } = await import('@/app/api/year-report/[id]/ics/route')
const get = (query: string, id = ROW.id) =>
  GET(new NextRequest(`http://localhost/api/year-report/${id}/ics?${query}`), {
    params: Promise.resolve({ id }),
  })
const daysIn = (file: string) => file.match(/DTSTART;VALUE=DATE:\d+/g) ?? []

describe('the calendar file of the new report', () => {
  beforeEach(() => {
    session.current = { user: { id: 'user-A' } }
    ROW.content = serializeYearly({ answer: 'single', report: REPORT })
  })

  it('has the days of the version that is on the screen', async () => {
    const files = await Promise.all(
      ['ref=all', 'ref=all&for=single', 'ref=all&for=with'].map(async (q) => (await get(q)).text())
    )
    expect(files[0]).toBe(files[1])
    expect(files[2]).not.toBe(files[1])
    expect(daysIn(files[1])).toHaveLength(REPORT.versions.single!.calendar.days.length)
    expect(daysIn(files[2])).toHaveLength(REPORT.versions.with!.calendar.days.length)
  })

  it('opens as a calendar and holds no birth data', async () => {
    const res = await get('ref=all')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8')
    expect(res.headers.get('content-disposition')).toContain('destinypal-2027.ics')
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const file = await res.text()
    expect(file).not.toMatch(/1994|0819|08-19|09:55|0955|Denver/)
    expect(file).toContain('A reading\\, not a promise.')
  })

  it('is for its owner only, and only as a whole', async () => {
    expect((await get('ref=kd04')).status).toBe(404)
    expect((await get('ref=all', 'ckreportother0009')).status).toBe(404)
    session.current = { user: { id: 'user-B' } }
    expect((await get('ref=all')).status).toBe(404)
    session.current = null
    expect((await get('ref=all')).status).toBe(401)
  })

  it('has the days only the text of the AI names, for its version and its language', async () => {
    const plain = await (await get('ref=all')).text()
    const other = await (await get('ref=all&for=with')).text()
    const withText = (lang: 'en' | 'ko') => {
      ROW.content = serializeYearly({ answer: 'single', report: REPORT, ai: aiSample({ lang }) })
    }
    withText('en')
    const file = await (await get('ref=all')).text()
    expect(daysIn(file)).toHaveLength(daysIn(plain).length + 1)
    expect(file).toContain(`UID:${ROW.id}-20270316-work@destinypal.com`)
    expect(file).toContain('SUMMARY:Ask at work')
    expect(await (await get('ref=all&for=with')).text()).toBe(other)
    withText('ko')
    expect(await (await get('ref=all')).text()).toBe(plain)
  })
})
