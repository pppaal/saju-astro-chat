// Back on /2027 after signing in: the page goes to the buy card and says that one more tap opens the report.
// It never buys by itself. While the sign-in state loads, the button says that it waits.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  status: 'unauthenticated',
  apiFetch: vi.fn(),
  showLogin: vi.fn(),
  trackFunnel: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: h.status }) }))
vi.mock('@/contexts/LoginModalContext', () => ({
  useLoginModal: () => ({ showLogin: h.showLogin }),
}))
vi.mock('@/lib/api/ApiClient', () => ({ apiFetch: h.apiFetch }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: h.trackFunnel }))

import UnlockYearReport from '@/app/2027/UnlockYearReport'

const ENOUGH = 'You’re signed in. One more tap opens it.'
const ON = 'You’re signed in. Tap once more to go on.'
const ADDRESS = '/2027?date=1992-03-14&time=08%3A30&lang=en'

const card = (lang: 'en' | 'ko' = 'en') => (
  <UnlockYearReport
    lang={lang}
    price={25}
    year={2027}
    inside={['Every stretch']}
    birth={{
      birthDate: '1992-03-14',
      birthTime: '08:30',
      birthTimeUnknown: false,
      gender: 'female',
      timezone: 'America/Chicago',
      birthCityUnknown: true,
    }}
    place={null}
    viewerTz="America/Chicago"
  />
)
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))))
const has = (remaining: number) => () =>
  Promise.resolve({ ok: true, json: async () => ({ data: { credits: { remaining } } }) })
let credits: () => Promise<unknown>
const scrolled = vi.fn()

/** Press "Unlock" as a guest, leave for Google, and come back to the same address signed in. */
async function signInAndComeBack(lang: 'en' | 'ko' = 'en', address = ADDRESS) {
  h.status = 'unauthenticated'
  render(card(lang))
  fireEvent.click(screen.getByRole('button', { name: /Unlock for|크레딧으로 열기/ }))
  cleanup()
  window.history.replaceState(null, '', address)
  h.status = 'loading'
  const page = render(card(lang))
  expect(scrolled).not.toHaveBeenCalled()
  h.status = 'authenticated'
  page.rerender(card(lang))
  await settle()
  return page
}

beforeEach(() => {
  sessionStorage.clear()
  h.status = 'unauthenticated'
  h.apiFetch.mockReset()
  h.showLogin.mockReset()
  h.trackFunnel.mockReset()
  scrolled.mockReset()
  credits = has(30)
  vi.stubGlobal(
    'fetch',
    vi.fn(() => credits())
  )
  Element.prototype.scrollIntoView = scrolled
  window.history.replaceState(null, '', ADDRESS)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('coming back after signing in', () => {
  it('goes to the button, says that one more tap opens it, and buys nothing', async () => {
    await signInAndComeBack()
    expect(scrolled).toHaveBeenCalledTimes(1)
    expect(screen.getByText(ENOUGH)).toBeInTheDocument()
    expect(h.apiFetch).not.toHaveBeenCalled()
    expect(vi.mocked(fetch).mock.calls).toEqual([['/api/me/credits']])
  })

  it('does not promise that it opens when the credits do not reach, or are not known', async () => {
    credits = has(6)
    await signInAndComeBack()
    expect(screen.getByText(ON)).toBeInTheDocument()
    expect(screen.queryByText(ENOUGH)).not.toBeInTheDocument()
    cleanup()
    scrolled.mockReset()
    credits = () => Promise.reject(new Error('offline'))
    await signInAndComeBack()
    expect(screen.getByText(ON)).toBeInTheDocument()
    expect(scrolled).toHaveBeenCalledTimes(1)
  })

  it('has Korean words too', async () => {
    await signInAndComeBack('ko')
    expect(screen.getByText('로그인했어요. 한 번 더 누르면 열려요.')).toBeInTheDocument()
  })

  it('happens once: a later reload stays where the reader is', async () => {
    await signInAndComeBack()
    cleanup()
    scrolled.mockReset()
    render(card())
    await settle()
    expect(scrolled).not.toHaveBeenCalled()
    expect(screen.queryByText(ENOUGH)).not.toBeInTheDocument()
  })

  it('happens only on the page that was left, and keeps no birthday in the mark', async () => {
    await signInAndComeBack('en', '/2027?date=1985-01-02')
    expect(scrolled).not.toHaveBeenCalled()
    expect(screen.queryByText(ENOUGH)).not.toBeInTheDocument()
    expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/1992|08:30|date/)
  })

  it('knows the page again when signing in wrote its address anew', async () => {
    await signInAndComeBack('en', '/2027?date=1992-03-14&time=08:30&lang=en&authRefresh=1')
    expect(scrolled).toHaveBeenCalledTimes(1)
  })

  it('does nothing for a member who was signed in all the time, or a guest who stays one', async () => {
    h.status = 'authenticated'
    render(card())
    await settle()
    expect(scrolled).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    cleanup()
    h.status = 'unauthenticated'
    render(card())
    fireEvent.click(screen.getByRole('button', { name: 'Unlock for 25 credits' }))
    await settle()
    expect(scrolled).not.toHaveBeenCalled()
    expect(screen.queryByText(/You’re signed in/)).not.toBeInTheDocument()
  })

  it('forgets an old mark: signing in an hour later is another visit', async () => {
    render(card())
    fireEvent.click(screen.getByRole('button', { name: 'Unlock for 25 credits' }))
    cleanup()
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61 * 60_000)
    h.status = 'authenticated'
    render(card())
    await settle()
    expect(scrolled).not.toHaveBeenCalled()
    vi.mocked(Date.now).mockRestore()
  })
})

describe('while the sign-in state loads', () => {
  it('the button says that it waits, and a press does nothing and is not counted', async () => {
    h.status = 'loading'
    const page = render(card())
    const button = screen.getByRole('button', { name: 'One moment…' })
    expect(button).toHaveAttribute('aria-busy', 'true')
    fireEvent.click(button)
    expect(h.showLogin).not.toHaveBeenCalled()
    expect(h.apiFetch).not.toHaveBeenCalled()
    expect(h.trackFunnel).not.toHaveBeenCalled()
    h.status = 'authenticated'
    page.rerender(card())
    await settle()
    // The press from before is not kept: nothing is bought without a new one.
    expect(h.apiFetch).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Unlock for 25 credits' })).toBeEnabled()
  })
})
