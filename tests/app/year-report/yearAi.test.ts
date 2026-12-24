/**
 * @vitest-environment node
 *
 * /year-report/[id] with a report the AI wrote (envelope v5), and while it writes. The real page, loader and
 * stored form; only the row, the session and the cache are made up.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { serializeYearly } from '@/lib/destiny/twoReports/stored'
import type { StoredAi } from '@/lib/destiny/twoReports/ai/types'
import type { Answer, YearlyReport } from '@/lib/destiny/twoReports/types'
import { keepWaitingTop } from '@/lib/destiny/twoReports/waitingTop'
import adult from '../../fixtures/twoReports/year-single-and-with.json'
import { aiSample } from '../../components/twoReports/aiSample'

const ADULT = adult as unknown as YearlyReport
const NOW = new Date('2027-01-20T17:00:30Z')
const ID = 'ckreportowner0005'
const state = vi.hoisted(() => ({ lang: 'en', content: '', status: 'completed' }))
const jar = vi.hoisted(() => new Map<string, string>())
vi.mock('@/i18n/server', () => ({ detectServerLocale: async () => state.lang }))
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
        content: state.content,
        status: state.status,
        chargedCredits: 25,
        failReason: null,
        createdAt: new Date('2027-01-20T17:00:00Z'),
        completedAt: null,
        refundedAt: null,
      }),
    },
  },
}))

async function open() {
  const page = await import('@/app/year-report/[id]/page')
  const params = Promise.resolve({ id: ID })
  const { title } = await page.generateMetadata({ params })
  const html = renderToStaticMarkup(await page.default({ params }))
  return { title, html: html.replaceAll('\u00a0', ' ') }
}
const openStored = (ai: StoredAi | undefined, answer: Answer = 'single') => {
  state.content = serializeYearly({ answer, report: ADULT, ai })
  return open()
}
const TABLES = 'Look for this face on August 3.'
const PRIVATE = /1994|14:20|Chicago|41\.87/

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  Object.assign(state, { lang: 'en', content: '', status: 'completed' })
  jar.clear()
  const { disconnectRedis } = await import('@/lib/cache/redis-cache')
  await disconnectRedis()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('a report the AI wrote', () => {
  it('opens with its text, also after both switches went off', async () => {
    const { title, html } = await openStored(aiSample())
    expect(title).toBe('Your 2027')
    expect(html).toContain('Half of it was never yours to carry')
    expect(html).toContain('The text was written by an AI.')
    expect(html).not.toContain(TABLES)
    expect(html).not.toMatch(PRIVATE)
  })

  it('opens the tables in the language the AI did not write', async () => {
    const { html } = await openStored(aiSample({ lang: 'ko' }))
    expect(html).toContain(TABLES)
    expect(html).not.toMatch(/[가-힣]/)
    expect(html).not.toContain('written by an AI')
  })

  it('opens the version the reader turned to last', async () => {
    jar.set('report-version', 'with')
    expect((await openStored(aiSample())).html).not.toContain('Half of it was never yours')
  })

  it('opens the tables when its text is damaged', async () => {
    const { text, ...rest } = aiSample()
    const { html } = await openStored({ ...rest, text: { ...text, title: '' } })
    expect(html).toContain(TABLES)
  })
})

describe('while the AI writes', () => {
  const LINE = 'Your report is being written. Usually about a minute.'
  it('shows the drawing and the best day at once, and no birthday', async () => {
    vi.stubEnv('TWO_REPORTS', 'on')
    state.status = 'generating'
    await keepWaitingTop(ID, ADULT.versions.single!.top)
    const { title, html } = await open()
    expect(title).toBe('Your 2027')
    expect(html).toContain(TABLES)
    expect(html).toContain(ADULT.versions.single!.top.art.alt.en)
    expect(html).toContain(LINE)
    expect(html).not.toMatch(PRIVATE)
  })

  it('waits with the words alone when nothing is known, also before the charge', async () => {
    vi.stubEnv('TWO_REPORTS', 'on')
    state.status = 'pending'
    const { title, html } = await open()
    expect(title).toBe('Your 2027')
    expect(html).toContain(LINE)
    expect(html).not.toContain(TABLES)
  })

  it('keeps the page of before while the new report is off', async () => {
    vi.stubEnv('TWO_REPORTS', '')
    state.status = 'generating'
    await keepWaitingTop(ID, ADULT.versions.single!.top)
    const { title, html } = await open()
    expect(title).toBe('Your 2027 calendar')
    expect(html).toContain('It usually takes a minute or two')
    expect(html).not.toContain(TABLES)
  })
})
