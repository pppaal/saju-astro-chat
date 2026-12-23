/**
 * Couple counselor — the help lines come before the window to choose two people and before sign-in.
 *
 * Page, chat hook, chat area and help window are real here; only the network, the session, the
 * windows of today's way and the neighbours that load data are stand-ins.
 */
import React from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const h = vi.hoisted(() => ({
  auth: 'unauthenticated' as 'authenticated' | 'unauthenticated',
  apiFetch: vi.fn(),
  requireLogin: vi.fn(() => false),
  searchParams: new URLSearchParams(''),
  i18n: { locale: 'en', t: (_key: string, fallback?: string) => fallback ?? _key },
}))
vi.mock('next/navigation', () => {
  const router = { push: vi.fn(), replace: vi.fn() }
  return { useRouter: () => router, useSearchParams: () => h.searchParams }
})
vi.mock('next-auth/react', () => {
  const session = {
    authenticated: { status: 'authenticated', data: null },
    unauthenticated: { status: 'unauthenticated', data: null },
  }
  return { useSession: () => session[h.auth] }
})
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => h.i18n }))
vi.mock('@/lib/api', () => ({ apiFetch: h.apiFetch }))
vi.mock('@/lib/counselor/latestSession', () => ({ fetchLatestSessionId: async () => null }))
vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({ showDepleted: vi.fn() }),
}))
vi.mock('@/contexts/LoginModalContext', () => ({ useRequireLogin: () => h.requireLogin }))
vi.mock('@/components/ui/CreditBadge', () => ({ default: () => null }))
vi.mock('@/components/ui/AppHeader', () => ({
  AppHeader: () => <header />,
  AppHeaderIconButton: () => null,
}))
vi.mock('@/components/destiny-map/CounselorSidebar', () => ({ default: () => null }))
vi.mock('@/components/destiny-map/InlineTarotModal', () => ({ default: () => null }))
vi.mock('@/components/counselor/LastFreeQuestionNotice', () => ({
  default: ({ answerCount }: { answerCount: number }) => (
    <span data-testid="answer-count">{answerCount}</span>
  ),
}))
vi.mock('@/app/compatibility/counselor/ProfileStickyBar', () => ({ ProfileStickyBar: () => null }))
vi.mock('@/app/compatibility/counselor/CompatCounselorModals', () => ({
  CompatCounselorModals: (props: {
    showPicker: boolean
    onPickerSubmit: (people: unknown[]) => void
  }) =>
    props.showPicker ? (
      <div data-testid="picker">
        <button type="button" onClick={() => props.onPickerSubmit(PAIR)}>
          submit-pair
        </button>
      </div>
    ) : null,
}))

const person = (name: string, date: string, gender: string) => ({
  name,
  date,
  time: '14:30',
  city: 'New York',
  timeZone: 'America/New_York',
  gender,
})
const PAIR = [person('Alex', '1990-05-15', 'F'), person('Sam', '1988-11-02', 'M')]

import CompatibilityCounselorPage from '@/app/compatibility/counselor/page'
import { crisisMessage } from '@/lib/safety/crisis'
import { HELP_EN, HELP_KO, ORDINARY, stored } from '../../../lib/safety/helpFirst.fixtures'

const box = () => screen.getByRole('textbox') as HTMLTextAreaElement
const send = async (text: string) => {
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: text } })
  fireEvent.keyDown(box(), { key: 'Enter' })
}
const pageText = () => (document.body.textContent ?? '').replace(/\s+/g, ' ')
const counselorCalls = () =>
  h.apiFetch.mock.calls.filter(([url]) => String(url) === '/api/compatibility/counselor')

beforeAll(async () => {
  await import('@/lib/safety/crisis')
})
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
  h.auth = 'unauthenticated'
  h.requireLogin.mockReturnValue(false)
  h.apiFetch.mockImplementation(async () => new Response('{}', { status: 401 }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 500 }))
  )
})

describe('couple counselor: help first', () => {
  it('guest without a pair: help at once, no picker, no sign-in, nothing sent or saved', async () => {
    render(<CompatibilityCounselorPage />)
    await send(HELP_EN)
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getAllByRole('button').at(-1)!)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    expect(pageText()).toContain(crisisMessage('en'))
    await waitFor(() => expect(document.activeElement).toBe(box()))
    expect(screen.queryByTestId('picker')).toBeNull()
    expect(h.requireLogin).not.toHaveBeenCalled()
    expect(counselorCalls()).toHaveLength(0)
    expect(stored(HELP_EN)).toBe(false)
    expect(box().value).toBe('')

    // Afterwards an ordinary question opens the window for the two people, as before.
    await send(ORDINARY)
    expect(await screen.findByTestId('picker')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('guest with a pair: help instead of sign-in, and a later question is saved without it', async () => {
    render(<CompatibilityCounselorPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add the two of you' }))
    fireEvent.click(screen.getByText('submit-pair'))
    await waitFor(() => expect(screen.queryByTestId('picker')).toBeNull())

    await send(HELP_KO)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.getAttribute('lang')).toBe('ko')
    fireEvent.click(within(dialog).getAllByRole('button').at(-1)!)
    expect(pageText()).toContain(crisisMessage('ko'))
    expect(h.requireLogin).not.toHaveBeenCalled()
    expect(stored(HELP_KO)).toBe(false)

    await send(ORDINARY)
    await waitFor(() => expect(h.requireLogin).toHaveBeenCalledTimes(1))
    expect(stored(ORDINARY)).toBe(true)
    expect(stored(HELP_KO)).toBe(false)
    expect(stored(crisisMessage('ko'))).toBe(false)
  })

  it('member with a pair: the window opens and the server answers, as today', async () => {
    h.auth = 'authenticated'
    h.requireLogin.mockReturnValue(true)
    h.apiFetch.mockImplementation(async (url: string) =>
      url === '/api/compatibility/counselor'
        ? new Response(
            `data: ${JSON.stringify({ content: crisisMessage('en'), done: true })}\n\ndata: [DONE]\n\n`,
            { headers: { 'Content-Type': 'text/event-stream', 'X-Counselor-Fallback': '1' } }
          )
        : new Response('{}', { status: 200 })
    )
    render(<CompatibilityCounselorPage />)
    fireEvent.click(await screen.findByText('submit-pair'))
    await send(HELP_EN)
    await screen.findByRole('dialog')
    await waitFor(() => expect(counselorCalls()).toHaveLength(1))
    await waitFor(() => expect(pageText()).toContain(crisisMessage('en')))
    expect(stored(HELP_EN)).toBe(false)
  })
})
