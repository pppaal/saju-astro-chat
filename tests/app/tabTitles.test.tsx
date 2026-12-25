/** What the browser tab says on the pages that used to say something else than the page itself. */
import { cleanup, render, screen } from '@testing-library/react'
import type { Metadata } from 'next'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  shareLink: vi.fn(),
  shared: vi.fn(),
  list: vi.fn(),
  view: vi.fn(),
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, has: () => false }),
}))
vi.mock('next/navigation', () => ({
  usePathname: () => '/year-report',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: vi.fn(),
}))
vi.mock('@/lib/tarot/shareLink', async (original) => ({
  ...(await original<object>()),
  getShareLink: h.shareLink,
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: { sharedResult: { findUnique: h.shared } } }))
vi.mock('@/contexts/LoginModalContext', () => ({
  useLoginModal: () => ({ showLogin: vi.fn() }),
}))
vi.mock('@/app/year-report/loadYearReportList', () => ({ loadYearReportList: h.list }))
vi.mock('@/app/year-report/loadYearReportView', () => ({ loadYearReportView: h.view }))

import * as notFoundPage from '@/app/not-found'
import * as profile from '@/app/profile/layout'
import * as sharedReadingGone from '@/app/r/[token]/not-found'
import * as sharedReading from '@/app/r/[token]/page'
import * as sharedResult from '@/app/shared/[id]/layout'
import * as success from '@/app/success/layout'
import YearReportListPage from '@/app/year-report/page'
import YearReportPage from '@/app/year-report/[id]/page'
import { I18nProvider } from '@/i18n/I18nProvider'

beforeEach(() => {
  h.shareLink.mockReset().mockResolvedValue(null)
  h.shared.mockReset().mockResolvedValue(null)
  h.list.mockResolvedValue({ kind: 'login', lang: 'en' })
  h.view.mockResolvedValue({ kind: 'login', lang: 'en' })
})
afterEach(cleanup)

const token = { params: Promise.resolve({ token: 'gone' }) }
const id = { params: Promise.resolve({ id: 'abc123' }) }

/** What stands in the tab: some pages bring their title with the name of the site already in it. */
const tab = ({ title }: Metadata) =>
  title && typeof title === 'object' && 'absolute' in title ? title.absolute : title

describe('the title in the browser tab', () => {
  it('/success promises nothing: the page itself says whether there was a payment', async () => {
    expect(tab(await success.generateMetadata())).toBe('Your payment')
  })

  it('a shared link that is gone does not claim to have been a tarot reading', async () => {
    expect(tab(await sharedReading.generateMetadata(token))).toBe('Shared reading | DestinyPal')
    expect((await sharedReadingGone.generateMetadata()).title).toBe('Shared reading')
  })

  it('/shared says "shared" once', async () => {
    const title = async () => tab(await sharedResult.generateMetadata(id))
    expect(await title()).toBe('Shared reading')
    h.shared.mockResolvedValue({ title: '', resultType: 'tarot', expiresAt: null })
    expect(await title()).toBe('Shared tarot reading')
    h.shared.mockResolvedValue({ title: 'The long way', resultType: 'tarot', expiresAt: null })
    expect(await title()).toBe('The long way — Shared tarot reading')
  })

  it('the profile and a page that isn’t there have titles of their own', async () => {
    expect((await profile.generateMetadata()).title).toBe('Your profile')
    expect((await notFoundPage.generateMetadata()).title).toBe('Page not found')
  })
})

describe('a year report, signed out', () => {
  const show = (page: ReactElement) =>
    render(<I18nProvider initialLocale="en">{page}</I18nProvider>)
  it('says what the page is before it asks to sign in', async () => {
    show(await YearReportListPage())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your 2027 reports')
    cleanup()
    show(await YearReportPage(id))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your 2027 calendar')
  })
})
