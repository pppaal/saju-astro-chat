// What an answer costs, for the counselor for one person and the one for two:
// one credit for one full answer, nothing for an answer that breaks off,
// whatever the customer does next. Real route, SSE, idempotency, credit and
// refund code over a database in memory; only the AI service is played.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { memoryDb, memoryPrisma, resetMemoryDb, seedMember } from '../../../helpers/memoryDb'
import { answerStream, readAnswer, type AnswerStep } from '../../../helpers/fakeAnswerStream'

const redis = new Map<string, unknown>()
let redisDown = false
// A new made-up member per test: the routes keep the claims of their members in memory.
let member = 'member-0'
let members = 0

vi.mock('@/lib/db/prisma', () => ({ prisma: memoryPrisma, Prisma: {} }))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: member } }),
}))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: () => null }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/destiny/counselorContextCache', () => ({
  ensureCounselorContext: async () => ({ stableContext: 'facts', dailyContext: 'today' }),
  buildCounselorYearDetail: async () => '',
  buildCounselorMonthDays: async () => '',
}))
vi.mock('@/lib/compatibility/compatCounselorContext', () => ({
  buildCompatCounselorContext: async () => ({ cachedUserContext: 'facts', unavailable: undefined }),
  buildCompatCoupleYearDetail: async () => '',
  buildCompatCoupleMonthDays: async () => '',
}))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({
    context: { userId: member, locale: 'en', ip: '10.0.0.1' },
  }),
  createAuthenticatedGuard: (o: unknown) => o,
  withApiMiddleware: (h: (req: unknown, ctx: unknown) => unknown) => (req: unknown) =>
    h(req, { userId: member, locale: 'en' }),
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: async (k: string) => (redisDown ? null : (redis.get(k) ?? null)),
  cacheSet: async (k: string, v: unknown) => {
    if (redisDown) return false
    redis.set(k, v)
    return true
  },
  CACHE_TTL: { MEDIUM: 3600 },
}))
vi.mock('@/lib/user/displayName', () => ({
  sanitizeDisplayName: () => 'Sam',
  getUserDisplayName: async () => 'Sam',
}))
vi.mock('@/lib/counselor/sessionTombstone', () => ({
  isCounselorSessionDeleted: async () => false,
}))

const MINUTE = 60_000
const TEN_WORDS = 'Spring suits the move better than winter does, because the'
const WHOLE =
  'Spring suits the move better than winter does, because the money line rises in April. ' +
  'Ask for the offer in writing first.\n||FOLLOWUP||["What about May?","Should I wait?"]'

let plays: AnswerStep[][] = []
let asked = 0
const play = (...answers: AnswerStep[][]) => {
  plays = answers
}
const full = (text = WHOLE): AnswerStep[] => [{ text }, { stop: 'end_turn' }]
/** The text in even pieces, one every five seconds. */
const slowly = (text: string, pieces: number): AnswerStep[] =>
  Array.from({ length: pieces }, (_, i) => [
    { text: text.slice((i * text.length) / pieces, ((i + 1) * text.length) / pieces) },
    { wait: 5_000 },
  ]).flat()
const brokenOff = (text = TEN_WORDS): AnswerStep[] => [{ text }, { error: 'overloaded_error' }]

interface Ask {
  key?: string | null
  question?: string
}
const person = { latitude: 41.88, longitude: -87.63, timeZone: 'America/Chicago' }
const COUNSELORS = [
  {
    name: 'for one person',
    path: 'counselor/realtime',
    body: { birthDate: '1990-05-15', birthTime: '08:30' },
    load: () => import('@/app/api/counselor/realtime/route'),
    loadResult: () => import('@/app/api/counselor/realtime/result/route'),
  },
  {
    name: 'for two',
    path: 'compatibility/counselor',
    body: {
      persons: [
        { name: 'Sam', date: '1990-05-15', time: '08:30', ...person },
        { name: 'Alex', date: '1992-02-10', time: '21:10', relation: 'lover', ...person },
      ],
    },
    load: () => import('@/app/api/compatibility/counselor/route'),
    loadResult: () => import('@/app/api/compatibility/counselor/result/route'),
  },
] as const

