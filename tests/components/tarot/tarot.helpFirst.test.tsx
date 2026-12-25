/**
 * Tarot — the help lines come before cards and sign-in, in every place a visitor can write in: the
 * question box, a question in the address, the small window inside a chat, the follow-up box.
 *
 * Screens, check and help window are real here; only the network, the session, the router and the
 * sign-in window are stand-ins.
 */
import React from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  push: vi.fn(),
  requireLogin: vi.fn(() => false),
  showLogin: vi.fn(),
  startReading: vi.fn(),
  auth: 'unauthenticated' as string,
  search: '',
  gameAuth: [] as string[],
}))
vi.mock('@/lib/api', () => ({ apiFetch: h.apiFetch }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: h.auth, data: null, update: vi.fn() }),
}))
const router = { push: h.push, replace: vi.fn() }
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useParams: () => ({ categoryName: 'general-insight', spreadId: 'quick-reading' }),
  useSearchParams: () => new URLSearchParams(h.search),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({
    locale: 'en',
    language: 'en',
    t: (_key: string, fallback?: string) => fallback ?? _key,
    translate: (_key: string, fallback: string) => fallback,
  }),
}))
vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({ showDepleted: vi.fn() }),
}))
vi.mock('@/contexts/LoginModalContext', () => ({
  useRequireLogin: () => h.requireLogin,
  useLoginModal: () => ({ showLogin: h.showLogin, hideLogin: vi.fn() }),
}))
vi.mock('@/components/ui/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock('next/image', () => ({ default: () => null }))
// The card table of the reading page.
vi.mock('@/app/tarot/[categoryName]/[spreadId]/hooks', () => ({
  useTarotGame: ({ authStatus }: { authStatus: string }) => {
    h.gameAuth.push(authStatus)
    return {
      gameState: 'picking',
      readingResult: null,
      selectedIndices: [],
      revealedCards: [],
      handleStartReading: h.startReading,
    }
  },
  useTarotInterpretation: () => ({}),
}))
vi.mock('@/app/tarot/[categoryName]/[spreadId]/components/PageContent', () => ({
  PageContent: () => <div data-testid="cards" />,
}))

import TarotChatScreen from '@/components/tarot/TarotChatScreen'
import InlineTarotModal from '@/components/destiny-map/InlineTarotModal'
import TarotReadingPage from '@/app/tarot/[categoryName]/[spreadId]/page'
import { FollowupChat } from '@/app/tarot/[categoryName]/[spreadId]/components/stages/ResultsStage/FollowupChat'
import { crisisMessage } from '@/lib/safety/crisis'
import { loadReadingRestorePayload, storeReadingRestorePayload } from '@/lib/tarot/tarot-storage'
import { closeHelp, HELP_EN, HELP_KO, ORDINARY, stored } from '../../lib/safety/helpFirst.fixtures'

const box = () => screen.getByRole('textbox') as HTMLTextAreaElement
const type = (text: string) => fireEvent.change(box(), { target: { value: text } })
const helpWindow = () => screen.queryByRole('dialog', { name: /here for you|도움을 받을 수/i })

beforeAll(async () => {
  await import('@/lib/safety/crisis')
})
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
  h.auth = 'unauthenticated'
  h.search = ''
  h.gameAuth = []
  h.apiFetch.mockImplementation(async () => new Response('{}', { status: 200 }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
})

describe('tarot question box', () => {
  it.each(['unauthenticated', 'authenticated', 'loading'])(
    '%s: help instead of cards, and nothing leaves the page',
    async (auth) => {
      h.auth = auth
      render(<TarotChatScreen />)
      type(HELP_EN)
      fireEvent.keyDown(box(), { key: 'Enter' })
      await waitFor(() => expect(helpWindow()).not.toBeNull())

      await closeHelp()
      expect(screen.getByRole('status').textContent).toBe(crisisMessage('en'))
      await waitFor(() => expect(document.activeElement).toBe(box()))
      expect(h.push).not.toHaveBeenCalled()
      expect(h.apiFetch).not.toHaveBeenCalled()
      expect(stored(HELP_EN)).toBe(false)
    }
  )

  it('works from the button, in Korean for a Korean question', async () => {
    render(<TarotChatScreen />)
    type(HELP_KO)
    fireEvent.click(screen.getByRole('button', { name: 'Start reading' }))
    await waitFor(() => expect(helpWindow()).not.toBeNull())
    expect(helpWindow()!.getAttribute('lang')).toBe('ko')
    expect(h.push).not.toHaveBeenCalled()
  })

  it('an ordinary question, typed or tapped, goes to the cards as before', async () => {
    render(<TarotChatScreen />)
    type(HELP_EN)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(helpWindow()).not.toBeNull())
    await closeHelp()

    type(ORDINARY)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(h.push).toHaveBeenCalledTimes(1))
    expect(h.push.mock.calls[0][0]).toContain(`question=${encodeURIComponent(ORDINARY)}`)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('a tapped suggestion goes to the cards as before', async () => {
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'Will my ex reach out again?' }))
    await waitFor(() => expect(h.push).toHaveBeenCalledTimes(1))
    expect(helpWindow()).toBeNull()
  })
})

