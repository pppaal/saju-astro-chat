// COUNSELOR_METRICS through both real routes, the real stream and the real counting; only the AI service, the
// database and the cache are played. On: one line of numbers per turn. Off: no line, and the same request.
//
// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { logger } from '@/lib/logger'
import { TURN_METRICS_MESSAGE } from '@/lib/counselor/turnMetrics'
import { memoryDb, memoryPrisma, resetMemoryDb, seedMember } from '../../../helpers/memoryDb'
import { answerStream, type AnswerStep } from '../../../helpers/fakeAnswerStream'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const redis = new Map<string, unknown>()
const MEMBER = 'MARK-member-7f3a'

vi.mock('@/lib/db/prisma', () => ({ prisma: memoryPrisma, Prisma: {} }))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: MEMBER } }),
}))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: () => null }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({
    context: { userId: MEMBER, locale: 'en', ip: '10.0.0.1' },
  }),
  createAuthenticatedGuard: (o: unknown) => o,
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
  sanitizeDisplayName: () => 'MARK-name',
  getUserDisplayName: async () => 'MARK-name',
}))
vi.mock('@/lib/counselor/sessionTombstone', () => ({
  isCounselorSessionDeleted: async () => false,
}))
// A made-up word stands for a message in need of help.
vi.mock('@/lib/safety/crisis', async (original) => ({
  ...(await original<typeof import('@/lib/safety/crisis')>()),
  isSelfHarm: (text: string) => text.includes('HELPWORD'),
}))

const place = { latitude: 41.88, longitude: -87.63, timeZone: 'America/Chicago' }
const ROUTES = [
  {
    kind: 'destiny',
    path: 'counselor/realtime',
    load: () => import('@/app/api/counselor/realtime/route'),
    body: {
      name: 'MARK-name',
      birthDate: '1990-05-15',
      birthTime: '08:30',
      gender: 'male',
      city: 'MARK-city',
      latitude: place.latitude,
      longitude: place.longitude,
      timezone: place.timeZone,
    },
  },
  {
    kind: 'couple',
    path: 'compatibility/counselor',
    load: () => import('@/app/api/compatibility/counselor/route'),
    body: {
      persons: [
        { name: 'MARK-name', date: '1990-05-15', time: '08:30', ...place },
        { name: 'MARK-other', date: '1992-02-10', time: '21:10', relation: 'lover', ...place },
      ],
    },
  },
] as const

const ANSWER = 'MARK-answer April 2027 suits the move.\n||FOLLOWUP||["MARK-next?"]'
/** Everything about the person, the talk and the ids that went in. */
const PRIVATE =
  /MARK|1990|1992|2027|08:30|21:10|41\.88|87\.63|Chicago|session|turnId|idem|member|April/i

const lines: Array<Record<string, unknown>> = []
const requests: string[] = []
let steps: AnswerStep[] = []
/** What the AI service does at each request, in order; empty: it plays `steps`. */
let service: Array<number | AnswerStep[]> = []
/** What is left on the member's account. */
const left = () => JSON.stringify([memoryDb().t.userCredits, memoryDb().t.bonusCreditPurchase])

