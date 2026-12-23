/**
 * What a route answers when somebody has too few credits (402).
 *
 * Every such answer names what the action takes. The balance is in it only when the route has read it for this
 * very request; when the credits were gone at the moment they should be used, nobody knows the balance, and the
 * answer says nothing about it. The window of the site shows exactly these numbers
 * (tests/components/ui/creditWindow.words.test.tsx uses the same list).
 *
 * The real routes run here, with the real middleware and the real answer builder. Played are the session, the
 * wallet, the report store and what is worked out before the charge.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_REFUSALS, type CreditRefusal } from '../../fixtures/creditRefusals'

/** `balance`: what a look into the wallet shows. `gone`: the credits are no longer there when they are used. */
const wallet = vi.hoisted(() => ({ balance: 0, gone: false }))
const session = vi.hoisted(() => ({ user: { id: 'member-1' } as { id: string } | null }))

vi.mock('@/lib/credits/creditService', () => ({
  canUseCredits: vi.fn(async (_user: string, _type: string, amount: number) =>
    wallet.balance >= amount
      ? { allowed: true, remaining: wallet.balance - amount }
      : { allowed: false, reason: 'no_credits', remaining: wallet.balance }
  ),
  consumeCredits: vi.fn(async (_user: string, _type: string, amount: number) =>
    wallet.gone || wallet.balance < amount
      ? { success: false, error: '크레딧이 부족합니다' }
      : { success: true, chargedAs: 'reading' }
  ),
}))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: vi.fn(async () => (session.user ? { user: session.user } : null)),
}))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: () => null }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))

// The model and what is worked out before a charge: never the subject here.
const { model } = vi.hoisted(() => ({ model: vi.fn() }))
vi.mock('@/lib/llm/claudeSSE', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/llm/claudeSSE')>()),
  streamClaudeAsSSE: model,
}))
vi.mock('@/lib/llm/claude', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/llm/claude')>()),
  isClaudeAvailable: () => true,
  callClaude: model,
}))
vi.mock('@/lib/destiny/counselorContextCache', () => ({
  ensureCounselorContext: vi.fn(async () => ({ stableContext: '', dailyContext: '' })),
}))
vi.mock('@/lib/user/displayName', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user/displayName')>()),
  getUserDisplayName: vi.fn(async () => null),
}))
vi.mock('@/lib/destiny/yearReport/facts', () => ({
  buildYearReportFacts: vi.fn(async () => ({ degraded: false })),
}))
vi.mock('@/lib/destiny/yearReport/format', () => ({ formatYearReportFacts: () => '' }))
vi.mock('@/lib/destiny/yearReport/crossTimeline', () => ({ buildCrossTimeline: () => ({}) }))
vi.mock('@/lib/destiny/yearReport/calendarModel', () => ({ buildYearCalendar: () => ({}) }))
vi.mock('@/lib/destiny/yearReport/calendarFormat', () => ({
  formatYearCalendarForWriter: () => '',
}))
vi.mock('@/lib/destiny/yearReport/service', () => ({
  settleStaleYearReports: vi.fn(async () => {}),
  failYearReportAttempt: vi.fn(async () => {}),
  YEAR_REPORT_API_ROUTE: 'year-report',
}))
const { deletePending } = vi.hoisted(() => ({ deletePending: vi.fn(async () => {}) }))
vi.mock('@/lib/destiny/yearReport/store', () => ({
  hashIdempotencyKey: (key: string) => key,
  findCompletedForInput: async () => null,
  findInFlightForInput: async () => null,
  findByIdempotencyKey: async () => null,
  findChargedCredits: async () => 0,
  createPending: async () => ({ record: { id: 'report-1' } }),
  deletePending,
  markGenerating: vi.fn(),
  markCompleted: vi.fn(),
}))

const { withApiMiddleware, createAuthenticatedGuard } = await import('@/lib/api/middleware')
const { creditErrorResponse } = await import('@/lib/credits/withCredits')

let request = 0
function post(url: string, body: unknown): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-idempotency-key': `request-${++request}` },
    body: JSON.stringify(body),
  })
}

// Made-up people.
const DENVER = { latitude: 39.7392, longitude: -104.9903, timeZone: 'America/Denver' }
const CARD = { name: 'The Star', isReversed: false }

