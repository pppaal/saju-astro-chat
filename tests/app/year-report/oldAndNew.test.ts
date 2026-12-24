/**
 * @vitest-environment node
 *
 * /year-report/[id] with every kind of stored report. What was bought before the new report (v1 to v3)
 * keeps its own page, letter for letter, whatever the switch says. The new report (v4) opens the
 * version of the answer, or the one the reader turned to last.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { serializeYearReportContent } from '@/lib/destiny/yearReport/reportSchema'
import { serializeYearly } from '@/lib/destiny/twoReports/stored'
import type { Answer, YearlyReport } from '@/lib/destiny/twoReports/types'

const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../fixtures', name), 'utf-8'))
const ADULT: YearlyReport = fixture('twoReports/year-single-and-with.json')
const TEEN: YearlyReport = fixture('twoReports/year-under-19.json')

const NOW = new Date('2027-01-20T17:00:00Z')
const ID = 'ckreportowner0001'
const row = vi.hoisted(() => ({ content: '' }))
const jar = vi.hoisted(() => new Map<string, string>())
vi.mock('@/i18n/server', () => ({ detectServerLocale: async () => 'en' }))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: 'user-A' } }),
}))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
  }),
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => `/year-report/${ID}`,
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    yearReport: {
      findFirst: async () => ({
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
          datesTz: 'America/New_York',
        },
        content: row.content,
        status: 'completed',
        chargedCredits: 25,
        failReason: null,
        createdAt: NOW,
        completedAt: NOW,
        refundedAt: null,
      }),
    },
  },
}))

/** One stored report of each older kind. */
function olderReports(): Record<'v1' | 'v2' | 'v3', string> {
  const { cross, facts } = fixture('yearReport/A.json')
  const chapter = { season: 'spring', title: 'Open door', saju: 'S.', sky: 'K.', meet: 'M.' }
  return {
    v1: '# Your 2027 Fire Goat Year\n\n## Your 2027 at a glance\n\nA steady year.',
    v2: JSON.stringify({
      v: 2,
      cross: {
        targetYear: 2027,
        seasons: [{ key: 'spring', from: '2027-02-03', to: '2027-05-04', meetingIds: [] }],
        keyDates: [{ id: 'kd01', date: '2027-02-03' }],
      },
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
    }),
    v3: serializeYearReportContent({
      lang: 'en',
      cross,
      calendar: buildYearCalendar(cross, facts, cross.datesTz, NOW),
      text: fixture('yearReport/A.writer.en.json'),
      fallbacks: [],
    }),
  }
}

async function pageOf(content: string) {
  row.content = content
  const page = await import('@/app/year-report/[id]/page')
  const params = Promise.resolve({ id: ID })
  const { title } = await page.generateMetadata({ params })
  return { title, html: renderToStaticMarkup(await page.default({ params })) }
}
const OLD = olderReports()
const NEW_REPORT = /How sure is each part\?/

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  jar.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('reports that were bought before', () => {
  it.each([
    ['v1', 'A steady year.'],
    ['v2', 'Steady Hands'],
    ['v3', 'Circle these 3 dates'],
  ] as const)('%s keeps its own page, switch on or off', async (kind, words) => {
    const off = await pageOf(OLD[kind])
    vi.stubEnv('TWO_REPORTS', 'on')
    const on = await pageOf(OLD[kind])
    expect(on).toEqual(off)
    expect(on.title).toBe('Your 2027 calendar')
    expect(on.html).toContain(words)
    expect(on.html).not.toMatch(NEW_REPORT)
  })
})

describe('the new report', () => {
  const open = (report: YearlyReport, answer: Answer) => pageOf(serializeYearly({ answer, report }))
  const headline = (version: 'single' | 'with') =>
    ADULT.versions[version]!.top.headline.en.replace(/ (?=\d)/, '\u00a0')

  it('opens with the version of the answer, also after the switch went off', async () => {
    const single = await open(ADULT, 'single')
    expect(single.title).toBe('Your 2027')
    expect(single.html).toContain(headline('single'))
    expect(single.html).toMatch(NEW_REPORT)
    expect((await open(ADULT, 'with')).html).toContain(headline('with'))
  })

  it('opens with the version the reader turned to last', async () => {
    jar.set('report-version', 'with')
    expect((await open(ADULT, 'single')).html).toContain(headline('with'))
    jar.set('report-version', 'nonsense')
    expect((await open(ADULT, 'single')).html).toContain(headline('single'))
  })

  it('under 19 there is one version, whatever was answered', async () => {
    jar.set('report-version', 'single')
    expect((await open(TEEN, 'with')).html).toContain('Your 2027')
  })

  it('sends no birthday to the browser', async () => {
    expect((await open(ADULT, 'single')).html).not.toMatch(/1994|14:20|Chicago/)
  })
})