describe('question in the address of a reading', () => {
  it.each(['unauthenticated', 'authenticated'])(
    '%s: help instead of cards and sign-in',
    async (auth) => {
      h.auth = auth
      h.search = `question=${encodeURIComponent(HELP_EN)}&autostart=1`
      render(<TarotReadingPage />)
      await waitFor(() => expect(helpWindow()).not.toBeNull())
      await closeHelp()

      expect(document.body.textContent).toContain(crisisMessage('en'))
      expect(screen.queryByTestId('cards')).toBeNull()
      expect(h.gameAuth).not.toContain(auth)
      expect(h.startReading).not.toHaveBeenCalled()
      expect(h.showLogin).not.toHaveBeenCalled()
      expect(h.requireLogin).not.toHaveBeenCalled()
      expect(h.apiFetch).not.toHaveBeenCalled()
    }
  )

  it('an ordinary question, and a reading that is opened again, show the cards', async () => {
    h.search = `question=${encodeURIComponent(ORDINARY)}`
    const first = render(<TarotReadingPage />)
    expect(await screen.findByTestId('cards')).toBeInTheDocument()
    expect(helpWindow()).toBeNull()
    first.unmount()

    h.search = `question=${encodeURIComponent(HELP_EN)}&restoreKey=r1`
    render(<TarotReadingPage />)
    expect(await screen.findByTestId('cards')).toBeInTheDocument()
    expect(helpWindow()).toBeNull()
  })
})

describe('small tarot window inside a chat', () => {
  it('help opens on top, Escape closes only the help, the question step stays', async () => {
    const onClose = vi.fn()
    render(<InlineTarotModal isOpen onClose={onClose} lang="en" profile={{}} />)
    type(HELP_EN)
    fireEvent.click(screen.getByRole('button', { name: 'Choose Manually' }))
    await waitFor(() => expect(helpWindow()).not.toBeNull())

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(helpWindow()).toBeNull())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe(crisisMessage('en'))
    await waitFor(() => expect(document.activeElement).toBe(box()))
    expect(stored(HELP_EN)).toBe(false)

    type(ORDINARY)
    fireEvent.click(screen.getByRole('button', { name: 'Choose Manually' }))
    expect(await screen.findByText('Choose a spread')).toBeInTheDocument()
  })

  it('a click in the help window does not close the tarot window behind it', async () => {
    const onClose = vi.fn()
    render(<InlineTarotModal isOpen onClose={onClose} lang="en" profile={{}} />)
    type(HELP_EN)
    fireEvent.click(screen.getByRole('button', { name: 'Choose Manually' }))
    await waitFor(() => expect(helpWindow()).not.toBeNull())
    fireEvent.click(helpWindow()!)
    await closeHelp()
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('follow-up box under a reading', () => {
  const reading = {
    spread: { title: 'Three Card', positions: [] },
    drawnCards: [],
  } as never
  const renderBox = () =>
    render(
      <FollowupChat readingResult={reading} interpretation={null} userTopic="" language="en" />
    )

  it('help before sign-in; the answer stays, the text is not kept for a reload', async () => {
    h.search = 'restoreKey=r1'
    storeReadingRestorePayload({ id: 'r1' } as never, 'r1')
    renderBox()
    type(HELP_EN)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(helpWindow()).not.toBeNull())
    await closeHelp()

    expect(h.requireLogin).not.toHaveBeenCalled()
    expect(h.apiFetch).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain(crisisMessage('en'))
    expect(box().value).toBe('')
    await waitFor(() => expect(document.activeElement).toBe(box()))
    expect(stored(HELP_EN)).toBe(false)
  })

  it('an ordinary follow-up afterwards asks for sign-in or is sent, as before', async () => {
    h.search = 'restoreKey=r1'
    storeReadingRestorePayload({ id: 'r1' } as never, 'r1')
    renderBox()
    type(HELP_EN)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(helpWindow()).not.toBeNull())
    await closeHelp()

    type(ORDINARY)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(h.requireLogin).toHaveBeenCalledTimes(1))
    expect(h.apiFetch).not.toHaveBeenCalled()

    h.requireLogin.mockReturnValueOnce(true)
    fireEvent.keyDown(box(), { key: 'Enter' })
    await waitFor(() => expect(h.apiFetch).toHaveBeenCalledTimes(1))
    expect(h.apiFetch.mock.calls[0][0]).toBe('/api/tarot/followup')
    // A reload still brings the ordinary part of the conversation back.
    expect(loadReadingRestorePayload('r1')?.followupTurns?.[0]?.content).toBe(ORDINARY)
    expect(stored(HELP_EN)).toBe(false)
  })

  it('Enter twice before the page is drawn again: one request, one question', async () => {
    h.requireLogin.mockReturnValue(true)
    renderBox()
    type(ORDINARY)
    await act(async () => {
      fireEvent.keyDown(box(), { key: 'Enter' })
      await vi.waitFor(() => expect(h.apiFetch).toHaveBeenCalled())
      fireEvent.keyDown(box(), { key: 'Enter' })
    })
    expect(h.apiFetch).toHaveBeenCalledTimes(1)
    h.requireLogin.mockReturnValue(false)
  })
})
