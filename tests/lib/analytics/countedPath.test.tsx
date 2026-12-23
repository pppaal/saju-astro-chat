/**
 * A table of the zodiac says in its address who sits there. Every counter must see one address for all tables, so that no
 * record tells which animals a family has.
 */
import React from 'react'
import { cleanup, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const at = vi.hoisted(() => ({ pathname: '/', search: '' }))
vi.mock('next/navigation', () => ({
  usePathname: () => at.pathname,
  useSearchParams: () => new URLSearchParams(at.search),
}))
vi.mock('@/contexts/ConsentContext', () => ({ useConsent: () => ({ status: 'granted' }) }))
vi.mock('next/script', () => ({
  default: ({ dangerouslySetInnerHTML }: { dangerouslySetInnerHTML?: { __html: string } }) => (
    <pre data-testid="script">{dangerouslySetInnerHTML?.__html ?? ''}</pre>
  ),
}))

import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics'
import { VisitorBeacon } from '@/components/analytics/VisitorBeacon'
import { countedPath } from '@/lib/analytics/countedPath'

const ANIMALS = /snake|rabbit|ox\b/i

const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'))
const gtag = vi.fn()

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('gtag', gtag)
  at.pathname = '/korean-zodiac/table'
  at.search = ''
})

describe('countedPath', () => {
  it.each([
    ['/korean-zodiac/table/ox-rabbit-snake', '/korean-zodiac/table'],
    ['/korean-zodiac/table/ox/picture', '/korean-zodiac/table'],
    ['/ko/korean-zodiac/table/ox', '/ko/korean-zodiac/table'],
    ['/korean-zodiac/table', '/korean-zodiac/table'],
    ['/korean-zodiac/rabbit', '/korean-zodiac/rabbit'],
    ['/fortune/rabbit', '/fortune/rabbit'],
    ['/', '/'],
  ])('%s counts as %s', (pathname, counted) => {
    expect(countedPath(pathname)).toBe(counted)
  })

  it('leaves a missing path alone', () => {
    expect(countedPath(null)).toBeNull()
    expect(countedPath(undefined)).toBeUndefined()
  })
})

describe('our own list of visits', () => {
  it('counts the page once, however many people take a seat, and never says who', () => {
    const { rerender } = render(<VisitorBeacon />)
    for (const pathname of ['/korean-zodiac/table/snake', '/korean-zodiac/table/ox-snake']) {
      at.pathname = pathname
      rerender(<VisitorBeacon />)
    }
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const sent = String(fetchMock.mock.calls[0][1]?.body)
    expect(JSON.parse(sent)).toMatchObject({ path: '/korean-zodiac/table' })
    expect(sent).not.toMatch(ANIMALS)
  })
})

describe('Google Analytics, for visitors who said yes', () => {
  it('gets the one address on every change', () => {
    at.pathname = '/korean-zodiac/table/ox-rabbit-snake'
    at.search = 'utm_source=threads'
    render(<GoogleAnalytics gaId="G-TEST123" />)
    const [, , page] = gtag.mock.calls.find(([command]) => command === 'config')!
    expect(page.page_path).toBe('/korean-zodiac/table?utm_source=threads')
    expect(JSON.stringify(gtag.mock.calls)).not.toMatch(ANIMALS)
  })

  /** What the script in the page sends when somebody arrives from `referrer`. */
  function firstLoad(referrer: string) {
    const { getAllByTestId } = render(<GoogleAnalytics gaId="G-TEST123" />)
    const script = getAllByTestId('script')
      .map((el) => el.textContent)
      .join('')
    const page = { dataLayer: [] as IArguments[], location: { href: '' } }
    page.location.href = 'https://example.com/korean-zodiac/table/ox-rabbit?utm_source=threads'
    // `dataLayer` stands alone in the script, because in a browser every property of window does.
    new Function('window', 'dataLayer', 'document', script)(page, page.dataLayer, { referrer })
    return [...page.dataLayer].map((entry) => [...entry]).at(-1)![2]
  }

  it('gets the one address on the first load too', () => {
    expect(firstLoad('https://l.instagram.com/')).toEqual({
      page_path: '/korean-zodiac/table?utm_source=threads',
      page_location: 'https://example.com/korean-zodiac/table?utm_source=threads',
      page_referrer: 'https://l.instagram.com/',
    })
  })

  it('never learns the address of the page before, when that was one of ours', () => {
    expect(firstLoad('https://example.com/korean-zodiac/table/ox-rabbit').page_referrer).toBe(
      'https://example.com/'
    )
    const before = vi.spyOn(document, 'referrer', 'get')
    before.mockReturnValue(`${window.location.origin}/calendar?date=1990-05-05`)
    render(<GoogleAnalytics gaId="G-TEST123" />)
    const [, , page] = gtag.mock.calls.findLast(([command]) => command === 'config')!
    expect(page.page_referrer).toBe(`${window.location.origin}/`)
    before.mockRestore()
  })
})
