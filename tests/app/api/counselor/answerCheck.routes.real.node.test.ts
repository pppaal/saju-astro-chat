/**
 * Both counselors with the answer check (COUNSELOR_CHECK) in every position, from the request to the last
 * byte: the real routes, tables, gate and SSE, a faked model. What a person pays, gets back, sees, finds
 * again after a lost connection and hears on "try again" is the same with and without the check. Only
 * 'repair' may change words, and then the saved words are the shown words.
 *
 * @vitest-environment node
 */
import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const store = vi.hoisted(() => new Map<string, unknown>())
const claims = vi.hoisted(() => new Set<string>())
const h = vi.hoisted(() => ({
  stream: vi.fn(),
  rewrite: vi.fn(),
  consume: vi.fn(),
  refund: vi.fn(),
  record: vi.fn(),
}))
/** The facts of the answer being written: a real model thinks for longer than they take. */
const facts = vi.hoisted(() => ({ ready: null as Promise<unknown> | null }))
const seenFacts = vi.hoisted(
  () =>
    <A extends unknown[], T>(load: (...args: A) => Promise<T>) =>
    (...args: A) => {
      const ready = load(...args)
      facts.ready = ready
      return ready
    }
)
vi.mock('@/lib/counselor/answerGate', async (original) => {
  const real = await original<typeof import('@/lib/counselor/answerGate')>()
  return { ...real, oneAnswerFacts: seenFacts(real.oneAnswerFacts) }
})
vi.mock('@/lib/compatibility/coupleSheetStore', async (original) => {
  const real = await original<typeof import('@/lib/compatibility/coupleSheetStore')>()
  return { ...real, coupleAnswerFacts: seenFacts(real.coupleAnswerFacts) }
})
vi.mock('@/lib/llm/claude', async (original) => ({
  ...(await original<typeof import('@/lib/llm/claude')>()),
  callClaudeStream: h.stream,
  callClaude: h.rewrite,
}))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: 'user-1' } }),
}))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: () => null }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({ context: { userId: 'user-1', locale: 'en' } }),
  createAuthenticatedGuard: () => ({}),
  withApiMiddleware: (handler: (req: Request) => unknown) => handler,
}))
vi.mock('@/lib/credits/creditService', () => ({
  canUseCredits: async () => ({ allowed: true, remaining: 9 }),
  consumeCredits: h.consume,
}))
vi.mock('@/lib/credits/refundOnce', () => ({ refundCreditsOnce: h.refund }))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: (name: string) => ({
    keyFor: (req: Request) => `${name}:${req.headers.get('x-idempotency-key')}`,
    claim: async (key: string) => !claims.has(key) && !!claims.add(key),
    release: async (key: string) => void claims.delete(key),
  }),
  idemContentTag: () => '',
}))
vi.mock('@/lib/cache/redis-cache', async (original) => ({
  ...(await original<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: async (key: string) => store.get(key) ?? null,
  cacheSet: async (key: string, value: unknown) => (store.set(key, value), true),
  cacheOrCalculate: async (_key: string, calculate: () => Promise<unknown>) => calculate(),
}))
vi.mock('@/lib/counselor/ensureSessionRecord', () => ({ ensureCounselorSessionRecord: h.record }))
vi.mock('@/lib/user/displayName', async (original) => ({
  ...(await original<typeof import('@/lib/user/displayName')>()),
  getUserDisplayName: async () => null,
}))

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { POST: one } = await import('@/app/api/counselor/realtime/route')
const { POST: couple } = await import('@/app/api/compatibility/counselor/route')
const { CREDIT_COSTS } = await import('@/lib/config/creditCosts')
const { SOFT_STOP_MS } = await import('@/lib/counselor/streamLimits')

const NOW = new Date('2026-12-30T18:00:00Z')
// Made-up births.
const PLACE = { latitude: 41.8781, longitude: -87.6298 }
const JUNE = { name: 'June', birthDate: '1996-07-31', birthTime: '12:15', gender: 'female' }
const LEO = { name: 'Leo', date: '1984-08-17', time: '09:15', gender: 'male' }
const MAY = { name: 'May', date: '1986-05-02', time: '21:40', gender: 'female', relation: 'lover' }
const ROUTES = {
  one: {
    post: one,
    price: CREDIT_COSTS.counselorTurn,
    body: { ...JUNE, ...PLACE, timezone: 'America/Chicago' },
  },
  couple: {
    post: couple,
    price: CREDIT_COSTS.compatibilityTurn,
    body: { persons: [LEO, MAY].map((p) => ({ ...p, ...PLACE, timeZone: 'America/Chicago' })) },
  },
} as const
type Who = keyof typeof ROUTES
const MODES = ['off', 'count', 'repair'] as const

const RIGHT =
  'Yes, move in spring.\n\n## When\nSign on Friday, March 5, 2027, in the morning.\nRest after it.\n'
const WRONG = RIGHT.replace('Friday', 'Thursday')

const until = async (done: () => boolean) => {
  for (let i = 0; i < 500 && !done(); i++) await new Promise((next) => setTimeout(next, 10))
  expect(done()).toBe(true)
}

interface Script {
  text: string
  /** What the model says when it stops, call by call. */
  stops?: string[]
  /** The connection to the model breaks after the text. */
  breaks?: boolean
  /** Runs before the piece with this number leaves. */
  at?: Record<number, () => void>
}
const NO_TOKENS = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
/** The model of one answer: every call writes the text in small pieces. */
function model({ text, stops = ['end_turn'], breaks, at = {} }: Script) {
  let call = 0
  h.stream.mockImplementation(async (opts: { onStreamComplete?: (i: object) => void }) => {
    const stopReason = stops[Math.min(call++, stops.length - 1)]
    const pieces = text.match(/[\s\S]{1,6}/g) ?? []
    let i = 0
    return new ReadableStream<string>({
      async pull(c) {
        if (!i && process.env.COUNSELOR_CHECK !== 'off') {
          await until(() => facts.ready !== null)
          await facts.ready
        }
        at[i]?.()
        if (i < pieces.length) return c.enqueue(pieces[i++])
        if (breaks) return c.error(new Error('socket hang up'))
        opts.onStreamComplete?.({ stopReason, usage: NO_TOKENS })
        c.close()
      },
    })
  })
}

/** Asks once and gives back everything a person or their account notices. */
async function ask(who: Who, over: { turnId?: string; leaves?: boolean } = {}) {
  const { turnId = 'turn-1', leaves } = over
  facts.ready = null
  const res = await ROUTES[who].post(
    new NextRequest('http://localhost/api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-idempotency-key': 'press-1',
        'x-session-id': 'talk-1',
      },
      body: JSON.stringify({
        ...ROUTES[who].body,
        lang: 'en',
        userTimezone: 'America/Chicago',
        turnId,
        messages: [{ role: 'user', content: 'When should I sign the lease?' }],
      }),
    })
  )
  expect(res.status).toBe(200)
  let body = ''
  if (leaves) {
    const reader = res.body!.getReader()
    body = new TextDecoder().decode((await reader.read()).value)
    await reader.cancel()
    await until(() => h.record.mock.calls.length > 0)
  } else body = await res.text()
  const frames = body
    .split('\n\n')
    .filter((f) => f.startsWith('data: '))
    .map((f) => JSON.parse(f.slice(6)) as Record<string, unknown>)
  const { content: _, ...end } = frames.at(-1) ?? {}
  return {
    shown: frames.map((f) => f.content).join(''),
    end,
    replay: res.headers.get('X-Counselor-Replay'),
    // The words kept for somebody who comes back or asks again; the tables are kept under other names.
    kept: Object.fromEntries([...store].filter(([key]) => /result|cut-off/.test(key))),
    charges: h.consume.mock.calls.map(([user, , amount]) => [user, amount]),
    refunds: h.refund.mock.calls.map(([key, { amount }]) => [key, amount]),
    records: h.record.mock.calls.map(([r]) => r),
    modelCalls: h.stream.mock.calls.length,
  }
}
/** One situation in all three positions of the switch, each from a clean account. */
async function inEveryMode<T>(run: () => Promise<T>) {
  const seen = {} as Record<(typeof MODES)[number], T & { small: number }>
  for (const mode of MODES) {
    vi.stubEnv('COUNSELOR_CHECK', mode)
    vi.setSystemTime(NOW)
    claims.clear()
    for (const key of [...store.keys()]) if (/result|cut-off/.test(key)) store.delete(key)
    for (const f of Object.values(h)) f.mockClear()
    const got = await run()
    seen[mode] = { ...got, small: h.rewrite.mock.calls.length }
  }
  return seen
}
const corrects = () =>
  h.rewrite.mockImplementation(async ({ userPrompt }: { userPrompt: string }) => ({
    text: /<part>\n([\s\S]*?)\n<\/part>/.exec(userPrompt)![1].replace('Thursday', 'Friday'),
    stopReason: 'end_turn',
  }))

