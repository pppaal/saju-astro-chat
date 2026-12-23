/** Every error.tsx, not-found.tsx and global-error: what a visitor reads, and the ways on. */
import '@/components/site/NoticeScreen' // fetched on demand in the app; here it should be there at once
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { usePathname } from 'next/navigation'
import type { ComponentType, ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminError from '@/app/admin/error'
import CompatibilityError from '@/app/compatibility/error'
import CounselorError from '@/app/destiny-counselor/error'
import RootError from '@/app/error'
import GlobalError from '@/app/global-error'
import NotFound from '@/app/not-found'
import SharedLinkNotFound from '@/app/r/[token]/not-found'
import TarotError from '@/app/tarot/error'
import YearReportNotFound from '@/app/year-report/[id]/not-found'
import { I18nProvider } from '@/i18n/I18nProvider'
import { logger } from '@/lib/logger'
import { SHARE_TTL_SECONDS } from '@/lib/tarot/shareLink'
import { axe } from '../../a11y/axe-helper'

// English only for now (localeSwitch), so a test has to ask for the Korean words directly.
const lang = vi.hoisted(() => ({ now: 'en' as 'en' | 'ko' }))
vi.mock('@/i18n/I18nProvider', async (original) => {
  const real = await original<typeof import('@/i18n/I18nProvider')>()
  return { ...real, useI18n: () => ({ ...real.useI18n(), locale: lang.now }) }
})
const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => '/somewhere'),
  useRouter: () => router,
}))
// The version of the App Router: it waits in a Suspense boundary, as in the app.
vi.mock('next/dynamic', async () => ({
  default: (await import('next/dist/shared/lib/app-dynamic')).default,
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated', update: vi.fn() }),
  signOut: vi.fn(),
  signIn: vi.fn(),
  getProviders: vi.fn(async () => ({})),
}))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))
vi.mock('@/components/seo/SEO', () => ({ getServerLocale: vi.fn(async () => 'en') }))

type ErrorScreen = ComponentType<{ error: Error & { digest?: string }; reset: () => void }>

const crash = (extra: { digest?: string; message?: string } = {}) =>
  Object.assign(new Error(extra.message ?? 'secret table is missing'), { digest: extra.digest })

const show = (page: ReactNode) => render(<I18nProvider initialLocale="en">{page}</I18nProvider>)

const online = (value: boolean) =>
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(value)

