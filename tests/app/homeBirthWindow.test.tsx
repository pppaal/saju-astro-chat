/**
 * Home page, "Edit birth info": the window opens with what the account has now, on a phone that never saw this
 * member and on one that still keeps older values. Pressing only "Save" changes nothing that was saved.
 *
 * The real home page with the real window; made-up member. Heavy pieces around them are left out.
 */
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The page is large and a busy machine needs a moment for it.
configure({ asyncUtilTimeout: 15_000 })

// The same objects at every render, like the real hooks: the page's effects depend on them.
const h = vi.hoisted(() => ({
  router: { replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() },
  search: new URLSearchParams(),
  session: {
    status: 'authenticated',
    data: { user: { id: 'u1', name: 'Dana' } },
    update: vi.fn(),
  },
}))
vi.mock('next/navigation', () => ({
  useRouter: () => h.router,
  usePathname: () => '/',
  useSearchParams: () => h.search,
}))
vi.mock('next-auth/react', () => ({ signOut: vi.fn(), useSession: () => h.session }))
vi.mock('@vercel/speed-insights/next', () => ({ SpeedInsights: () => null }))
vi.mock('@/app/(main)/components', () => ({ ParticleCanvas: () => null }))
vi.mock('@/components/PrefetchLinks', () => ({ default: () => null }))
vi.mock('@/components/ui/MenuDrawerPanel', () => ({ MenuDrawerPanel: () => null }))
vi.mock('@/components/pwa/PWAInstallPrompt', () => ({ default: () => null }))
vi.mock('@/components/ui/AppHeader', () => ({
  AppHeader: () => null,
  AppHeaderIconButton: () => null,
}))

import { I18nProvider } from '@/i18n/I18nProvider'
import MainPageClient from '@/app/(main)/MainPageClient'
import { saveBirthInfo } from '@/app/(main)/birthInfoStorage'

const ACCOUNT = {
  id: 'u1',
  name: 'Dana',
  birthDate: '1991-07-14',
  birthTime: '20:00',
  birthTimeUnknown: false,
  gender: 'female',
  birthCity: 'Tallahassee, United States',
  latitude: 30.4383,
  longitude: -84.2807,
  tzId: 'America/New_York',
}
const value = (label: string | RegExp) =>
  screen.getByLabelText<HTMLInputElement | HTMLSelectElement>(label).value
const shown = () => ({
  date: [value('Year'), value('Month'), value('Day')],
  time: value('Birth time'),
  gender: value('Gender'),
  city: value(/^Birth city/),
})

let saved: Record<string, unknown>[] = []

async function openWindow() {
  render(
    <I18nProvider initialLocale="en">
      <MainPageClient initialLocale="en" />
    </I18nProvider>
  )
  // The button with my birthday on it: the account has answered.
  const edit = await screen.findByText(/1991-07-14/)
  fireEvent.click(edit)
  return screen.findByRole('dialog')
}

beforeEach(() => {
  saved = []
  window.localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (!String(url).startsWith('/api/me/profile')) return new Response('{}', { status: 404 })
      if (init?.method === 'PATCH') saved.push(JSON.parse(String(init.body)))
      return Response.json({ user: ACCOUNT })
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('home page: my birth window opens with my saved birthday', () => {
  it.each([
    ['on a phone that has no copy yet', () => {}],
    [
      'on a phone that still keeps the values from before a correction',
      () =>
        saveBirthInfo({
          name: 'Dana',
          birthDate: '1991-07-04',
          birthTime: '08:00',
          birthTimeUnknown: false,
          gender: 'female',
          city: 'Seoul, South Korea',
          latitude: 37.57,
          longitude: 126.98,
          timeZone: 'Asia/Seoul',
        }),
    ],
  ])('%s', async (_name, prepare) => {
    prepare()
    await openWindow()
    expect(shown()).toEqual({
      date: ['1991', '7', '14'],
      time: '20:00',
      gender: 'female',
      city: 'Tallahassee, United States',
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save & start' }))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({
      birthDate: '1991-07-14',
      birthTime: '20:00',
      birthTimeUnknown: false,
      gender: 'female',
      birthCity: 'Tallahassee, United States',
      latitude: 30.4383,
      longitude: -84.2807,
      tzId: 'America/New_York',
    })
  })
})