const QUESTIONS: Record<string, unknown> = {
  '/api/counselor/realtime': {
    birthDate: '1991-07-09',
    birthTime: '14:20',
    gender: 'female',
    latitude: DENVER.latitude,
    longitude: DENVER.longitude,
    userTimezone: DENVER.timeZone,
    lang: 'en',
    messages: [{ role: 'user', content: 'How does my spring look?' }],
  },
  '/api/compatibility/counselor': {
    persons: [
      { name: 'Ada', date: '1991-07-09', time: '14:20', ...DENVER },
      { name: 'Ben', date: '1989-11-23', time: '08:05', relation: 'lover', ...DENVER },
    ],
    lang: 'en',
    messages: [{ role: 'user', content: 'What helps us talk?' }],
  },
  '/api/tarot/prefetch': { categoryId: 'general-insight', spreadId: 'general-cross' },
  '/api/tarot': { categoryId: 'general-insight', spreadId: 'general-cross' },
  '/api/tarot/interpret-stream': {
    categoryId: 'general-insight',
    spreadId: 'quick-reading',
    spreadTitle: 'One card',
    cards: [CARD],
    userQuestion: 'What should I know today?',
    language: 'en',
  },
  '/api/tarot/followup': {
    spreadTitle: 'One card',
    cards: [{ ...CARD, position: 'Now' }],
    question: 'And next week?',
    language: 'en',
  },
  '/api/year-report': {
    birth: {
      birthDate: '1991-07-09',
      birthTime: '14:20',
      gender: 'female',
      latitude: DENVER.latitude,
      longitude: DENVER.longitude,
      timezone: DENVER.timeZone,
    },
    userTimezone: DENVER.timeZone,
  },
}

type Route = { POST: (req: NextRequest) => Promise<Response> }
const ROUTES: Record<string, () => Promise<Route>> = {
  '/api/counselor/realtime': () => import('@/app/api/counselor/realtime/route') as Promise<Route>,
  '/api/compatibility/counselor': () =>
    import('@/app/api/compatibility/counselor/route') as Promise<Route>,
  '/api/tarot/prefetch': () => import('@/app/api/tarot/prefetch/route') as Promise<Route>,
  '/api/tarot': () => import('@/app/api/tarot/route') as Promise<Route>,
  '/api/tarot/interpret-stream': () =>
    import('@/app/api/tarot/interpret-stream/route') as Promise<Route>,
  '/api/tarot/followup': () => import('@/app/api/tarot/followup/route') as Promise<Route>,
  '/api/year-report': () => import('@/app/api/year-report/route') as Promise<Route>,
}

beforeEach(() => {
  session.user = { id: 'member-1' }
  wallet.gone = false
  model.mockClear()
  deletePending.mockClear()
})

describe('the answer for too few credits', () => {
  it.each(Object.entries(CREDIT_REFUSALS) as Array<[string, CreditRefusal]>)(
    '%s',
    async (_, refusal) => {
      wallet.balance = refusal.knowsBalance ? refusal.balance : refusal.required
      wallet.gone = !refusal.knowsBalance
      const { POST } = await ROUTES[refusal.url]()
      const res = await POST(post(refusal.url, QUESTIONS[refusal.url]))
      expect(res.status).toBe(402)
      expect(res.headers.get('content-type')).toContain('application/json')
      expect(await res.json()).toEqual(refusal.body)
      expect(model).not.toHaveBeenCalled()
    },
    30_000
  )

  it('a report that could not be charged leaves no row behind', async () => {
    wallet.balance = CREDIT_COSTS.yearReport
    wallet.gone = true
    const { POST } = await ROUTES['/api/year-report']()
    await POST(post('/api/year-report', QUESTIONS['/api/year-report']))
    expect(deletePending).toHaveBeenCalledWith('report-1')
  })
})

describe('the credit gate of the middleware', () => {
  const handler = vi.fn(async () => new Response('{}'))
  const gate = withApiMiddleware(
    handler,
    createAuthenticatedGuard({ route: 'test/gate', requireCredits: true, creditAmount: 3 })
  )

  it('names what the action takes and the balance it has read', async () => {
    wallet.balance = 1
    const res = await gate(post('/api/anything', {}))
    expect(res.status).toBe(402)
    expect(await res.json()).toEqual({
      error: '크레딧이 부족합니다. 충전 후 다시 시도해 주세요.',
      code: 'no_credits',
      required: 3,
      remaining: 1,
      upgradeUrl: '/pricing',
    })
    expect(handler).not.toHaveBeenCalled()
  })

  it('says nothing about a balance that nobody has read', async () => {
    wallet.balance = 3
    wallet.gone = true
    const body = await (await gate(post('/api/anything', {}))).json()
    expect(body.required).toBe(3)
    expect(body).not.toHaveProperty('remaining')
  })
})

describe('the shared answer builder', () => {
  const empty = { allowed: false, error: 'x', errorCode: 'no_credits', remaining: 0 }

  it('without the price the answer is the same as ever', async () => {
    expect(await creditErrorResponse(empty).text()).toBe(
      '{"error":"x","code":"no_credits","remaining":0,"upgradeUrl":"/pricing"}'
    )
  })

  it('with the price only that number is added', async () => {
    const plain = await creditErrorResponse(empty).json()
    expect(await creditErrorResponse(empty, 2).json()).toEqual({ ...plain, required: 2 })
  })

  it('a signed-out visitor gets the same answer as ever', async () => {
    const signedOut = { allowed: false, error: 'x', errorCode: 'not_authenticated' }
    const res = creditErrorResponse(signedOut, 2)
    expect(res.status).toBe(401)
    expect(await res.text()).toBe('{"error":"x","code":"not_authenticated"}')
  })
})