beforeEach(() => {
  vi.clearAllMocks()
  lang.now = 'en'
  vi.mocked(usePathname).mockReturnValue('/somewhere')
  vi.stubGlobal('scrollTo', vi.fn())
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const SCREENS: [string, ErrorScreen, string, string][] = [
  ['any page', RootError, 'Route error:', 'This page stopped working'],
  ['tarot', TarotError, 'Tarot error:', 'The tarot page stopped working'],
  ['counselor', CounselorError, 'Destiny Counselor error:', 'The counselor page stopped working'],
  [
    'compatibility',
    CompatibilityError,
    'Compatibility error:',
    'The compatibility page stopped working',
  ],
]

describe('error screens', () => {
  it.each(SCREENS)(
    '%s: says what happened and what it cost, without the inner message',
    async (_page, Screen, log, title) => {
      const { container } = show(<Screen error={crash({ digest: 'c0de1' })} reset={vi.fn()} />)
      expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('never uses credits')
      expect(alert).toHaveTextContent('Error code c0de1')
      expect(container.textContent).not.toContain('secret table')
      expect(container.textContent).not.toMatch(/[가-힣]/)
      expect(screen.getByRole('link', { name: 'Home page' })).toHaveAttribute('href', '/')
      expect(logger.error).toHaveBeenCalledWith(
        log,
        expect.objectContaining({ message: 'secret table is missing', digest: 'c0de1' })
      )
      expect((await axe(container)).violations).toEqual([])
    }
  )

  it.each(SCREENS.slice(1))(
    '%s: a paid answer may have been on its way, so it never says that nothing was charged',
    async (_page, Screen) => {
      show(<Screen error={crash()} reset={vi.fn()} />)
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('you won’t pay for it twice')
      expect(alert.textContent).not.toMatch(/not(hing)? (was )?charged|no credits were/i)
    }
  )

  it('Try again asks the server once more, not only this browser', async () => {
    const reset = vi.fn()
    show(<RootError error={crash()} reset={reset} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(reset).toHaveBeenCalledOnce())
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('without a connection it says so instead of taking the blame', async () => {
    online(false)
    show(<TarotError error={crash()} reset={vi.fn()} />)
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('You’re offline')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('a file from an older release: reloads by itself once and shows nothing meanwhile', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    const { container } = show(
      <RootError error={crash({ message: 'Loading chunk 12 failed' })} reset={vi.fn()} />
    )
    expect(reload).toHaveBeenCalledOnce()
    expect(container.textContent).toBe('')
  })

  it.each(SCREENS)('%s: is all Korean for a Korean reader', async (_page, Screen) => {
    lang.now = 'ko'
    show(<Screen error={crash({ digest: 'c0de1' })} reset={vi.fn()} />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('크레딧이 들지 않')
    expect(alert.textContent?.replace(/DestinyPal|c0de1/g, '')).not.toMatch(/[a-z]{2}/i)
  })
})

describe('global-error', () => {
  it('is a whole document that asks for no style, script, picture or provider of the app', () => {
    const html = renderToStaticMarkup(<GlobalError error={crash({ digest: 'c0de2' })} />)
    expect(html).toMatch(/^<html lang="en">/)
    expect(html).toContain('<title>This page stopped working | DestinyPal</title>')
    expect(html).toContain('width=device-width')
    expect(html).not.toMatch(/<(script|link|img)\b|class="[^"]*__|var\(--|url\(/)
    expect(html).toContain('<a href="">Try again</a>')
    expect(html).toContain('<a href="/">Home page</a>')
    expect(html).toContain('c0de2')
    expect(html).not.toContain('secret table')
  })
})

describe('admin error', () => {
  it('shows the real message and code to the owner, with a way back to the overview', async () => {
    const reset = vi.fn()
    render(<AdminError error={crash({ digest: 'c0de3' })} reset={reset} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('secret table is missing')
    expect(screen.getByRole('alert')).toHaveTextContent('digest: c0de3')
    expect(screen.getByRole('link', { name: '개요로' })).toHaveAttribute('href', '/admin')
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(reset).toHaveBeenCalledOnce())
  })
})

describe('not found', () => {
  it('leads home when nothing else is known about the address', async () => {
    render(await NotFound())
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'We can’t find that page'
    )
    expect(screen.getByRole('link', { name: 'Home page' })).toHaveAttribute('href', '/')
  })

  it.each([
    ['/blog/old-article', 'All articles', '/blog'],
    ['/fortune/unicorn', 'All twelve animals', '/fortune'],
    ['/compatibility/zodiac/rat-unicorn', 'All animal pairs', '/compatibility/zodiac'],
    ['/tarot/cards/the-clown', 'All tarot cards', '/tarot/cards'],
  ])('%s: offers the whole list first', async (path, label, href) => {
    vi.mocked(usePathname).mockReturnValue(path)
    render(await NotFound())
    expect(await screen.findByRole('link', { name: label })).toHaveAttribute('href', href)
    expect(screen.getByRole('link', { name: 'Home page' })).toBeInTheDocument()
  })

  it('a shared link: names the number of days the links really live', async () => {
    render(await SharedLinkNotFound())
    const days = SHARE_TTL_SECONDS / 86_400
    expect(await screen.findByText(new RegExp(`work for ${days} days`))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See what’s free' })).toHaveAttribute('href', '/free')
  })

  it('a report: the same words for a wrong number and for somebody else’s', async () => {
    render(await YearReportNotFound())
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'We can’t open that report'
    )
    expect(screen.getByRole('link', { name: 'My reports' })).toHaveAttribute('href', '/year-report')
  })
})

describe('NoticePage', () => {
  /** The part on its own, with a drawn screen that arrives as the test says. */
  async function withScreen(drawn: () => never | Promise<never>) {
    vi.resetModules()
    vi.doMock('@/components/site/NoticeScreen', drawn)
    return (await import('@/components/site/NoticePage')).NoticePage
  }
  afterEach(() => vi.doUnmock('@/components/site/NoticeScreen'))

  it('has the paper and the same words ready, in case the drawn screen is slow', async () => {
    const Page = await withScreen(() => new Promise<never>(() => {}))
    const { container } = render(<Page kind="notFound" locale="en" />)
    expect(container.querySelector('[data-paper].dp-late')).toHaveTextContent(
      'We can’t find that page'
    )
  })

  it('says it plainly when the drawn screen can’t be fetched at all', async () => {
    const Page = await withScreen(() => {
      throw new Error('no network')
    })
    const { container } = render(
      <Page kind="error" locale="en" title="The tarot page stopped working" code="c1" />
    )
    await waitFor(() => expect(container.querySelector('.dp-plain:not(.dp-late)')).toBeTruthy())
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'The tarot page stopped working'
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Error code c1')
    expect(screen.getByRole('link', { name: 'Home page' })).toHaveAttribute('href', '/')
  })
})