describe.each(ROUTES)('the numbers of a turn, $kind', (route) => {
  let n = 0
  const ask = async (question: string, idem = `MARK-idem-${route.kind}-${n++}`) => {
    const { POST } = await route.load()
    const res = await POST(
      new NextRequest(`http://localhost/api/${route.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': 'MARK-session',
          'x-idempotency-key': idem,
        },
        body: JSON.stringify({
          ...route.body,
          lang: 'en',
          messages: [{ role: 'user', content: question }],
          turnId: 'MARK-turn',
        }),
      })
    )
    return res.text()
  }

  beforeAll(async () => void (await route.load()), 120_000)
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'made-up'
    vi.stubEnv('COUNSELOR_METRICS', 'on')
    redis.clear()
    resetMemoryDb()
    seedMember(MEMBER, 30)
    lines.length = 0
    requests.length = 0
    steps = [{ text: ANSWER }, { stop: 'end_turn' }]
    service = []
    vi.spyOn(logger, 'info').mockImplementation((message: string, context?: unknown) => {
      if (message === TURN_METRICS_MESSAGE) lines.push(context as Record<string, unknown>)
    })
    vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
      requests.push(String(init?.body))
      const does = service.shift() ?? steps
      return typeof does === 'number'
        ? new Response('{}', { status: does, headers: { 'retry-after': '0' } })
        : answerStream(does, init?.signal)
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('one line with numbers and fixed words, and nothing of the person or the talk', async () => {
    await ask('MARK-question: should I move in April 2027?')
    expect(lines).toHaveLength(1)
    const [line] = lines
    expect(line).toMatchObject({
      kind: route.kind,
      variant: 'a',
      lang: 'en',
      outcome: 'answered',
      calls: 1,
      retries: 0,
      continuations: 0,
      uncountedCalls: 0,
      inputTokens: 10,
      outputTokens: 5,
      answerChars: ANSWER.split('\n')[0].length,
      crisisNotice: 0,
      missingTables: 0,
    })
    for (const key of ['chartMs', 'modelStartMs', 'firstTextMs', 'totalMs'])
      expect(line[key], key).toEqual(expect.any(Number))
    expect(line.modelStartMs as number).toBeLessThanOrEqual(line.firstTextMs as number)
    expect(line.firstTextMs as number).toBeLessThanOrEqual(line.totalMs as number)
    // No number may be a birth year either: only words are searched, and the keys are a closed list.
    const words = Object.entries(line).flatMap(([k, v]) => (typeof v === 'number' ? [k] : [k, v]))
    expect(words.join(' ')).not.toMatch(PRIVATE)
    for (const v of Object.values(line)) expect(['number', 'string']).toContain(typeof v)
  })

  it('off: no line, the same request, the same bytes for the visitor', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T03:00:00Z') })
    const on = await ask('Should I move?')
    vi.stubEnv('COUNSELOR_METRICS', '')
    redis.clear()
    const off = await ask('Should I move?')
    vi.useRealTimers()
    expect(lines).toHaveLength(1)
    expect(off).toBe(on)
    expect(requests[1]).toBe(requests[0])
  })

  it('the help message counts as a crisis notice, without a call to the AI', async () => {
    await ask('HELPWORD MARK-question')
    expect(requests).toEqual([])
    expect(lines).toEqual([
      expect.objectContaining({
        outcome: 'notice',
        crisisNotice: 1,
        calls: 0,
        requestedModel: 'none',
      }),
    ])
  })

  it('the same question again: the kept answer, no call', async () => {
    await ask('Should I move?', 'MARK-idem-again')
    await ask('Should I move?', 'MARK-idem-again')
    expect(requests).toHaveLength(1)
    expect(lines.map((l) => l.outcome)).toEqual(['answered', 'replay'])
  })

  it('an answer that breaks off is cut, and the unknown tokens are named', async () => {
    steps = [{ text: 'MARK half' }, { error: 'overloaded_error' }]
    await ask('Should I move?')
    expect(lines).toEqual([expect.objectContaining({ outcome: 'cut', uncountedCalls: 1 })])
  })

  const HALF: AnswerStep[] = [{ text: 'MARK half ' }, { stop: 'max_tokens' }]
  const ENDINGS: Array<[string, Array<number | AnswerStep[]>, Record<string, unknown>]> = [
    [
      'a second try',
      [529],
      { outcome: 'answered', calls: 2, retries: 1, uncountedCalls: 1, outputTokens: 5 },
    ],
    [
      'two calls for one answer',
      [HALF],
      { outcome: 'answered', calls: 2, continuations: 1, uncountedCalls: 0, outputTokens: 10 },
    ],
    [
      'the service fails twice',
      [529, 500],
      { outcome: 'failed', calls: 2, retries: 1, uncountedCalls: 2, answerChars: 0 },
    ],
    [
      'an error before the first letter',
      [[{ error: 'overloaded_error' }]],
      { outcome: 'failed', calls: 1, uncountedCalls: 1, answerChars: 0 },
    ],
    [
      'the AI declines without a word',
      [[{ stop: 'refusal' }]],
      { outcome: 'empty', calls: 1, uncountedCalls: 0, answerChars: 0 },
    ],
    [
      'the AI declines in the middle',
      [[{ text: 'MARK half' }, { stop: 'refusal' }]],
      { outcome: 'cut', calls: 1, answerChars: 9 },
    ],
  ]
  it.each(ENDINGS)('%s', async (_name, does, expected) => {
    const start = left()
    service = [...does]
    const seen = await ask('MARK-question: should I move in April 2027?')
    const paid = left()
    expect(lines).toEqual([expect.objectContaining(expected)])
    expect(JSON.stringify(lines)).not.toMatch(/MARK|Chicago|move|April/)
    // Failures are counted per model too, also when no answer began.
    expect(lines[0].requestedModel).toMatch(/^claude-/)
    expect(paid === start).toBe(['failed', 'empty'].includes(String(expected.outcome)))
    // Counting that breaks, and no counting at all, change neither the answer nor the refund.
    for (const [metrics, breaks] of [
      ['on', true],
      ['', false],
    ] as const) {
      vi.stubEnv('COUNSELOR_METRICS', metrics)
      if (breaks)
        vi.mocked(logger.info).mockImplementation((message: string) => {
          if (message === TURN_METRICS_MESSAGE) throw new Error('made up')
        })
      redis.clear()
      resetMemoryDb()
      seedMember(MEMBER, 30)
      service = [...does]
      expect(await ask('MARK-question: should I move in April 2027?')).toBe(seen)
      expect(left().replace(/"[^"]*Z"/g, '')).toBe(paid.replace(/"[^"]*Z"/g, ''))
    }
    expect(lines).toHaveLength(1)
  })
})
