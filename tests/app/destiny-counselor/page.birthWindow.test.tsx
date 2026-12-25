/**
 * Destiny counselor, the window for birth details: "my info" opens with what is saved, also on a phone that has
 * no copy of it, and the window for somebody else opens blank although my birthday is known.
 *
 * The real page, data hook and window; only the chat itself and the network are stand-ins. Made-up member. The
 * test goes by what a member reads and presses, so it stays useful when the page gets a new design.
 */
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The page is large, a design may fetch the window when it opens, and a busy machine needs a moment for that.
configure({ asyncUtilTimeout: 15_000 })

// The same objects at every render, like the real hooks: the page's effects depend on them.
const h = vi.hoisted(() => ({
  router: { replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() },
  search: new URLSearchParams(),
  session: { status: 'authenticated', data: { user: { id: 'u1', name: 'Dana' } } },
}))
vi.mock('next/navigation', () => ({
  useRouter: () => h.router,
  usePathname: () => '/destiny-counselor',
  useSearchParams: () => h.search,
}))
vi.mock('next-auth/react', () => ({ signOut: vi.fn(), useSession: () => h.session }))
vi.mock('@/contexts/LoginModalContext', () => ({ useLoginModal: () => ({ showLogin: vi.fn() }) }))
vi.mock('@/components/destiny-map/Chat', () => ({ default: () => <div>chat</div> }))

import { I18nProvider } from '@/i18n/I18nProvider'
import { ToastProvider } from '@/components/ui/Toast'
import DestinyCounselorPage from '@/app/destiny-counselor/page'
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
const MINE = {
  name: 'Dana',
  date: [1991, 7, 14],
  time: '20:00',
  gender: 'female',
  city: 'Tallahassee, United States',
}
const BLANK = { name: '', date: [0, 0, 0], time: '', gender: '', city: '' }

const value = (label: RegExp) =>
  screen.getByLabelText<HTMLInputElement | HTMLSelectElement>(label).value
const shown = () => ({
  name: value(/^name/i),
  date: [/year$/i, /month$/i, /^day$/i].map((part) => Number(value(part))),
  time: value(/birth time/i),
  gender: value(/gender/i),
  city: value(/city/i),
})
/** Presses the line that says whose birthday this chat is about, then `what` in the menu behind it. */
async function choose(what: RegExp) {
  fireEvent.click(await screen.findByRole('button', { name: /^(subject|dana, born)/i }))
  fireEvent.click(await screen.findByText(what))
  await screen.findByLabelText(/birth time/i)
}
const MY_INFO = /^(edit my info|correct this)$/i
const SOMEONE_ELSE = /^(view another person|ask about someone else)$/i

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).startsWith('/api/me/profile')
        ? Response.json({ user: ACCOUNT })
        : new Response('{}', { status: 404 })
    )
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const openPage = () =>
  render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <DestinyCounselorPage />
      </ToastProvider>
    </I18nProvider>
  )
const HERE_BEFORE_THE_CORRECTION = {
  name: 'Dana',
  birthDate: '1991-07-04',
  birthTime: '08:00',
  birthTimeUnknown: false,
  gender: 'female' as const,
  city: 'Seoul, South Korea',
  latitude: 37.57,
  longitude: 126.98,
  timeZone: 'Asia/Seoul',
}

describe('destiny counselor: the window for birth details', () => {
  it('my info, on a phone that has no copy yet', async () => {
    openPage()
    await choose(MY_INFO)
    await waitFor(() => expect(shown()).toEqual(MINE))
  })

  it('my info, on a phone that still keeps the values from before a correction', async () => {
    saveBirthInfo(HERE_BEFORE_THE_CORRECTION)
    openPage()
    await choose(MY_INFO)
    await waitFor(() => expect(shown()).toEqual(MINE))
  })

  it('somebody else: blank, although my own birthday is known', async () => {
    saveBirthInfo(HERE_BEFORE_THE_CORRECTION)
    openPage()
    await choose(SOMEONE_ELSE)
    expect(shown()).toEqual(BLANK)
    await act(async () => {})
    expect(shown()).toEqual(BLANK)
  })
})
