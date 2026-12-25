/**
 * The cards inside a chat: question, number of cards, reading, and back to the chat with it. The
 * reading comes in as it does from the server, word by word, and nothing is asked for twice.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ apiFetch: vi.fn(), depleted: vi.fn() }))
vi.mock('@/lib/api', async (original) => ({ ...(await original<object>()), apiFetch: h.apiFetch }))
vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({ showDepleted: h.depleted }),
}))
vi.mock(
  '@/app/tarot/[categoryName]/[spreadId]/components/stages/ResultsStage/FollowupChat',
  () => ({ FollowupChat: () => <p>follow-up</p> })
)

import InlineTarotModal from '@/components/destiny-map/InlineTarotModal'
import tarotDeck from '@/lib/tarot/data'
import { axe } from '../../a11y/axe-helper'

const [FOOL, MAGICIAN] = tarotDeck
const DRAWN = [
  { card: FOOL, isReversed: false },
  { card: MAGICIAN, isReversed: true },
]
const READING = {
  overall: 'Go, but keep the old key for a while.',
  cards: [
    { position: 'You now', interpretation: 'You are ready to leave.' },
    { position: 'The new job', interpretation: 'It promises more than it says.' },
  ],
  advice: 'Ask one more question before you sign.',
}

/** The answer of the server, which the test feeds piece by piece. */
function stream() {
  let send!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({ start: (control) => void (send = control) })
  const say = (content: string) =>
    send.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ content })}\n\n`))
  return { response: () => new Response(body), say, end: () => send.close() }
}
let interpret: () => Response | Promise<Response>
const asked = (path: string) => h.apiFetch.mock.calls.filter(([url]) => url === path)

const onClose = vi.fn()
const onComplete = vi.fn()
const open = () =>
  render(
    <InlineTarotModal
      isOpen
      onClose={onClose}
      onComplete={onComplete}
      lang="en"
      profile={{}}
      initialConcern="Should I take the new job?"
      origin="destiny"
    />
  )
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
async function drawTwo() {
  open()
  press('Choose how many cards')
  const cards = await screen.findByRole('dialog', { name: 'How many cards?' })
  fireEvent.click(within(cards).getByRole('radio', { name: /^2-Card Reading/ }))
  press('Draw my cards')
  return screen.findByRole('dialog', { name: 'What your cards say' })
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  window.sessionStorage.clear()
  h.apiFetch.mockImplementation(async (url: string) => {
    if (url === '/api/tarot') return Response.json({ drawnCards: DRAWN, drawNonce: 'n1' })
    if (url === '/api/tarot/interpret-stream') return interpret()
    if (url === '/api/tarot/save') return Response.json({ readingId: 'r1' })
    return Response.json({}, { status: 404 })
  })
})
afterEach(cleanup)

describe('the cards inside a chat', () => {
  it('says what each number of cards costs, and starts with the smallest', async () => {
    open()
    expect(screen.getByLabelText('Your question')).toHaveValue('Should I take the new job?')
    press('Choose how many cards')
    const cards = await screen.findByRole('dialog', { name: 'How many cards?' })
    expect(cards).toHaveTextContent('Should I take the new job?')
    const rows = within(cards).getAllByRole('radio')
    expect(rows).toHaveLength(5)
    expect(rows[0]).toBeChecked()
    for (const row of rows) expect(row.closest('label')).toHaveTextContent(/\d credits?\./)
    expect(screen.getByRole('button', { name: 'Draw my card' })).toBeEnabled()
    expect(h.apiFetch).not.toHaveBeenCalled()
    expect((await axe(document.body)).violations).toEqual([])
  })

  it('the cards lie there at once, the reading follows, and it goes back to the chat', async () => {
    const server = stream()
    interpret = server.response
    const window_ = await drawTwo()
    expect(window_).toHaveTextContent('The Fool')
    expect(window_).toHaveTextContent('Reversed')
    expect(screen.getByRole('status')).toHaveTextContent('The AI is reading all your cards')
    // What a card usually means is not called the answer to the question.
    expect(within(window_).getAllByText('The AI is on this card now')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Go on with the chat' })).toBeDisabled()

    await act(async () => server.say(JSON.stringify(READING).slice(0, 40)))
    await waitFor(() => expect(window_).toHaveTextContent('Go, but keep the'))
    expect(screen.queryByRole('status')).toBeNull()

    await act(async () => {
      server.say(JSON.stringify(READING).slice(40))
      server.end()
    })
    expect(await within(window_).findByText('follow-up')).toBeInTheDocument()
    expect(window_).toHaveTextContent('It promises more than it says.')
    expect(window_).toHaveTextContent('Ask one more question before you sign.')
    expect(window_).toHaveTextContent('You now')
    expect(window_.textContent).not.toMatch(/(?![©®™])\p{Extended_Pictographic}/u)
    expect((await axe(document.body)).violations).toEqual([])

    press('Go on with the chat')
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Should I take the new job?',
        spreadTitle: '2-Card Reading',
        overallMessage: READING.overall,
        guidance: READING.advice,
      })
    )
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(asked('/api/tarot')).toHaveLength(1)
    expect(asked('/api/tarot/interpret-stream')).toHaveLength(1)
  })

  it('a reading that broke off says so and can be tried again with the same cards', async () => {
    interpret = () => new Response('{}', { status: 500 })
    const window_ = await drawTwo()
    const problem = await within(window_).findByRole('alert')
    expect(problem).toHaveTextContent('We couldn’t load the reading')
    expect(window_).toHaveTextContent('What it usually means')
    expect(within(window_).queryByText('follow-up')).toBeNull()
    expect(screen.getByRole('button', { name: 'Go on with the chat' })).toBeEnabled()

    const server = stream()
    interpret = server.response
    press('Try again')
    expect(await screen.findByRole('status')).toHaveTextContent('The AI is reading all your cards')
    await act(async () => {
      server.say(JSON.stringify(READING))
      server.end()
    })
    await waitFor(() => expect(window_).toHaveTextContent(READING.overall))
    expect(within(window_).queryByRole('alert')).toBeNull()
    expect(asked('/api/tarot')).toHaveLength(1)
    const [first, second] = asked('/api/tarot/interpret-stream').map(([, init]) =>
      JSON.parse(init.body as string)
    )
    expect(second.cards).toEqual(first.cards)
    expect(second.drawNonce).toBe('n1')
  })

  it('Escape closes it, and closing stops a reading that is still being written', async () => {
    const server = stream()
    interpret = server.response
    await drawTwo()
    const { signal } = asked('/api/tarot/interpret-stream')[0][1] as { signal: AbortSignal }
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(signal.aborted).toBe(false)
    cleanup()
    expect(signal.aborted).toBe(true)
  })
})
