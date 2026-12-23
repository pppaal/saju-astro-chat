/** /shared/[id] as the server sends it: somebody on a slow phone reads it before any script runs. */
import { act, cleanup, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const find = vi.hoisted(() => vi.fn())
const rateLimit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db/prisma', () => ({ prisma: { sharedResult: { findUnique: find } } }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => new Map(),
}))
vi.mock('next/navigation', () => ({
  usePathname: () => '/shared/abc123',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

import SharedResultPage from '@/app/shared/[id]/page'
import { I18nProvider } from '@/i18n/I18nProvider'

const ROW = {
  resultType: 'year-report',
  title: 'My 2027 year report',
  description: 'A year to build.',
  expiresAt: null as Date | null,
}

async function pageOf(id: string) {
  const page = await SharedResultPage({ params: Promise.resolve({ id }) })
  return <I18nProvider initialLocale="en">{page}</I18nProvider>
}
async function sent(id = 'abc123') {
  document.body.innerHTML = renderToStaticMarkup(await pageOf(id))
  return document.body
}
const h1 = () => document.querySelector('h1')?.textContent

beforeEach(() => {
  vi.unstubAllEnvs()
  find.mockReset().mockResolvedValue(ROW)
  rateLimit.mockReset().mockResolvedValue({ allowed: true })
})

describe('the first answer of the server', () => {
  it('has what was shared, whose it is, and the way to your own', async () => {
    vi.stubEnv('YEAR_REPORT_2027', 'on')
    const page = await sent()
    expect(h1()).toBe('2027 Year Report')
    expect(page).toHaveTextContent('Someone shared their 2027 with you')
    expect(page).toHaveTextContent('My 2027 year report')
    expect(page).toHaveTextContent('A year to build.')
    expect(page.querySelector('main a[href="/2027"]')).not.toBeNull()
  })

  it('does not lead to the 2027 report while it is not sold', async () => {
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    const page = await sent()
    expect(page.querySelector('main a[href="/2027"]')).toBeNull()
    expect(page.querySelector('main a[href="/calendar"]')).not.toBeNull()
  })

  it.each([
    ['unknown', null],
    ['too old', { ...ROW, expiresAt: new Date(Date.now() - 1000) }],
  ])('says so when the link is %s', async (_why, row) => {
    find.mockResolvedValue(row)
    const page = await sent()
    expect(h1()).toBe('We can’t open this shared link')
    expect(page).not.toHaveTextContent('My 2027 year report')
  })

  it('does not even look for an address nobody ever sent', async () => {
    await sent('x'.repeat(101))
    expect(h1()).toBe('We can’t open this shared link')
    expect(find).not.toHaveBeenCalled()
  })

  it.each([
    ['somebody opens a lot of links', () => rateLimit.mockResolvedValue({ allowed: false })],
    ['the database is away', () => find.mockRejectedValue(new Error('down'))],
  ])('leaves it to the page itself when %s', async (_why, make) => {
    make()
    const page = await sent()
    expect(page).not.toHaveTextContent('My 2027 year report')
    expect(page).not.toHaveTextContent('We can’t open')
  })
})

describe('the same page in the browser', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it.each([
    ['answers', async () => new Response(JSON.stringify({ type: 'tarot', title: 'x' }))],
    ['is busy', async () => new Response('{}', { status: 429 })],
    ['is out of reach', async () => Promise.reject(new Error('offline'))],
  ])('counts the visit once and stays as it is when the server %s', async (_how, answer) => {
    document.body.innerHTML = ''
    const fetchMock = vi.fn(answer)
    vi.stubGlobal('fetch', fetchMock)
    render(await pageOf('abc123'))
    await act(async () => {})
    expect(fetchMock.mock.calls).toEqual([['/api/share/abc123']])
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('2027 Year Report')
    expect(screen.getByRole('heading', { level: 2, name: 'My 2027 year report' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })
})
