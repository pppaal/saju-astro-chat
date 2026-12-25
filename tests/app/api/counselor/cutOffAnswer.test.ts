// An answer that stops in the middle, for the counselor for one person and the one for two: at the time limit,
// at the length limit, or because the AI service reports an error. The part that came is kept for a visitor who
// comes back and says that it is a part. It is never given out as the repeat of the question: the same request
// has the answer written anew, and nothing more is charged.
// Real route, SSE, idempotency and credit code over a database in memory; only the AI service is played.
//
// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SOFT_STOP_MS } from '@/lib/counselor/streamLimits'
import { memoryDb, memoryPrisma, resetMemoryDb, seedMember } from '../../../helpers/memoryDb'
import { answerStream, readAnswer, type AnswerStep } from '../../../helpers/fakeAnswerStream'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const redis = new Map<string, unknown>()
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
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({
    context: { userId: member, locale: 'en', ip: '10.0.0.1' },
  }),
  createAuthenticatedGuard: (o: unknown) => o,
  withApiMiddleware: (h: (req: unknown, ctx: unknown) => unknown) => (req: unknown) =>
    h(req, { userId: member, locale: 'en' }),
}))
vi.mock('@/lib/cache/redis-cache', async (original) => ({
  ...(await original<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: async (k: string) => redis.get(k) ?? null,
  cacheSet: async (k: string, v: unknown) => {
    redis.set(k, v)
    return true
  },
}))
vi.mock('@/lib/user/displayName', () => ({
  sanitizeDisplayName: () => 'Sam',
  getUserDisplayName: async () => 'Sam',
}))
vi.mock('@/lib/counselor/sessionTombstone', () => ({
  isCounselorSessionDeleted: async () => false,
}))

const START = 30
const HALF =
  'April suits the move better.\n\n| Month | Good for |\n| --- | --- |\n| April | Signing |\n| May | Lear'
const WHOLE =
  'April suits the move better, because the money line rises then.\n||FOLLOWUP||["What about May?","Should I wait?"]'

/** What the service plays, by the number of the call. */
let playing: (call: number) => AnswerStep[] = () => []
let asked = 0
const whole: AnswerStep[] = [{ text: WHOLE }, { stop: 'end_turn' }]

const person = { latitude: 41.88, longitude: -87.63, timeZone: 'America/Chicago' }
const COUNSELORS = [
  {
    name: 'for one person',
    path: 'counselor/realtime',
    cost: CREDIT_COSTS.counselorTurn,
    body: {
      birthDate: '1990-05-15',
      birthTime: '08:30',
      gender: 'male',
      city: 'Chicago',
      latitude: person.latitude,
      longitude: person.longitude,
      timezone: person.timeZone,
    },
    load: () => import('@/app/api/counselor/realtime/route'),
    loadResult: () => import('@/app/api/counselor/realtime/result/route'),
  },
  {
    name: 'for two',
    path: 'compatibility/counselor',
    cost: CREDIT_COSTS.compatibilityTurn,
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
const ledger = () => (memoryDb().t.creditTransaction ?? []).map((r) => `${r.type} ${r.amount}`)
const repeats = () => [...redis.keys()].filter((k) => k.includes(':replay-result:'))

describe.each(COUNSELORS)('an answer that stops in the middle, counselor $name', (counselor) => {
  const post = async (turnId: string, question = 'Should I take the new job?') => {
    const { POST } = await counselor.load()
    return POST(
      new NextRequest(`http://localhost/api/${counselor.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': 'chat-1',
          'x-idempotency-key': 'question-1',
        },
        body: JSON.stringify({
          ...counselor.body,
          lang: 'en',
          messages: [{ role: 'user', content: question }],
          turnId,
        }),
      })
    )
  }
  const ask = async (turnId = 'try-1') => {
    const answer = await readAnswer(await post(turnId))
    expect(answer.last).toBeDefined()
    return answer
  }
  const comeBack = async (turnId = 'try-1') => {
    const { GET } = await counselor.loadResult()
    const res = (await GET(
      new NextRequest(`http://localhost/api/${counselor.path}/result?turnId=${turnId}`)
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
    asked = 0
    members += 1
    member = `member-${members}`
    resetMemoryDb()
    seedMember(member, START)
    vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) =>
      answerStream(playing(asked++), init?.signal)
    )
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const CUTS: Array<[string, AnswerStep[]]> = [
    ['an error at the AI service', [{ text: HALF }, { error: 'overloaded_error' }]],
    ['the length limit', [{ text: HALF }, { stop: 'max_tokens' }]],
    ['the time limit', [{ text: HALF }, { hang: true }]],
  ]
  /** The first answer, which stops. The time limit is reached with a clock that is turned forward. */
  const askAndCut = async (steps: AnswerStep[]) => {
    playing = () => steps
    if (!steps.some((s) => 'hang' in s)) return ask()
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    })
    const reading = ask()
    await vi.advanceTimersByTimeAsync(SOFT_STOP_MS + 1_000)
    const answer = await reading
    vi.useRealTimers()
    return answer
  }

  it.each(CUTS)(
    '%s: whoever comes back gets the part and hears that it is one',
    async (_n, cut) => {
      const first = await askAndCut(cut)
      expect(first.last).toMatchObject({ done: true, incomplete: true })
      expect(credits()).toBe(START - counselor.cost)

      const kept = await comeBack()
      expect(kept).toMatchObject({ ready: true, incomplete: true })
      expect(kept.content.startsWith(HALF)).toBe(true)
      expect(kept.content).not.toMatch(/cut off|retry/i)
    }
  )

  it.each(CUTS)('%s: the same question is written anew and not charged again', async (_n, cut) => {
    await askAndCut(cut)
    expect(repeats()).toEqual([])

    playing = () => whole
    const before = asked
    const second = await ask('try-2')
    expect(second.text).toBe(WHOLE)
    expect(second.last?.incomplete).toBeUndefined()
    expect(asked).toBe(before + 1)
    expect(await comeBack('try-2')).toEqual({ ready: true, content: WHOLE })

    // From here on the whole answer is the repeat.
    expect((await ask('try-3')).text).toBe(WHOLE)
    expect(asked).toBe(before + 1)
    expect(credits()).toBe(START - counselor.cost)
    expect(ledger()).toEqual([`CONSUME -${counselor.cost}`])
  })

  it('stops twice: the third try is still not charged', async () => {
    await askAndCut(CUTS[0][1])
    await ask('try-2')
    playing = () => whole
    expect((await ask('try-3')).text).toBe(WHOLE)
    expect(ledger()).toEqual([`CONSUME -${counselor.cost}`])
  })

  it('it was the last question the credits were enough for: trying again still works', async () => {
    resetMemoryDb()
    seedMember(member, counselor.cost)
    await askAndCut(CUTS[0][1])
    expect(credits()).toBe(0)
    playing = () => whole
    expect((await ask('try-2')).text).toBe(WHOLE)
    expect(credits()).toBe(0)
    expect(ledger()).toEqual([`CONSUME -${counselor.cost}`])
  })

  it('without credits, another question is refused although the last answer was cut', async () => {
    resetMemoryDb()
    seedMember(member, counselor.cost)
    await askAndCut(CUTS[0][1])
    const before = asked
    const res = await post('try-2', 'And in May?')
    expect(res.status).toBe(402)
    expect(asked).toBe(before)
    expect(credits()).toBe(0)
  })

  it('a repeat can be picked up under the name of the new try', async () => {
    playing = () => whole
    await ask()
    expect((await ask('try-2')).text).toBe(WHOLE)
    expect(asked).toBe(1)
    expect(await comeBack('try-2')).toEqual({ ready: true, content: WHOLE })
  })

  it('only the list of next questions is cut: the answer is whole and is the repeat', async () => {
    const text = 'April suits the move better.\n||FOLLOWUP||["What ab'
    playing = () => [{ text }, { error: 'overloaded_error' }]
    await ask()
    expect(await comeBack()).toEqual({ ready: true, content: text })
    expect((await ask('try-2')).text).toBe(text)
    expect(asked).toBe(1)
  })

  it('nothing arrived: the credits are back, once', async () => {
    playing = () => [{ error: 'overloaded_error' }]
    await ask()
    expect(credits()).toBe(START)
    expect(await comeBack()).toEqual({ ready: false })
  })
})
