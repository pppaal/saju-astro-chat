/** /shared/[id]: what somebody sees who opens a link they were sent, whatever became of it. */
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const find = vi.hoisted(() => vi.fn())
const rateLimit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db/prisma', () => ({ prisma: { sharedResult: { findUnique: find } } }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ usePathname: () => '/shared/abc123' }))

import SharedResultPage from '@/app/shared/[id]/page'
import { I18nProvider } from '@/i18n/I18nProvider'
import { axe } from '../../a11y/axe-helper'

const REPORT = {
  resultType: 'year-report',
  title: 'My 2027 year report',
  description: 'A year to build.\nMy focus for 2027: rest' as string | null,
  expiresAt: null as Date | null,
}

async function page(id = 'abc123') {
  const shared = await SharedResultPage({ params: Promise.resolve({ id }) })
  return <I18nProvider initialLocale="en">{shared}</I18nProvider>
}
const open = async (id?: string) => render(await page(id))
const heading = () => screen.getByRole('heading', { level: 1 })
const places = () =>
  within(screen.getByRole('main'))
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'))

beforeEach(() => {
  find.mockReset().mockResolvedValue(REPORT)
  rateLimit.mockReset().mockResolvedValue({ allowed: true })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('a link that works', () => {
  it('shows what was shared and that it is somebody else’s, with its own line breaks', async () => {
    const { container } = await open()
    expect(heading()).toHaveTextContent('2027 Year Report')
    expect(screen.getByText(/^Someone shared their 2027 with you/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'My 2027 year report' })).toBeInTheDocument()
    expect(screen.getByText(/A year to build\./).textContent).toBe(REPORT.description)
    expect((await axe(container)).violations).toEqual([])
  })

  it('has all of it in the first answer, before any script', async () => {
    const html = renderToStaticMarkup(await page())
    for (const words of ['Someone shared their 2027', 'My 2027 year report', 'A year to build.'])
      expect(html).toContain(words)
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    ['the report while it is sold', 'on', 'year-report', '/2027'],
    ['the report when it is not', 'off', 'year-report', '/calendar'],
    ['tarot', 'on', 'tarot', '/tarot'],
    ['a couple', 'on', 'compatibility', '/compatibility/free'],
    ['something from long ago', 'on', 'iching', '/calendar'],
  ])('leads on to a place that fits: %s', async (_what, sold, resultType, place) => {
    vi.stubEnv('YEAR_REPORT_2027', sold)
    find.mockResolvedValue({ ...REPORT, resultType, description: null })
    await open()
    expect(places()).toEqual([place, '/free'])
    // One clear way on: no second button in the header.
    expect(screen.queryByRole('link', { name: 'Try it free' })).not.toBeInTheDocument()
  })

  it.each([
    ['answers', async () => new Response('{}')],
    ['is busy', async () => new Response('{}', { status: 429 })],
    ['is out of reach', async () => Promise.reject(new Error('offline'))],
  ])('is counted once, and stays as it is when the counter %s', async (_how, answer) => {
    vi.mocked(fetch).mockImplementation(answer)
    await open()
    await act(async () => {})
    expect(vi.mocked(fetch).mock.calls).toEqual([['/api/share/abc123']])
    expect(heading()).toHaveTextContent('2027 Year Report')
  })
})

describe('a link that does not', () => {
  it.each([
    ['nobody knows it', () => find.mockResolvedValue(null), 'abc123'],
    [
      'its time is over',
      () => find.mockResolvedValue({ ...REPORT, expiresAt: new Date(Date.now() - 1000) }),
      'abc123',
    ],
    ['no such address was ever sent', () => find.mockRejectedValue('not asked'), 'x'.repeat(101)],
  ])('says that the link is the matter when %s', async (_why, make, id) => {
    make()
    await open(id)
    expect(heading()).toHaveTextContent('We can’t open this shared link')
    expect(places()).toEqual(['/free', '/'])
  })

  it.each([
    ['the database is away', () => find.mockRejectedValue(new Error('down')), 'We couldn’t load'],
    [
      'there were too many tries',
      () => rateLimit.mockResolvedValue({ allowed: false }),
      'Too many tries at once',
    ],
  ])('does not blame the link when %s, and offers to try again', async (_why, make, words) => {
    make()
    const { container } = await open()
    expect(heading()).toHaveTextContent(words)
    expect(container).not.toHaveTextContent('run out')
    const again = screen.getByRole('link', { name: 'Try again' }) as HTMLAnchorElement
    expect(new URL(again.getAttribute('href')!, 'https://x.test/shared/abc123').pathname).toBe(
      '/shared/abc123'
    )
    // Nothing was read, so nothing is counted.
    expect(fetch).not.toHaveBeenCalled()
  })
})
