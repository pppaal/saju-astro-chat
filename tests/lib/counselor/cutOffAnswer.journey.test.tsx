/**
 * What the member sees and pays when an answer does not reach its end — both
 * counselors, with the real client (stream reader, shared hook, adapters,
 * browser storage) against a small stand-in for the two routes.
 *
 * The stand-in follows the rules of src/lib/api/counselorTurn.ts: a key whose
 * answer broke off starts a new, paid try; a key whose answer is whole gives
 * the same answer again. The rules themselves are tested on the real routes in
 * tests/app/api/counselor/brokenOffAnswer.test.ts.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

const showDepleted = vi.fn()
vi.mock('@/contexts/CreditModalContext', () => ({ useCreditModal: () => ({ showDepleted }) }))
vi.mock('@/contexts/LoginModalContext', () => ({ useRequireLogin: () => () => true }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
const apiFetch = vi.fn()
vi.mock('@/lib/api', () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }))

import { useChatApi } from '@/components/destiny-map/hooks/useChatApi'
import { useCompatCounselorChat } from '@/app/compatibility/counselor/useCompatCounselorChat'
import { cutOffNote } from '@/lib/counselor/cutOffAnswer'

type Msg = {
  role: 'system' | 'user' | 'assistant'
  content: string
  id?: string
  incomplete?: boolean
  noCreditUsed?: boolean
  openTurn?: { id: string; about: string; at: number }
}
type Step =
  | 'whole'
  | 'cut'
  | 'cut-unpaid-back'
  | 'drop'
  | 'drop-then-cut'
  | 'nothing'
  | 'notice'
  | 'failed'
const FULL = 'A full answer about the year.'
const PART = 'A full ans'
const TAIL = '||FOLLOWUP||["What about spring?","What about work?"]'

/** The two routes, as far as money and frames go. */
class FakeServer {
  credits = 5
  steps: Step[] = []
  asked: string[] = []
  saved: Array<Record<string, unknown>> = []
  private turns = new Map<string, { state: 'whole' | 'broken' | 'writing'; then?: Step }>()

  fetch = async (url: string, init?: { body?: string; headers?: Record<string, string> }) => {
    if (url.includes('/result?turnId=')) return this.result(url.split('turnId=')[1])
    if (url.includes('/chat-history')) {
      this.saved.push(JSON.parse(init!.body!))
      return json(200, { success: true, session: { id: 'chat_1' } })
    }
    if (url.includes('/warm')) return json(200, {})
    return this.answer(init!.headers!['x-idempotency-key'])
  }

  /** The server goes on without the member; this is the moment it is done. */
  finishWriting() {
    for (const t of this.turns.values()) {
      if (t.state === 'writing') t.state = t.then === 'drop-then-cut' ? 'broken' : 'whole'
      if (t.state === 'broken' && t.then === 'drop-then-cut') {
        this.credits += 1
        t.then = undefined
      }
    }
  }

  private result(key: string) {
    const t = this.turns.get(key)
    if (t?.state === 'whole') return json(200, { ready: true, content: `${FULL}${TAIL}` })
    if (t?.state === 'broken') {
      return json(200, { ready: false, broken: true, content: PART, noCreditUsed: true })
    }
    return json(200, { ready: false })
  }

