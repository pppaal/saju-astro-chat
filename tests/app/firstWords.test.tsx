/**
 * What /integrated-report and /destiny say in the first answer of the server, before any script runs.
 *
 * Until December 2026 both sent a waiting screen: 4 and 7 words, no headline. Robots of AI answers run no
 * scripts, and people on a slow phone saw the same.
 *
 * @vitest-environment node
 */
import { Suspense, type ReactElement, type ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const visitor = vi.hoisted(() => ({ session: null as { user: { id: string } } | null }))

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: async () => visitor.session }))
// The form is a window that opens after the check. Here only the page under it counts.
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({ default: () => null }))
// The results and the engine behind them.
vi.mock('@/app/(main)/integrated-report/buildReportContext', () => ({
  buildReportContext: vi.fn(),
}))
vi.mock('@/components/report/integrated/adapter', () => ({}))
vi.mock('@/components/report/integrated/IntegratedReport', () => ({}))
vi.mock('@/components/report/integrated/viral/ReportInviteTracker', () => ({ default: () => null }))
vi.mock('@/app/destiny/DestinyLifeClient', () => ({ default: () => null }))
vi.mock('@/app/calendar/loadTierData', () => ({
  parseBirthOverride: (sp: Record<string, string>) => (sp.date ? { birthDate: sp.date } : null),
  loadLifetimeData: async () => ({ kind: 'guest', lang: 'en' }),
}))

type Page = (props: { searchParams: Promise<Record<string, string>> }) => Promise<ReactNode>
type Slow = (props: unknown) => Promise<ReactNode>

/** The HTML of a page that waits for nothing: a server part of its own is worked out first, as Next does. */
async function firstHtml(page: Page): Promise<string> {
  let tree = await page({ searchParams: Promise.resolve({}) })
  const el = tree as ReactElement
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction')
    tree = await (el.type as unknown as Slow)(el.props)
  return renderToString(tree)
}

beforeEach(() => {
  visitor.session = null
})

describe('the first answer of the server', () => {
  it('/integrated-report says what it is', async () => {
    const { default: page } = await import('@/app/(main)/integrated-report/page')
    const html = await firstHtml(page as Page)
    expect(html).toMatch(/<h1[^>]*>Your Korean destiny reading, free<\/h1>/)
    expect(html).toContain('also called the Four Pillars of Destiny')
  })

  it('/destiny says what it is', async () => {
    const { default: page } = await import('@/app/destiny/page')
    const html = await firstHtml(page as Page)
    expect(html).toMatch(/<h1[^>]*>Your life on one curve<\/h1>/)
    expect(html).toContain('A destiny timeline from your birth date')
  })

  /** Does the page put a waiting screen around its slow part? */
  const waits = async (page: Page, sp: Record<string, string>) => {
    const el = (await page({ searchParams: Promise.resolve(sp) })) as ReactElement<{
      fallback?: ReactNode
    }>
    return el.type === Suspense && Boolean(el.props.fallback)
  }

  it('/integrated-report shows a waiting screen only when there is something to work out', async () => {
    const page = (await import('@/app/(main)/integrated-report/page')).default as Page
    expect(await waits(page, {})).toBe(false)
    expect(await waits(page, { date: '1992-03-15' })).toBe(true)
  })

  it('/destiny shows a waiting screen only when there is something to work out', async () => {
    const page = (await import('@/app/destiny/page')).default as Page
    expect(await waits(page, {})).toBe(false)
    expect(await waits(page, { date: '1992-03-15' })).toBe(true)
    visitor.session = { user: { id: 'test' } }
    expect(await waits(page, {})).toBe(true)
  })
})
