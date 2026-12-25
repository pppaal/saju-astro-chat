// @vitest-environment happy-dom
//
// An answer that stops in the middle, seen from the page: the visitor has paid, so "Try again" must
// stay until a whole answer is there, go out with the key of the paid question, and never lose the
// part that did arrive. The real hooks of both chats against a small stand-in for our server.

import { useEffect, useRef, useState } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn(), debug: vi.fn(), warn: vi.fn() },
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/contexts/CreditModalContext', () => ({ useCreditModal: () => ({ showDepleted }) }))
vi.mock('@/contexts/LoginModalContext', () => ({ useRequireLogin: () => () => true }))
vi.mock('@/lib/api', () => ({ apiFetch: (url: string, init?: RequestInit) => server(url, init) }))

import { useChatApi } from '@/components/destiny-map/hooks/useChatApi'
import { useCompatCounselorChat } from '@/app/compatibility/counselor/useCompatCounselorChat'

const QUESTION = 'Should I take the new job?'
const PART =
  'The next years.\n\n| Year | Good for |\n|---|---|\n| 2027 | Move in autumn |\n| 2028 | Lea'
const TEXT = 'The next years.\n\nTake it in spring.'
const NEXT = '||FOLLOWUP||["When exactly?","What about pay?"]'

type Answer = 'length' | 'provider' | 'whole' | 'nothing' | 'refused' | 'lost'
const showDepleted = vi.fn()
let plan: Answer[]
let asked: { key: string; turnId: string }[]
let kept: Record<string, object>
let saved: Array<Record<string, unknown>>

const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function server(url: string, init: RequestInit = {}): Promise<Response> {
  if (url.includes('/result?turnId=')) {
    return json(kept[decodeURIComponent(url.split('turnId=')[1])] ?? { ready: false })
  }
  if (url === '/api/counselor/chat-history') {
    saved.push(JSON.parse(String(init.body)))
    return json({ success: true, session: { id: 'chat-1' } })
  }
  const isQuestion = /\/api\/(counselor\/realtime|compatibility\/counselor)$/.test(url)
  if (!isQuestion) return json({})
  const { turnId } = JSON.parse(String(init.body)) as { turnId: string }
  asked.push({ key: (init.headers as Record<string, string>)['x-idempotency-key'], turnId })
  const answer = plan.shift()
  if (answer === 'refused') return json({ error: 'insufficient_credits' }, 402)
  const cut = answer === 'length' || answer === 'provider'
  if (cut) kept[turnId] = { ready: true, content: PART, incomplete: true }
  if (answer === 'whole' || answer === 'lost') kept[turnId] = { ready: true, content: TEXT + NEXT }
  const text = { length: PART, provider: PART, whole: TEXT + NEXT, nothing: '', lost: 'The ne' }
  const last = {
    length: { content: '', done: true, incomplete: true },
    provider: { content: '', done: true, error: 'overloaded_error' },
    nothing: { content: '', done: true, error: 'overloaded_error' },
    whole: { content: '', done: true },
    lost: null,
  }
  const frames = [{ content: text[answer!], done: false }, last[answer!]].filter(Boolean)
  return new Response(frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream', 'x-session-id': 'chat-1' },
  })
}

const born = { gender: 'female', city: 'Chicago', latitude: 41.88, longitude: -87.63 }
const profile = { name: 'June', birthDate: '1996-07-31', birthTime: '12:15', ...born }
const persons = [
  { name: 'June', date: '1996-07-31', time: '12:15', ...born, timeZone: 'America/Chicago' },
  { name: 'Rob', date: '1994-02-11', time: '08:40', ...born, gender: 'male', relation: 'lover' },
]

type Message = { role: string; content: string; incomplete?: boolean }

function useOnePerson(earlier: Message[]) {
  const [messages, setMessages] = useState<never[]>(earlier as never[])
  const [input, setInput] = useState('')
  const chat = useChatApi({
    sessionIdRef: useRef('chat-1'),
    messages,
    setMessages,
    profile,
    lang: 'en',
    cvText: '',
    autoScroll: false,
    messagesEndRef: useRef(null),
    setInput,
    setNotice: vi.fn(),
    onSaveMessage: vi.fn(),
  } as never)
  return { ...chat, messages: messages as Message[], input, ask: chat.handleSend }
}

const NOBODY: never[] = []
function useCouple(earlier: Message[]) {
  const [chatSessionId, setChatSessionId] = useState<string | undefined>()
  const chat = useCompatCounselorChat({
    locale: 'en',
    isKo: false,
    persons,
    person1Saju: null,
    person2Saju: null,
    person1Astro: null,
    person2Astro: null,
    sources: { saju: true, astro: true },
    chatSessionId,
    setChatSessionId,
    chatTitle: null,
    cvText: '',
    isInitializing: false,
    mountedRef: useRef(true),
    setError: vi.fn(),
  } as never)
  const { setMessages } = chat
  useEffect(() => {
    if (earlier !== NOBODY) setMessages(earlier as never)
  }, [earlier, setMessages])
  return { ...chat, messages: chat.messages as Message[], ask: chat.sendMessage }
}

const CHATS = [
  ['one person', useOnePerson],
  ['couple', useCouple],
] as const