  private answer(key: string) {
    this.asked.push(key)
    const known = this.turns.get(key)
    if (known?.state === 'whole') return stream([{ content: `${FULL}${TAIL}` }, { done: true }])
    if (known?.state === 'writing') {
      this.finishWriting()
      return stream([{ content: `${FULL}${TAIL}` }, { done: true }])
    }
    if (this.credits < 1) return json(402, { error: 'no credits' })
    const step = this.steps.shift() ?? 'whole'
    if (step === 'failed') {
      return json(400, { error: 'counselor_failed', noCreditUsed: true })
    }
    this.credits -= 1
    if (step === 'whole') {
      this.turns.set(key, { state: 'whole' })
      return stream([{ content: `${FULL}${TAIL}` }, { done: true }])
    }
    if (step === 'drop' || step === 'drop-then-cut') {
      this.turns.set(key, { state: 'writing', then: step })
      return stream([{ content: PART }], 'connection lost')
    }
    this.turns.set(key, { state: 'broken' })
    if (step === 'cut-unpaid-back') {
      return stream([{ content: PART }, { done: true, incomplete: true }])
    }
    this.credits += 1
    if (step === 'notice') {
      return stream([{ content: 'AI server connection issue.', done: true }], undefined, {
        'X-Counselor-Fallback': '1',
        'X-Counselor-No-Answer': 'no-credit-used',
      })
    }
    return step === 'nothing'
      ? stream([{ done: true, error: 'empty_response', noCreditUsed: true }])
      : stream([{ content: PART }, { done: true, incomplete: true, noCreditUsed: true }])
  }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

function stream(frames: object[], lost?: string, headers = {}): Response {
  const encoder = new TextEncoder()
  let i = 0
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (i < frames.length) {
          const frame = { content: '', done: false, ...frames[i++] }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`))
        } else if (lost) controller.error(new Error(lost))
        else controller.close()
      },
    }),
    { headers: { 'x-session-id': 'chat_1', ...headers } }
  )
}

let server: FakeServer

/** One browser page with a counselor on it. */
interface Page {
  messages: () => Msg[]
  input: () => string
  notice: () => string | null
  send: (text: string) => Promise<void>
  tryAgain: () => Promise<void>
  leave: () => void
}

const ANNA = { name: 'Anna', birthDate: '1990-01-01', birthTime: '12:00', gender: 'female' }
const BEN = { name: 'Ben', birthDate: '1988-05-05', birthTime: '08:00', gender: 'male' }

function openOne(messages: Msg[] = [], profile: object = ANNA): Page {
  const { result, unmount } = renderHook(() => {
    const [msgs, setMessages] = React.useState<Msg[]>(messages)
    const [input, setInput] = React.useState('')
    const [notice, setNotice] = React.useState<string | null>(null)
    const sessionIdRef = React.useRef('chat_1')
    const messagesEndRef = React.useRef<HTMLDivElement | null>(null)
    const chat = useChatApi({
      sessionIdRef,
      messages: msgs,
      setMessages,
      profile,
      lang: 'en',
      cvText: '',
      autoScroll: false,
      messagesEndRef,
      setNotice,
      setInput,
    } as unknown as Parameters<typeof useChatApi>[0])
    return { msgs, input, notice, chat }
  })
  return {
    messages: () => result.current.msgs,
    input: () => result.current.input,
    notice: () => result.current.notice,
    send: (text) => act(() => result.current.chat.handleSend(text)),
    tryAgain: () => act(async () => result.current.chat.retryLastAnswer()),
    leave: unmount,
  }
}

function openTwo(messages: Msg[] = [], first: typeof ANNA = ANNA): Page {
  const person = (p: typeof ANNA) => ({
    name: p.name,
    date: p.birthDate,
    time: p.birthTime,
    city: 'Seoul',
    timeZone: 'Asia/Seoul',
  })
  const { result, unmount } = renderHook(() => {
    const [error, setError] = React.useState<string | null>(null)
    const [chatSessionId, setChatSessionId] = React.useState<string | undefined>('chat_1')
    const mountedRef = React.useRef(true)
    const [ready, setReady] = React.useState(false)
    const chat = useCompatCounselorChat({
      locale: 'en',
      isKo: false,
      persons: [person(first), person({ ...BEN, name: 'Partner' })],
      person1Saju: null,
      person2Saju: null,
      person1Astro: null,
      person2Astro: null,
      sources: { saju: true, astro: true },
      chatSessionId,
      setChatSessionId,
      chatTitle: null,
      cvText: '',
      isInitializing: !ready,
      mountedRef,
      setError,
    } as Parameters<typeof useCompatCounselorChat>[0])
    const { setMessages } = chat
    React.useEffect(() => {
      setMessages(messages as never)
      setReady(true)
    }, [setMessages])
    return { error, chat }
  })
  return {
    messages: () => result.current.chat.messages as Msg[],
    input: () => result.current.chat.input,
    notice: () => result.current.error,
    send: (text) => act(() => result.current.chat.sendMessage(text)),
    tryAgain: () => act(async () => result.current.chat.retryLastAnswer()),
    leave: unmount,
  }
}

const Q = 'How will my year go?'
const OLD: Msg[] = [
  { role: 'user', content: 'An earlier question' },
  { role: 'assistant', content: 'An earlier answer.' },
]
const shape = (msgs: Msg[]) => msgs.map((m) => `${m.role}: ${m.content}`)
const DONE = [`user: ${Q}`, `assistant: ${FULL}`]
const CUT = [`user: ${Q}`, `assistant: ${PART}`]
const last = (p: Page) => p.messages()[p.messages().length - 1]
/** What a page gets back after a reload: the fields that are kept. */
const kept = (p: Page): Msg[] => JSON.parse(JSON.stringify(p.messages()))

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  server = new FakeServer()
  apiFetch.mockImplementation(server.fetch)
  vi.stubGlobal('fetch', vi.fn(server.fetch))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe.each([
  ['the counselor for one person', openOne],
  ['the counselor for two', openTwo],
] as const)('%s', (_name, open) => {
  describe('the answer breaks off', () => {
    it('keeps the part, says that no credit was used, and offers another try', async () => {
      server.steps = ['cut']
      const page = open()
      await page.send(Q)
      expect(shape(page.messages())).toEqual(CUT)
      expect(last(page)).toMatchObject({ incomplete: true, noCreditUsed: true })
      expect(server.credits).toBe(5)
    })

    it('does not claim it while the credit is not back yet', async () => {
      server.steps = ['cut-unpaid-back']
      const page = open()
      await page.send(Q)
      expect(last(page).incomplete).toBe(true)
      expect(last(page).noCreditUsed).toBeFalsy()
    })

    it('she taps "Try again": one full answer in the place of the part, one credit', async () => {
      server.steps = ['cut', 'whole']
      const page = open(OLD)
      await page.send(Q)
      await page.tryAgain()
      await waitFor(() => expect(shape(page.messages())).toEqual([...shape(OLD), ...DONE]))
      expect(last(page).incomplete).toBeFalsy()
      expect(last(page).noCreditUsed).toBeFalsy()
      expect(server.credits).toBe(4)
    })

    it('she types the question again: the same', async () => {
      server.steps = ['cut', 'whole']
      const page = open(OLD)
      await page.send(Q)
      await page.send(Q)
      expect(shape(page.messages())).toEqual([...shape(OLD), ...DONE])
      expect(server.credits).toBe(4)
    })

    it('it breaks off again and again: the button stays, nothing is gone, then one credit', async () => {
      server.steps = ['cut', 'cut', 'cut', 'whole']
      const page = open()
      await page.send(Q)
      for (let i = 0; i < 2; i += 1) {
        await page.tryAgain()
        await waitFor(() => expect(server.asked).toHaveLength(i + 2))
        await waitFor(() => expect(last(page).incomplete).toBe(true))
        expect(shape(page.messages())).toEqual(CUT)
        expect(server.credits).toBe(5)
      }
      await page.tryAgain()
      await waitFor(() => expect(shape(page.messages())).toEqual(DONE))
      expect(server.credits).toBe(4)
    })

    it('she reloads: part, words and button are still there', async () => {
      server.steps = ['cut', 'whole']
      const first = open()
      await first.send(Q)
      const saved = kept(first)
      first.leave()
      const page = open(saved)
      await waitFor(() => expect(shape(page.messages())).toEqual(CUT))
      expect(last(page)).toMatchObject({ incomplete: true, noCreditUsed: true })
      await page.tryAgain()
      await waitFor(() => expect(shape(page.messages())).toEqual(DONE))
      expect(server.credits).toBe(4)
    })

    it('she comes back a day later on another phone: the button still works, one credit', async () => {
      server.steps = ['cut', 'whole']
      const first = open()
      await first.send(Q)
      const saved = kept(first)
      first.leave()
      window.localStorage.clear()
      const page = open(saved)
      await waitFor(() => expect(last(page)?.incomplete).toBe(true))
      await page.tryAgain()
      await waitFor(() => expect(shape(page.messages())).toEqual(DONE))
      expect(server.credits).toBe(4)
    })

    it('she leaves: nothing is gone', async () => {
      server.steps = ['cut']
      const page = open()
      await page.send(Q)
      page.leave()
      expect(server.credits).toBe(5)
    })

    it('she asks something else: the part stays, the new answer costs one credit', async () => {
      server.steps = ['cut', 'whole']
      const page = open()
      await page.send(Q)
      await page.send('And my work?')
      expect(shape(page.messages())).toEqual([...CUT, 'user: And my work?', `assistant: ${FULL}`])
      expect(new Set(server.asked).size).toBe(2)
      expect(server.credits).toBe(4)
    })
  })

  describe('another try does not come through either', () => {
    it('a fault of the server: the part and its button come back', async () => {
      server.steps = ['cut', 'failed', 'whole']
      const page = open()
      await page.send(Q)
      await page.tryAgain()
      await waitFor(() => expect(page.notice()).toMatch(/No credit was used/))
      expect(shape(page.messages())).toEqual(CUT)
      expect(last(page)).toMatchObject({ incomplete: true, noCreditUsed: true })
      await page.tryAgain()
      await waitFor(() => expect(shape(page.messages())).toEqual(DONE))
      expect(server.credits).toBe(4)
    })

    it('not one word: the same', async () => {
      server.steps = ['cut', 'nothing']
      const page = open()
      await page.send(Q)
      await page.tryAgain()
      await waitFor(() => expect(page.notice()).toMatch(/No credit was used/))
      expect(shape(page.messages())).toEqual(CUT)
      expect(last(page).incomplete).toBe(true)
      expect(server.credits).toBe(5)
    })

    it('no credit left for it: the window opens, the part and its button come back', async () => {
      server.credits = 1
      server.steps = ['cut']
      const page = open()
      await page.send(Q)
      server.credits = 0
      await page.tryAgain()
      await waitFor(() => expect(showDepleted).toHaveBeenCalled())
      expect(shape(page.messages())).toEqual(CUT)
      expect(last(page).incomplete).toBe(true)
    })
  })

  describe('it breaks before the first word', () => {
    it('gives the question back, and says that no credit was used', async () => {
      server.steps = ['nothing', 'whole']
      const page = open(OLD)
      await page.send(Q)
      expect(shape(page.messages())).toEqual(shape(OLD))
      expect(page.input()).toBe(Q)
      expect(page.notice()).toMatch(/No credit was used/)
      expect(server.credits).toBe(5)
      await page.send(Q)
      expect(shape(page.messages())).toEqual([...shape(OLD), ...DONE])
      expect(server.credits).toBe(4)
    })

    it.each(['failed', 'notice'] as const)('the same when it is told as "%s"', async (step) => {
      server.steps = [step]
      const page = open(OLD)
      await page.send(Q)
      expect(shape(page.messages())).toEqual(shape(OLD))
      expect(page.input()).toBe(Q)
      expect(page.notice()).toMatch(/No credit was used/)
    })
  })

  describe('the connection of the member drops while the server goes on', () => {
    it('the full answer takes the place of the part: one credit, one request', async () => {
      server.steps = ['drop']
      const page = open(OLD)
      await page.send(Q)
      server.finishWriting()
      await waitFor(() => expect(shape(page.messages())).toEqual([...shape(OLD), ...DONE]), {
        timeout: 6000,
      })
      expect(last(page).incomplete).toBe(false)
      expect(server.credits).toBe(4)
      expect(server.asked).toHaveLength(1)
    })

    it('she taps "Try again" at once: the same answer, one credit', async () => {
      server.steps = ['drop']
      const page = open()
      await page.send(Q)
      expect(last(page)).toMatchObject({ incomplete: true })
      expect(last(page).noCreditUsed).toBeFalsy()
      await page.tryAgain()
      await waitFor(() => expect(shape(page.messages())).toEqual(DONE))
      expect(server.credits).toBe(4)
    })

    it('she types the question again: the same answer, one credit', async () => {
      server.steps = ['drop']
      const page = open()
      await page.send(Q)
      await page.send(Q)
      expect(shape(page.messages())).toEqual(DONE)
      expect(server.credits).toBe(4)
    })

    it('she reloads before anything was saved: the question and its answer come back', async () => {
      server.steps = ['drop']
      const first = open(OLD)
      await first.send(Q)
      first.leave()
      server.finishWriting()
      const page = open(OLD)
      await waitFor(() => expect(shape(page.messages())).toEqual([...shape(OLD), ...DONE]), {
        timeout: 6000,
      })
      expect(server.credits).toBe(4)
      expect(server.asked).toHaveLength(1)
    })

    it('she reloads and only the question was saved: its answer comes', async () => {
      server.steps = ['drop']
      const first = open(OLD)
      await first.send(Q)
      first.leave()
      server.finishWriting()
      const page = open([...OLD, { role: 'user', content: Q }])
      await waitFor(() => expect(shape(page.messages())).toEqual([...shape(OLD), ...DONE]), {
        timeout: 6000,
      })
      expect(server.credits).toBe(4)
    })

    it('she comes back on another phone: the answer she paid for is there', async () => {
      server.steps = ['drop']
      const first = open(OLD)
      await first.send(Q)
      const saved = kept(first)
      first.leave()
      window.localStorage.clear()
      server.finishWriting()
      const page = open(saved)
      await waitFor(() => expect(shape(page.messages())).toEqual([...shape(OLD), ...DONE]), {
        timeout: 6000,
      })
      expect(kept(page).some((m) => m.openTurn)).toBe(false)
      expect(server.credits).toBe(4)
      expect(server.asked).toHaveLength(1)
    })

    it('she taps "Try again" on another phone: the same answer, one credit', async () => {
      server.steps = ['drop']
      const first = open(OLD)
      await first.send(Q)
      const saved = kept(first)
      first.leave()
      window.localStorage.clear()
      const page = open(saved)
      await waitFor(() => expect(page.messages()).toHaveLength(4))
      await page.tryAgain()
      await waitFor(() => expect(shape(page.messages())).toEqual([...shape(OLD), ...DONE]))
      expect(new Set(server.asked).size).toBe(1)
      expect(server.credits).toBe(4)
    })

    it('the server breaks off later: she learns it, and that no credit was used', async () => {
      server.steps = ['drop-then-cut']
      const page = open()
      await page.send(Q)
      server.finishWriting()
      await waitFor(() => expect(last(page).noCreditUsed).toBe(true), { timeout: 6000 })
      expect(shape(page.messages())).toEqual(CUT)
      expect(last(page).incomplete).toBe(true)
      expect(server.credits).toBe(5)
    })
  })

  describe('an old key is only used for the same turn', () => {
    it('the same question after a full answer is a new question', async () => {
      const page = open()
      await page.send(Q)
      await page.send(Q)
      expect(new Set(server.asked).size).toBe(2)
      expect(server.credits).toBe(3)
      expect(page.messages()).toHaveLength(4)
    })

    it('the same question about somebody else is a new question', async () => {
      server.steps = ['drop']
      const first = open()
      await first.send(Q)
      first.leave()
      const page = open([], BEN)
      await page.send(Q)
      expect(new Set(server.asked).size).toBe(2)
    })

    it('the browser keeps no birthday next to the open question', async () => {
      server.steps = ['drop']
      const page = open()
      await page.send(Q)
      const stored = Object.keys(window.localStorage)
        .filter((k) => k.includes('pendingTurn'))
        .map((k) => window.localStorage.getItem(k))
      expect(stored).toHaveLength(1)
      expect(stored[0]).not.toContain('1990')
      expect(stored[0]).not.toContain('Anna')
    })
  })
})

describe('what the counselor for two keeps in the list of chats', () => {
  it('the part with its marks, then the full answer', async () => {
    server.steps = ['cut', 'whole']
    const page = openTwo()
    await page.send(Q)
    await page.tryAgain()
    await waitFor(() => expect(server.saved).toHaveLength(2))
    expect(server.saved[0]).toMatchObject({
      userMessage: Q,
      assistantMessage: PART,
      incomplete: true,
      noCreditUsed: true,
    })
    expect(server.saved[1]).toMatchObject({ userMessage: Q, assistantMessage: FULL })
    expect(server.saved[1].incomplete).toBeUndefined()
  })
})

describe('what the counselor for two keeps of a lost connection', () => {
  it('the open question with the part, then the full answer in its place', async () => {
    server.steps = ['drop']
    const page = openTwo()
    await page.send(Q)
    server.finishWriting()
    await waitFor(() => expect(server.saved).toHaveLength(2), { timeout: 6000 })
    expect(server.saved[0]).toMatchObject({
      userMessage: Q,
      assistantMessage: PART,
      incomplete: true,
      openTurn: { id: server.asked[0] },
    })
    expect(server.saved[0].noCreditUsed).toBeUndefined()
    expect(server.saved[1]).toMatchObject({ userMessage: Q, assistantMessage: FULL })
    expect(server.saved[1].openTurn).toBeUndefined()
  })
})

describe('the words below a cut-off answer', () => {
  it('ask to try again only together with what it costs', () => {
    expect(cutOffNote('en', { content: 'x', noCreditUsed: true })).toEqual({
      note: 'This answer was cut off. No credit was used.',
      button: 'Try again',
    })
    expect(cutOffNote('en', { content: 'x' }).note).toBe(
      'This answer was cut off. You only pay for a full answer.'
    )
    expect(cutOffNote('en', { content: '', noCreditUsed: true }).note).toBe(
      'This answer did not come through. No credit was used.'
    )
    expect(cutOffNote('ko', { content: 'x', noCreditUsed: true })).toEqual({
      note: '답변이 끊겼어요. 크레딧은 쓰지 않았어요.',
      button: '다시 시도',
    })
  })
})