const credits = () => memoryDb().t.userCredits[0].bonusCredits as number
const lotCredits = () => memoryDb().t.bonusCreditPurchase[0].remaining as number
const ledger = () =>
  (memoryDb().t.creditTransaction ?? []).map(
    (r) => `${r.type} ${r.amount > 0 ? '+' : ''}${r.amount}`
  )

/** Moves every stored row and record into the past, as if the time had gone by. */
const letTimePass = (ms: number) => {
  for (const rows of Object.values(memoryDb().t)) {
    for (const row of rows) {
      if (row.createdAt instanceof Date) row.createdAt = new Date(row.createdAt.getTime() - ms)
    }
  }
  for (const [k, v] of redis) {
    if (v && typeof v === 'object' && typeof (v as { at?: unknown }).at === 'number') {
      redis.set(k, { ...v, at: (v as { at: number }).at - ms })
    }
  }
}

describe.each(COUNSELORS)('an answer that breaks off, counselor $name', (counselor) => {
  const post = async ({ key = 'turn-1', question = 'Should I take the new job?' }: Ask = {}) => {
    const { POST } = await counselor.load()
    return POST(
      new NextRequest(`http://localhost/api/${counselor.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': 'chat-1',
          ...(key ? { 'x-idempotency-key': key } : {}),
        },
        body: JSON.stringify({
          ...counselor.body,
          lang: 'en',
          messages: [{ role: 'user', content: question }],
          ...(key ? { turnId: key } : {}),
        }),
      })
    )
  }
  const ask = async (a: Ask = {}) => readAnswer(await post(a))
  const comeBack = async (key = 'turn-1') => {
    const { GET } = await counselor.loadResult()
    const res = (await GET(
      new NextRequest(`http://localhost/api/${counselor.path}/result?turnId=${key}`)
    )) as Response
    return res.json()
  }

  beforeAll(async () => {
    await counselor.load()
    await counselor.loadResult()
  }, 120_000)
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'made-up'
    redis.clear()
    redisDown = false
    asked = 0
    plays = []
    members += 1
    member = `member-${members}`
    resetMemoryDb()
    seedMember(member, 30)
    vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
      const steps = plays[asked] ?? plays[plays.length - 1]
      asked += 1
      return answerStream(steps, init?.signal)
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  describe('the answer arrives', () => {
    it('costs one credit and is not called cut off', async () => {
      play(full())
      const answer = await ask()
      expect(answer.text).toBe(WHOLE)
      expect(answer.last).toMatchObject({ done: true })
      expect(answer.last?.incomplete).toBeUndefined()
      expect(credits()).toBe(29)
      expect(ledger()).toEqual(['CONSUME -1'])
    })

    it('costs one credit when the customer loses the connection and comes back', async () => {
      play([
        { text: TEN_WORDS },
        { wait: 30 },
        { text: WHOLE.slice(TEN_WORDS.length) },
        { stop: 'end_turn' },
      ])
      const reader = (await post()).body!.getReader()
      await reader.read()
      await reader.cancel()
      await vi.waitFor(async () =>
        expect(await comeBack()).toEqual({ ready: true, content: WHOLE })
      )
      expect(credits()).toBe(29)

      const again = await ask()
      expect(again.text).toBe(WHOLE)
      expect(asked).toBe(1)
      expect(credits()).toBe(29)
    })

    it('stays readable without a credit left', async () => {
      resetMemoryDb()
      seedMember(member, 1)
      play(full())
      await ask()
      expect(credits()).toBe(0)
      expect((await ask()).text).toBe(WHOLE)
      expect(credits()).toBe(0)
    })

    it('is one answer for one credit when the same request arrives twice at once', async () => {
      play([
        { text: TEN_WORDS },
        { wait: 50 },
        { text: WHOLE.slice(TEN_WORDS.length) },
        { stop: 'end_turn' },
      ])
      const [a, b] = await Promise.all([ask(), ask()])
      expect(a.text).toBe(WHOLE)
      expect(b.text).toBe(WHOLE)
      expect(asked).toBe(1)
      expect(ledger()).toEqual(['CONSUME -1'])
    })

    it('counts as full when only the list of next questions is cut', async () => {
      play(brokenOff('Spring suits the move. Ask for the offer in writing.\n||FOLLOWUP||["What ab'))
      const answer = await ask()
      expect(answer.last?.incomplete).toBeUndefined()
      expect(ledger()).toEqual(['CONSUME -1'])
      expect(await comeBack()).toMatchObject({ ready: true })
    })

    it('counts as full at the length limit and says so', async () => {
      const long = 'A calm word about the year ahead. '.repeat(800)
      play([{ text: long }, { stop: 'max_tokens' }])
      const answer = await ask()
      expect(answer.text.startsWith(long)).toBe(true)
      expect(answer.text).toMatch(/as long as one answer can be/i)
      expect(answer.last?.incomplete).toBeUndefined()
      expect(ledger()).toEqual(['CONSUME -1'])
    })
  })

  describe('the answer breaks off', () => {
    const ways: Array<[string, AnswerStep[]]> = [
      ['after ten words', brokenOff()],
      ['after nine tenths', brokenOff(WHOLE.slice(0, 110))],
      ['when the service goes silent', [{ text: TEN_WORDS }, { silence: true }]],
      ['when the service stops the answer', [{ text: TEN_WORDS }, { stop: 'refusal' }]],
    ]
    it.each(ways)('%s: the credit is back before the last frame', async (_name, steps) => {
      play(steps)
      const answer = await ask()
      expect(answer.text).toBe(steps[0] && 'text' in steps[0] ? steps[0].text : '')
      expect(answer.last).toMatchObject({ done: true, incomplete: true, noCreditUsed: true })
      expect(credits()).toBe(30)
      expect(lotCredits()).toBe(30)
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1'])
    })

    it('before the first word: the credit is back and the frame says so', async () => {
      play([{ error: 'overloaded_error' }])
      const answer = await ask()
      expect(answer.text).toBe('')
      expect(answer.last).toMatchObject({ done: true, noCreditUsed: true })
      expect(answer.last?.error).toBeTruthy()
      expect(credits()).toBe(30)
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1'])
    })

    it('at the time limit of the server: the credit is back', async () => {
      vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
      })
      play([{ text: TEN_WORDS }, { hang: true }])
      const reading = ask()
      await vi.advanceTimersByTimeAsync(3 * MINUTE)
      const answer = await reading
      expect(answer.last).toMatchObject({ done: true, incomplete: true, noCreditUsed: true })
      expect(credits()).toBe(30)
    })

    it('while the customer is away: she finds the part that came, and no credit is gone', async () => {
      play([{ text: TEN_WORDS }, { wait: 30 }, { error: 'overloaded_error' }])
      const reader = (await post()).body!.getReader()
      await reader.read()
      await reader.cancel()
      await vi.waitFor(async () =>
        expect(await comeBack()).toEqual({
          ready: false,
          broken: true,
          content: TEN_WORDS,
          noCreditUsed: true,
        })
      )
      expect(credits()).toBe(30)
    })

    it('she taps "Try again": a new answer, one credit', async () => {
      play(brokenOff(), full())
      await ask()
      const again = await ask()
      expect(again.text).toBe(WHOLE)
      expect(asked).toBe(2)
      expect(credits()).toBe(29)
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1', 'CONSUME -1'])
      expect(await comeBack()).toEqual({ ready: true, content: WHOLE })
    })

    it('she types the question once more: a new answer, one credit', async () => {
      play(brokenOff(), full())
      await ask({ key: 'turn-1' })
      expect((await ask({ key: 'turn-2' })).text).toBe(WHOLE)
      expect(credits()).toBe(29)
    })

    it('it breaks off three times: nothing is gone, the fourth answer costs one credit', async () => {
      play(brokenOff(), brokenOff(), [{ error: 'overloaded_error' }], full())
      await ask()
      await ask()
      await ask()
      expect(credits()).toBe(30)
      expect((await ask()).text).toBe(WHOLE)
      expect(credits()).toBe(29)
    })

    it('she taps "Try again" in two tabs at once: one new answer, one credit', async () => {
      play(brokenOff(), [
        { text: TEN_WORDS },
        { wait: 50 },
        { text: WHOLE.slice(TEN_WORDS.length) },
        { stop: 'end_turn' },
      ])
      await ask()
      const [a, b] = await Promise.all([ask(), ask()])
      expect([a.text, b.text]).toEqual([WHOLE, WHOLE])
      expect(asked).toBe(2)
      expect(credits()).toBe(29)
    })

    it('two tabs wait for one answer and it breaks off: both hear it, nothing is gone', async () => {
      play([{ text: TEN_WORDS }, { wait: 50 }, { error: 'overloaded_error' }])
      const [a, b] = await Promise.all([ask(), ask()])
      for (const answer of [a, b]) {
        expect(answer.text).toBe(TEN_WORDS)
        expect(answer.last).toMatchObject({ incomplete: true, noCreditUsed: true })
      }
      expect(asked).toBe(1)
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1'])
    })

    it('requests without a key are each given back', async () => {
      play(brokenOff())
      await ask({ key: null })
      await ask({ key: null })
      expect(credits()).toBe(30)
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1', 'CONSUME -1', 'REFUND +1'])
    })
  })

  describe('the credit cannot be given back at once', () => {
    it('a short database fault is ridden out', async () => {
      play(brokenOff())
      const res = await post()
      memoryDb().fail['userCredits.findUnique'] = 1
      const answer = await readAnswer(res)
      expect(answer.last).toMatchObject({ incomplete: true, noCreditUsed: true })
      expect(credits()).toBe(30)
    })

    it('a long one: the frame does not claim it, and the next question gives it back', async () => {
      play(brokenOff(), full())
      const res = await post()
      memoryDb().fail['userCredits.findUnique'] = 50
      const answer = await readAnswer(res)
      expect(answer.last).toMatchObject({ done: true, incomplete: true })
      expect(answer.last?.noCreditUsed).toBeUndefined()
      expect(credits()).toBe(29)

      memoryDb().fail = Object.assign(memoryDb().fail, { 'userCredits.findUnique': 0 })
      letTimePass(10 * MINUTE)
      expect((await ask({ key: 'turn-2', question: 'And in May?' })).text).toBe(WHOLE)
      expect(credits()).toBe(29)
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1', 'CONSUME -1'])
    }, 15_000)

    it('a long one, and she tries again at once: her credit comes back, then one is charged', async () => {
      play(brokenOff(), full())
      const res = await post()
      memoryDb().fail['userCredits.findUnique'] = 50
      expect((await readAnswer(res)).last?.noCreditUsed).toBeUndefined()
      expect(credits()).toBe(29)

      memoryDb().fail['userCredits.findUnique'] = 0
      expect((await ask()).text).toBe(WHOLE)
      expect(asked).toBe(2)
      expect(credits()).toBe(29)
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1', 'CONSUME -1'])
    }, 15_000)

    it('the server dies during the answer: coming back gives the credit back', async () => {
      play([{ text: TEN_WORDS }, { hang: true }], full())
      const reader = (await post()).body!.getReader()
      await reader.read()
      expect(credits()).toBe(29)
      letTimePass(10 * MINUTE)
      expect(await comeBack()).toMatchObject({ ready: false, broken: true, noCreditUsed: true })
      expect(credits()).toBe(30)
      expect((await ask()).text).toBe(WHOLE)
      expect(credits()).toBe(29)
      await reader.cancel()
    })

    it('the server dies and she asks something else: the credit still comes back', async () => {
      play([{ text: TEN_WORDS }, { hang: true }], full())
      const reader = (await post()).body!.getReader()
      await reader.read()
      letTimePass(10 * MINUTE)
      await ask({ key: 'turn-2', question: 'And in May?' })
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1', 'CONSUME -1'])
      await reader.cancel()
    })
  })

  describe('a finished answer stays paid', () => {
    it('later questions give nothing back for it', async () => {
      play(full())
      await ask({ key: 'turn-1' })
      letTimePass(10 * MINUTE)
      await ask({ key: 'turn-2', question: 'And in May?' })
      expect(await comeBack('turn-1')).toMatchObject({ ready: true })
      expect(ledger()).toEqual(['CONSUME -1', 'CONSUME -1'])
    })

    it('even when the store for texts was away', async () => {
      play(full())
      redisDown = true
      await ask({ key: 'turn-1' })
      letTimePass(10 * MINUTE)
      redisDown = false
      expect(await comeBack('turn-1')).toEqual({ ready: false })
      await ask({ key: 'turn-2', question: 'And in May?' })
      expect(credits()).toBe(28)
    })

    it('without the store for texts the same request gets the answer of the saved chat', async () => {
      play(full(), full('Another answer.'))
      redisDown = true
      await ask()
      memoryDb().t.counselorChatSession = [
        {
          id: 'chat-1',
          userId: member,
          messages: [
            { role: 'user', content: 'Should I take the new job?' },
            { role: 'assistant', content: 'Spring suits the move.' },
          ],
        },
      ]
      for (let i = 0; i < 5; i += 1) expect((await ask()).text).toBe('Spring suits the move.')
      expect(asked).toBe(1)
      expect(ledger()).toEqual(['CONSUME -1'])
    })

    it('the same request after it broke off is never free', async () => {
      play([{ error: 'overloaded_error' }], full(), full())
      await ask()
      await ask()
      await ask()
      expect(asked).toBe(2)
      expect(credits()).toBe(29)
    })
  })

  describe('long parts that cost nothing', () => {
    const HARMLESS = 'What is a good month to travel?'
    /** Twelve questions whose answers stop halfway: how much of them could be read. */
    const twelveTimes = async (minutes: number) => {
      let shown = 0
      vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
      })
      for (let i = 0; i < 12; i += 1) {
        const reading = ask({ key: `turn-${i}`, question: `Everything about year ${i}` })
        await vi.advanceTimersByTimeAsync(minutes * MINUTE)
        const answer = await reading
        expect(answer.last).toMatchObject({ done: true, noCreditUsed: true })
        if (answer.text) shown += 1
        else expect(answer.last).toMatchObject({ error: 'empty_response' })
        const later = await comeBack(`turn-${i}`)
        expect(Boolean(later.content)).toBe(Boolean(answer.text))
      }
      vi.useRealTimers()
      return shown
    }

    it.each([
      ['the service itself stopped them', 0, [{ text: TEN_WORDS }, { stop: 'refusal' }]],
      ['our own time limit cut them', 3, slowly('A calm word. '.repeat(900), 40)],
    ] as Array<[string, number, AnswerStep[]]>)(
      '%s: after three of a day a part is no longer shown, and nobody is locked out',
      async (_name, minutes, steps) => {
        play(steps)
        expect(await twelveTimes(minutes)).toBe(3)
        expect(credits()).toBe(30)

        play([
          { text: TEN_WORDS },
          { wait: 20 },
          { text: WHOLE.slice(TEN_WORDS.length) },
          { stop: 'end_turn' },
        ])
        const answer = await ask({ key: 'other', question: HARMLESS })
        expect(answer.text).toBe(WHOLE)
        expect(answer.last).toMatchObject({ done: true })
        expect(answer.last?.error).toBeUndefined()
        expect(credits()).toBe(29)
      },
      30_000
    )

    it('a bad hour of the AI service changes nothing', async () => {
      play(brokenOff())
      for (let i = 0; i < 15; i += 1) {
        expect((await ask({ key: `turn-${i}` })).text).toBe(TEN_WORDS)
      }
      expect(credits()).toBe(30)
    })
  })

  describe('the database fails at a bad moment', () => {
    it('the charge is written and only the reply is lost: the answer comes for that one credit', async () => {
      play(full())
      memoryDb().fail['$transaction.reply'] = 1
      expect((await ask()).text).toBe(WHOLE)
      expect(ledger()).toEqual(['CONSUME -1'])
      expect((await ask()).text).toBe(WHOLE)
      expect(credits()).toBe(29)
    })

    it('and the ledger cannot be read either: nothing untrue is said, trying again costs no second credit', async () => {
      play(full())
      const { fail } = memoryDb()
      // From the lost reply on, the ledger does not answer.
      let lost = 1
      Object.defineProperty(fail, '$transaction.reply', {
        configurable: true,
        get: () => lost,
        set: (left: number) => {
          lost = left
          fail['creditTransaction.findMany'] = 5
        },
      })
      const res = await post()
      expect(res.status).toBeGreaterThanOrEqual(500)
      const said = JSON.stringify(await res.json())
      expect(said).not.toMatch(/No credit was used|noCreditUsed/)
      expect(said).toMatch(/only pay for a full answer/)
      expect(credits()).toBe(29)

      delete fail['$transaction.reply']
      fail['creditTransaction.findMany'] = 0
      expect((await ask()).text).toBe(WHOLE)
      expect(ledger()).toEqual(['CONSUME -1'])
    })

    it('nothing was written: it says so, and the next try is charged once', async () => {
      play(full())
      memoryDb().fail['userCredits.findUnique'] = counselor.name === 'for two' ? 1 : 0
      memoryDb().fail['userCredits.update'] = 1
      const res = await post()
      expect(JSON.stringify(await res.json())).toMatch(/No credit was used/)
      expect(credits()).toBe(30)
      memoryDb().fail['userCredits.findUnique'] = 0
      memoryDb().fail['userCredits.update'] = 0
      expect((await ask()).text).toBe(WHOLE)
      expect(credits()).toBe(29)
    })

    it('refunds fail for hours: trying again does not claim that nothing was used', async () => {
      play(brokenOff(), full())
      const res = await post()
      memoryDb().fail['userCredits.findUnique'] = 500
      await readAnswer(res)
      expect(credits()).toBe(29)
      letTimePass(10 * MINUTE)
      const again = await post()
      expect(again.status).toBe(503)
      const said = JSON.stringify(await again.json())
      expect(said).not.toMatch(/No credit was used|noCreditUsed/)
      expect(said).toMatch(/only pay for a full answer/)
    }, 15_000)

    it('the server stops between the claim of a refund and the refund: the credit still comes back', async () => {
      play([{ text: TEN_WORDS }, { hang: true }], full())
      const reader = (await post()).body!.getReader()
      await reader.read()
      const [{ scopedKey }] = memoryDb().t.requestIdempotencyLog
      memoryDb().t.requestIdempotencyLog.push({
        scopedKey: `refund:${scopedKey}`,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 864e5),
      })
      letTimePass(10 * MINUTE)
      expect(await comeBack()).toMatchObject({ broken: true, noCreditUsed: true })
      expect(ledger()).toEqual(['CONSUME -1', 'REFUND +1'])
      await reader.cancel()
    })
  })
})