for (const who of ['one', 'couple'] as const)
  describeRealEphemeris(`the checked answer: ${who}`, () => {
    const { price } = ROUTES[who]
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'], now: NOW })
      // The couple route leaves the planets out in the test environment.
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('COUNSELOR_FORM', '')
      h.consume.mockResolvedValue({ success: true, remaining: 6 })
      h.refund.mockResolvedValue(true)
      h.record.mockResolvedValue(undefined)
      corrects()
      return () => {
        vi.useRealTimers()
        vi.unstubAllEnvs()
      }
    })

    it('a right answer: the same bytes, one charge, and asking again replays it', async () => {
      const seen = await inEveryMode(async () => {
        model({ text: RIGHT })
        const first = await ask(who)
        const again = await ask(who, { turnId: 'turn-2' })
        return { first, again }
      })
      const { first, again } = seen.off
      expect(first).toMatchObject({ shown: RIGHT, end: { done: true }, refunds: [] })
      expect(first.charges).toEqual([['user-1', price]])
      expect(again).toMatchObject({ shown: RIGHT, replay: '1', modelCalls: 1, refunds: [] })
      expect(again.charges).toEqual(first.charges)
      expect(Object.values(again.kept)).toEqual([RIGHT, RIGHT, RIGHT])
      expect(seen.count).toEqual(seen.off)
      expect(seen.repair).toEqual(seen.off)
    }, 60_000)

    it('a contradiction: counted only, or corrected before it is shown, saved and replayed', async () => {
      const seen = await inEveryMode(async () => {
        model({ text: WRONG })
        const first = await ask(who)
        return { first, again: await ask(who, { turnId: 'turn-2' }) }
      })
      expect(seen.off.first.shown).toBe(WRONG)
      expect(seen.count).toEqual(seen.off)
      const { first, again, small } = seen.repair
      expect(small).toBe(1)
      expect(first.shown).toBe(RIGHT)
      expect(Object.values(again.kept)).toEqual([RIGHT, RIGHT, RIGHT])
      expect(again).toMatchObject({ shown: RIGHT, replay: '1', modelCalls: 1 })
      expect(again.charges).toEqual(seen.off.again.charges)
      expect([...first.refunds, ...again.refunds]).toEqual([])
      if (who === 'one') expect(first.records[0].messages.at(-1).content).toBe(RIGHT)
    }, 60_000)

    it('rewriting fails: the words go out as they were written', async () => {
      h.rewrite.mockRejectedValue(new Error('overloaded'))
      const seen = await inEveryMode(async () => {
        model({ text: WRONG })
        return ask(who)
      })
      expect(seen.repair).toEqual({ ...seen.off, small: 1 })
      expect(seen.repair.shown).toBe(WRONG)
      expect(seen.repair.charges).toEqual([['user-1', price]])
    }, 60_000)

    it('the connection to the model breaks after some words: kept as cut off, no refund, no replay', async () => {
      const seen = await inEveryMode(async () => {
        model({ text: RIGHT, breaks: true })
        return ask(who)
      })
      expect(seen.off).toMatchObject({ shown: RIGHT, end: { incomplete: true }, refunds: [] })
      expect(Object.values(seen.off.kept)).toContainEqual({ content: RIGHT, incomplete: true })
      expect(Object.keys(seen.off.kept).some((key) => key.includes('replay'))).toBe(false)
      expect(seen.count).toEqual(seen.off)
      expect(seen.repair).toEqual(seen.off)
    }, 60_000)

    it('it breaks before the first word: one refund and nothing kept', async () => {
      const seen = await inEveryMode(async () => {
        model({ text: '', breaks: true })
        return ask(who)
      })
      expect(seen.off.shown).toBe('')
      expect(seen.off.end.error).toBeTruthy()
      expect(seen.off.refunds).toEqual([[expect.any(String), price]])
      expect(seen.off.kept).toEqual({})
      expect(seen.off.records).toEqual([])
      expect(seen.count).toEqual(seen.off)
      expect(seen.repair).toEqual(seen.off)
    }, 60_000)

    it('an empty answer is given back too', async () => {
      const seen = await inEveryMode(async () => {
        model({ text: '' })
        return ask(who)
      })
      expect(seen.off).toMatchObject({ end: { error: 'empty_response' }, kept: {} })
      expect(seen.off.refunds).toHaveLength(1)
      expect(seen.count).toEqual(seen.off)
      expect(seen.repair).toEqual(seen.off)
    }, 60_000)

    it('the answer is cut off by its length: the same end mark and the same kept words', async () => {
      const part = 'Sign on Friday, March 5, 2027. Then'
      const seen = await inEveryMode(async () => {
        model({ text: part, stops: ['max_tokens'] })
        return ask(who)
      })
      expect(seen.off.end).toMatchObject({ done: true, incomplete: true })
      expect(seen.off.shown.startsWith(part)).toBe(true)
      expect(seen.off.modelCalls).toBeGreaterThan(1)
      expect(seen.off.refunds).toEqual([])
      expect(seen.count).toEqual(seen.off)
      expect(seen.repair).toEqual(seen.off)
    }, 60_000)

    it('time is almost up: no new call, the written words go out before the stop', async () => {
      const seen = await inEveryMode(async () => {
        const late = () => vi.setSystemTime(NOW.getTime() + SOFT_STOP_MS - 5_000)
        model({ text: WRONG, at: { 3: late } })
        return ask(who)
      })
      expect(seen.repair).toEqual(seen.off)
      expect(seen.repair).toMatchObject({ shown: WRONG, small: 0, end: { done: true } })
    }, 60_000)

    it('the person leaves: the answer is finished, checked and kept, and not given back', async () => {
      const seen = await inEveryMode(async () => {
        model({ text: WRONG })
        return ask(who, { leaves: true })
      })
      expect(Object.values(seen.off.kept)).toEqual([WRONG, WRONG])
      expect(Object.values(seen.count.kept)).toEqual([WRONG, WRONG])
      expect(Object.values(seen.repair.kept)).toEqual([RIGHT, RIGHT])
      for (const mode of MODES)
        expect(seen[mode]).toMatchObject({ charges: [['user-1', price]], refunds: [] })
    }, 60_000)
  })
