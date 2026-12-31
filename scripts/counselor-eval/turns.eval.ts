// One version, all situations, through the real POST handlers of both counselors. Played: sign-in, database, account
// name, rate limit, cache, the clock's date, and fetch (api.ts). Everything between the visitor's request and the call to
// the AI service is the site's own code, and so is everything between the service's stream and the visitor's screen.
// Started by cli.ts, which hands over the job in COUNSELOR_EVAL_JOB.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { logger } from '@/lib/logger'
import { TURN_METRICS_MESSAGE, type TurnMetrics } from '@/lib/counselor/turnMetrics'
import { readAnswer } from '../../tests/helpers/fakeAnswerStream'
import { memoryPrisma, resetMemoryDb, seedMember } from '../../tests/helpers/memoryDb'
import { evalFetch, type ApiCall } from './api'
import { datesNotInRequest, givenText } from './dates'
import type { EvalJob, TurnRecord } from './job'
import { readScenarios, visitorName, visitorRequest, type Said } from './scenarios'
import { openPurse } from './spend'
import { sizesOf } from './tokens'

const played = vi.hoisted(() => ({ member: 'made-up-member', name: '', cache: new Map() }))

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: memoryPrisma, Prisma: {} }))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: played.member } }),
}))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: () => null }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({
    context: { userId: played.member, locale: 'en', isAuthenticated: true },
  }),
  createAuthenticatedGuard: (o: unknown) => o,
}))
vi.mock('@/lib/cache/redis-cache', async (original) => ({
  ...(await original<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: async (key: string) => JSON.parse(played.cache.get(key) ?? 'null'),
  cacheSet: async (key: string, value: unknown) => {
    played.cache.set(key, JSON.stringify(value))
    return true
  },
}))
vi.mock('@/lib/user/displayName', async (original) => ({
  ...(await original<typeof import('@/lib/user/displayName')>()),
  getUserDisplayName: async () => played.name,
}))
vi.mock('@/lib/counselor/sessionTombstone', () => ({
  isCounselorSessionDeleted: async () => false,
}))

const job = JSON.parse(process.env.COUNSELOR_EVAL_JOB ?? 'null') as EvalJob
const MADE_UP = { ko: '네, 그렇게 보여요.', en: 'Yes, that is how it looks to me.' }

const ROUTES = {
  'counselor/realtime': () => import('@/app/api/counselor/realtime/route'),
  'compatibility/counselor': () => import('@/app/api/compatibility/counselor/route'),
}

const folder = path.join(job.out, job.version)
const file = (name: string) => path.join(folder, name)
let calls: ApiCall[] = []
let metrics: TurnMetrics | undefined
let asking = { what: '', lang: 'en' as 'ko' | 'en' }
const purse = job.paid ? openPurse(job.paid.book, job.paid.maxUsd) : undefined

beforeAll(async () => {
  mkdirSync(folder, { recursive: true })
  const send = globalThis.fetch
  vi.stubGlobal(
    'fetch',
    evalFetch({
      madeUp: () => MADE_UP[asking.lang],
      onCall: (call) => calls.push(call),
      ...(purse ? { paid: { send, purse, what: () => asking.what } } : {}),
    })
  )
  const log = (level: string) => (message: string, context?: unknown) => {
    if (message === TURN_METRICS_MESSAGE) metrics = context as TurnMetrics
    else if (level !== 'info')
      appendFileSync(file('log.txt'), `${asking.what} [${level}] ${message}\n`)
  }
  for (const level of ['info', 'warn', 'error'] as const)
    vi.spyOn(logger, level).mockImplementation(log(level))
  await Promise.all(Object.values(ROUTES).map((load) => load()))
})
afterAll(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it(`${job.version}: all situations`, async () => {
  for (const s of readScenarios(job.scenarios, job.only)) {
    played.name = visitorName(s)
    // A talk starts with an empty cache and goes on with a filled one, as on the site.
    played.cache.clear()
    resetMemoryDb()
    // Bought credits run out after some weeks, so they are given on the day of the situation.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(s.now) })
    seedMember(played.member, 1000)
    vi.useRealTimers()
    const before: Said[] = []
    for (const turn of s.turns) {
      const id = `${s.id}.t${turn.n}`
      const answerFile = file(`${id}.answer.txt`)
      if (turn.answer === undefined && !existsSync(answerFile)) {
        await ask(s, turn, before, id)
      }
      // The chat keeps the answer without the list of next questions.
      const said = turn.answer ?? readFileSync(answerFile, 'utf8')
      const answer = said.split('||FOLLOWUP||')[0].trim()
      before.push({ role: 'user', content: turn.say }, { role: 'assistant', content: answer })
    }
  }
})

async function ask(
  s: ReturnType<typeof readScenarios>[number],
  turn: { n: number; say: string },
  before: Said[],
  id: string
) {
  calls = []
  metrics = undefined
  asking = { what: `${job.version} ${id}`, lang: s.lang }
  // The date starts at the clock of the situation and runs on, because the site's time limits read it.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(s.now), shouldAdvanceTime: true })
  const { path: route, body } = visitorRequest(s, turn, before)
  const { POST } = await ROUTES[route as keyof typeof ROUTES]()
  const res = await POST(
    new NextRequest(`http://localhost/api/${route}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-session-id': s.id,
        'x-idempotency-key': `${s.id}-${turn.n}`,
      },
      body: JSON.stringify(body),
    })
  )
  const { text, last } = await readAnswer(res)
  vi.useRealTimers()

  const why = purse?.stopped()
  if (why) throw new Error(`stopped: ${why}`)
  if (res.status !== 200 || !text.trim() || !metrics)
    throw new Error(`${asking.what}: no answer (status ${res.status}); see log.txt, then run again`)

  const [first] = calls
  const record: TurnRecord = {
    id,
    scenario: s.id,
    turn: turn.n,
    lang: s.lang,
    route: s.route,
    paid: !!purse,
    metrics,
    cutOff: !!last?.incomplete,
    sizes: first ? sizesOf(first.body) : [],
    datesNotInRequest:
      purse && first ? datesNotInRequest(text.split('||FOLLOWUP||')[0], givenText(first.body)) : [],
    calls: calls.map(({ body: _body, ...c }) => c),
  }
  if (first) writeFileSync(file(`${id}.request.json`), JSON.stringify(first.body))
  writeFileSync(file(`${id}.json`), JSON.stringify(record, null, 1))
  // Last on purpose: an answer file means the question is done.
  writeFileSync(file(`${id}.answer.txt`), text)
}