describe.each(CHATS)('%s: an answer that stops early', (name, useChat) => {
  const open = (earlier: Message[] = NOBODY) => {
    const { result } = renderHook(() => useChat(earlier))
    const last = () => result.current.messages.at(-1)!
    return {
      now: () => result.current,
      last,
      /** What Thread looks at to show "Try again". */
      canTryAgain: () => !!last()?.incomplete && !result.current.pickingUp,
      ask: () => act(async () => void (await result.current.ask(QUESTION))),
      tryAgain: () => act(async () => result.current.retryLastAnswer()),
    }
  }
  const settled = (chat: ReturnType<typeof open>) =>
    waitFor(() => {
      expect(chat.now().loading).toBe(false)
      expect(chat.now().pickingUp).toBe(false)
    })
  const questions = (chat: ReturnType<typeof open>) =>
    chat.now().messages.filter((m) => m.content === QUESTION).length

  beforeEach(() => {
    plan = []
    asked = []
    kept = {}
    saved = []
    showDepleted.mockClear()
    localStorage.clear()
    sessionStorage.clear()
    vi.stubGlobal('fetch', server)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it.each(['length', 'provider'] as const)(
    'stopped by %s: "Try again" stays and brings the whole answer with the same key',
    async (reason) => {
      plan = [reason, 'whole']
      const chat = open()
      await chat.ask()
      await settled(chat)
      expect(chat.last().content).toContain('| 2028 | Lea')
      expect(chat.canTryAgain()).toBe(true)

      await chat.tryAgain()
      await settled(chat)
      expect(chat.last().content).toContain('Take it in spring.')
      expect(chat.canTryAgain()).toBe(false)
      expect(questions(chat)).toBe(1)
      expect(asked).toHaveLength(2)
      expect(asked[1].key).toBe(asked[0].key)
      // A new try has its own place to come back to, or a lost connection would find the old part.
      expect(asked[1].turnId).not.toBe(asked[0].turnId)
    }
  )

  it('the connection is lost while the second try is written: the new answer comes, not the old part', async () => {
    plan = ['length', 'lost']
    const chat = open()
    await chat.ask()
    await settled(chat)
    await chat.tryAgain()
    await settled(chat)
    expect(chat.last().content).toContain('Take it in spring.')
    expect(chat.canTryAgain()).toBe(false)
  })

  it.each(['nothing', 'refused'] as const)(
    'the second try brings nothing (%s): the paid part is still there, and so is "Try again"',
    async (failure) => {
      plan = ['length', failure, 'whole']
      const chat = open()
      await chat.ask()
      await settled(chat)
      await chat.tryAgain()
      await settled(chat)
      expect(chat.last().content).toContain('| 2028 | Lea')
      expect(questions(chat)).toBe(1)
      expect(chat.canTryAgain()).toBe(true)

      await chat.tryAgain()
      await settled(chat)
      expect(chat.last().content).toContain('Take it in spring.')
      expect(new Set(asked.map((a) => a.key)).size).toBe(1)
    }
  )

  it('after a reload the saved conversation still offers "Try again" with the same key', async () => {
    plan = ['length', 'whole']
    const before = open()
    await before.ask()
    await settled(before)
    const conversation = before.now().messages.map(({ role, content }) => ({ role, content }))
    cleanup()

    const chat = open(conversation)
    await waitFor(() => expect(chat.canTryAgain()).toBe(true))
    await chat.tryAgain()
    await settled(chat)
    expect(chat.last().content).toContain('Take it in spring.')
    expect(asked[1].key).toBe(asked[0].key)
  })

  it('hours later the server has forgotten the question: it goes back to the box instead of costing again', async () => {
    plan = ['length', 'whole']
    const chat = open()
    await chat.ask()
    await settled(chat)
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5.5 * 60 * 60 * 1000)
    await chat.tryAgain()
    vi.mocked(Date.now).mockRestore()
    expect(asked).toHaveLength(1)
    expect(chat.now().input).toBe(QUESTION)
    expect(chat.last().content).toContain('| 2028 | Lea')
    expect(chat.canTryAgain()).toBe(false)
  })

  it('no answer at all on the first try: the question goes back to the box', async () => {
    plan = ['nothing']
    const chat = open()
    await chat.ask()
    await settled(chat)
    expect(chat.now().input).toBe(QUESTION)
    expect(questions(chat)).toBe(0)
  })

  it('a whole answer is not marked, and the next question has its own key', async () => {
    plan = ['whole', 'whole']
    const chat = open()
    await chat.ask()
    await settled(chat)
    expect(chat.canTryAgain()).toBe(false)
    await chat.ask()
    await settled(chat)
    expect(asked[1].key).not.toBe(asked[0].key)
  })

  if (name === 'couple') {
    it('saves the part as a part, so that the whole answer can take its place', async () => {
      plan = ['length', 'whole']
      const chat = open()
      await chat.ask()
      await settled(chat)
      expect(saved).toHaveLength(1)
      expect(saved[0]).toMatchObject({ userMessage: QUESTION, cut: true })
      await chat.tryAgain()
      await settled(chat)
      expect(saved).toHaveLength(2)
      expect(saved[1]).toMatchObject({ userMessage: QUESTION, sessionId: 'chat-1' })
      expect(saved[1].assistantMessage).toContain('Take it in spring.')
      expect(saved[1]).not.toHaveProperty('cut')
    })
  }
})
