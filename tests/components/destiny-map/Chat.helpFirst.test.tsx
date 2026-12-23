/**
 * Destiny counselor chat — the help lines come before everything else.
 *
 * Chat, its send hook and the help window are real here; only the network, the session and the
 * neighbours that load data are stand-ins.
 */
import React from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const h = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  auth: 'unauthenticated' as 'authenticated' | 'unauthenticated' | 'loading',
}))
vi.mock('@/lib/api', () => ({ apiFetch: h.apiFetch }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: h.auth, data: null, update: vi.fn() }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key }),
}))
vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({ showDepleted: vi.fn() }),
}))
vi.mock('@/components/counselor/LastFreeQuestionNotice', () => ({
  default: ({ answerCount }: { answerCount: number }) => (
    <span data-testid="answer-count">{answerCount}</span>
  ),
}))

import Chat from '@/components/destiny-map/Chat'
import { crisisMessage } from '@/lib/safety/crisis'
import { HELP_EN, HELP_KO, ORDINARY, stored } from '../../lib/safety/helpFirst.fixtures'

const WITH_BIRTHDAY = {
  name: 'Alex',
  birthDate: '1990-05-15',
  birthTime: '14:30',
  gender: 'female' as const,
}
const NO_BIRTHDAY = { name: 'Alex', birthDate: '', birthTime: '' }

let blocked: ReturnType<typeof vi.fn>

function renderChat(props: Partial<React.ComponentProps<typeof Chat>> = {}) {
  return render(
    <Chat
      lang="en"
      profile={WITH_BIRTHDAY}
      autoSendSeed
      seedEvent="counselor:seed"
      onSendBlocked={blocked as never}
      {...props}
    />
  )
}

const box = () => screen.getByRole('textbox') as HTMLTextAreaElement
const type = (text: string) => fireEvent.change(box(), { target: { value: text } })
const pressEnter = () => fireEvent.keyDown(box(), { key: 'Enter' })
const messagesSent = () =>
  h.apiFetch.mock.calls.filter(([url]) => String(url).includes('/counselor/realtime'))
const autoSaves = () =>
  vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('/session/save'))
const inConversation = (text: string) =>
  (screen.getByRole('log').textContent ?? '').replace(/\s+/g, ' ').includes(text)

/** The counselor route's own help answer: a complete text, no charge, no follow-up marker. */
function serverHelpAnswer(text: string) {
  const body = `data: ${JSON.stringify({ content: text, done: true })}\n\ndata: [DONE]\n\n`
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream', 'X-Counselor-Fallback': '1' },
  })
}

beforeAll(async () => {
  // The list is a separate download in the browser; have it here before the clock of a test runs.
  await import('@/lib/safety/crisis')
})

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  h.auth = 'unauthenticated'
  h.apiFetch.mockReset()
  h.apiFetch.mockImplementation(async () => new Response('{}', { status: 401 }))
  // What the page does today for a guest or somebody without a birthday: open its window and stop.
  blocked = vi.fn(() => true)
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{"sessions":[]}', { status: 200 }))
  )
})

describe('somebody who cannot be answered yet', () => {
  const people = [
    { who: 'guest with a birthday', auth: 'unauthenticated', profile: WITH_BIRTHDAY },
    { who: 'guest without a birthday', auth: 'unauthenticated', profile: NO_BIRTHDAY },
    { who: 'member without a birthday', auth: 'authenticated', profile: NO_BIRTHDAY },
    { who: 'sign-in still being checked', auth: 'loading', profile: WITH_BIRTHDAY },
  ] as const

  it.each(people)('$who: help at once, nothing asked, sent or saved', async (person) => {
    h.auth = person.auth
    renderChat({ profile: person.profile })
    type(HELP_EN)
    pressEnter()

    const dialog = await screen.findByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(blocked).not.toHaveBeenCalled()
    expect(messagesSent()).toHaveLength(0)

    // The answer stays in the conversation, in the words of the server.
    expect(inConversation(crisisMessage('en'))).toBe(true)
    fireEvent.click(within(dialog).getAllByRole('button').at(-1)!)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(inConversation(crisisMessage('en'))).toBe(true)
    await waitFor(() => expect(document.activeElement).toBe(box()))
    expect(box().value).toBe('')

    expect(stored(HELP_EN)).toBe(false)
    expect(screen.getByTestId('answer-count').textContent).toBe('0')
  })

  it('the conversation is not posted to the server two seconds later or on leaving', async () => {
    const { unmount } = renderChat()
    type(HELP_EN)
    pressEnter()
    await screen.findByRole('dialog')
    await act(() => new Promise((r) => setTimeout(r, 2300)))
    unmount()
    expect(autoSaves()).toHaveLength(0)
  })

  it('works from the send button and from a question that arrives with the page', async () => {
    const first = renderChat()
    type(HELP_EN)
    fireEvent.click(screen.getByRole('button', { name: /send/i }))
    await screen.findByRole('dialog')
    expect(blocked).not.toHaveBeenCalled()
    first.unmount()

    renderChat()
    act(() => {
      window.dispatchEvent(new CustomEvent('counselor:seed', { detail: { text: HELP_EN } }))
    })
    await screen.findByRole('dialog')
    expect(blocked).not.toHaveBeenCalled()
    expect(messagesSent()).toHaveLength(0)
    // The text must not stay behind in the box: the next Enter would send it again.
    await waitFor(() => expect(box().value).toBe(''))
  })

  it('a Korean message gets Korean help on the English site', async () => {
    renderChat()
    type(HELP_KO)
    pressEnter()
    await screen.findByRole('dialog')
    expect(inConversation(crisisMessage('ko'))).toBe(true)
    expect(blocked).not.toHaveBeenCalled()
  })

  it('an ordinary question afterwards goes today’s way', async () => {
    renderChat()
    type(HELP_EN)
    pressEnter()
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getAllByRole('button').at(-1)!)

    type(ORDINARY)
    pressEnter()
    await waitFor(() => expect(blocked).toHaveBeenCalledTimes(1))
    expect(blocked).toHaveBeenCalledWith(ORDINARY)
    expect(screen.queryByRole('dialog')).toBeNull()
    // Blocked, so the question stays in the box, as before.
    expect(box().value).toBe(ORDINARY)
    expect(messagesSent()).toHaveLength(0)
  })
})

describe('a member with a birthday', () => {
  beforeEach(() => {
    h.auth = 'authenticated'
    blocked = vi.fn(() => false)
    h.apiFetch.mockImplementation(async (url: string) =>
      url.includes('/counselor/realtime')
        ? serverHelpAnswer(crisisMessage('en'))
        : new Response('{}', { status: 200 })
    )
  })

  it('sees the window at once and the server answers, as today', async () => {
    renderChat()
    type(HELP_EN)
    pressEnter()
    await screen.findByRole('dialog')
    await waitFor(() => expect(messagesSent()).toHaveLength(1))
    await waitFor(() => expect(inConversation(crisisMessage('en'))).toBe(true))
    // The answer is there once: no second copy from the browser.
    expect((screen.getByRole('log').textContent ?? '').split('988').length - 1).toBe(
      crisisMessage('en').split('988').length - 1
    )
    expect(stored(HELP_EN)).toBe(false)
  })

  it('sends an ordinary question without a window', async () => {
    renderChat()
    type(ORDINARY)
    pressEnter()
    await waitFor(() => expect(messagesSent()).toHaveLength(1))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(box().value).toBe('')
  })
})
