/**
 * The whole request of the counselor for one person in the short form (COUNSELOR_FORM=sheet, the
 * default), with the real planet tables: the instruction, the sheet, the rows a question adds, and what
 * goes with the question. Money is the same code as in route.test.ts; here it is read again because the
 * data in front of it is new. The old form is covered in route.test.ts.
 *
 * @vitest-environment node
 */
import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
// The Korean side is written too, although the site shows English only today.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})

const store = vi.hoisted(() => new Map<string, unknown>())
const h = vi.hoisted(() => ({
  stream: vi.fn(),
  can: vi.fn(),
  consume: vi.fn(),
  refund: vi.fn(),
  claim: vi.fn(),
  release: vi.fn(),
  noPlanets: false,
}))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: 'user-1' } }),
}))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: h.stream }))
vi.mock('@/lib/credits/creditService', () => ({ canUseCredits: h.can, consumeCredits: h.consume }))
vi.mock('@/lib/credits/refundOnce', () => ({ refundCreditsOnce: h.refund }))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: () => ({ keyFor: () => 'idem', claim: h.claim, release: h.release }),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/cache/redis-cache', async (original) => ({
  ...(await original<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: async (key: string) => store.get(key) ?? null,
  cacheSet: async (key: string, value: unknown) => (store.set(key, value), true),
  cacheOrCalculate: async (_key: string, calculate: () => Promise<unknown>) => calculate(),
}))
vi.mock('@/lib/astrology/cached', async (original) => {
  const real = await original<typeof import('@/lib/astrology/cached')>()
  const cachedCalculateNatalChart: typeof real.cachedCalculateNatalChart = async (input) => {
    if (h.noPlanets) throw new Error('no planet tables')
    return real.cachedCalculateNatalChart(input)
  }
  return { ...real, cachedCalculateNatalChart }
})
vi.mock('@/lib/user/displayName', async (original) => ({
  ...(await original<typeof import('@/lib/user/displayName')>()),
  getUserDisplayName: async () => null,
}))

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { POST } = await import('@/app/api/counselor/realtime/route')

type Sources = { saju: boolean; astro: boolean }
type Turn = { role: string; content: string; sources?: Sources }
interface Sent {
  systemPrompt: string
  cachedUserContext: string
  priorTurns: Array<{ role: string; content: string }>
  userPrompt: string
  onFailure?: () => Promise<unknown>
}
// Made-up birth.
const BODY = {
  name: 'June',
  birthDate: '1996-07-31',
  birthTime: '12:15',
  gender: 'female',
  city: 'Chicago',
  latitude: 41.88,
  longitude: -87.63,
  timezone: 'America/Chicago',
  userTimezone: 'America/Chicago',
  lang: 'en',
  turnId: 'turn-1',
}
const BOTH = { saju: true, astro: true }
const post = (messages: Turn[], over: object = {}) =>
  POST(
    new NextRequest('http://localhost/api/counselor/realtime', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...BODY, messages, ...over }),
    })
  )
const send = async (q: string | Turn[], over: object = {}): Promise<Sent> => {
  const res = await post(typeof q === 'string' ? [{ role: 'user', content: q }] : q, over)
  expect(res.status).toBe(200)
  return h.stream.mock.calls.at(-1)![0] as Sent
}
const count = (text: string, part: string) => text.split(part).length - 1

describeRealEphemeris('the short form of the counselor for one person', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    store.clear()
    h.can.mockResolvedValue({ allowed: true })
    h.consume.mockResolvedValue({ success: true })
    h.refund.mockResolvedValue({ success: true })
    h.claim.mockResolvedValue(true)
    h.stream.mockImplementation(async () => new NextResponse('ok'))
    return () => void vi.useRealTimers()
  })

  it('first question: short instruction, the sheet, the question last', async () => {
    const { systemPrompt, cachedUserContext, priorTurns, userPrompt } = await send(
      'Should I change jobs this spring?'
    )
    expect(systemPrompt.length).toBeLessThan(3_000)
    expect(systemPrompt).toMatch(/^You read Korean saju and Western astrology, /m)
    expect(cachedUserContext).toMatch(/^Female, born Wednesday, July 31, 1996/)
    for (const head of ['[SAJU]', '[WESTERN ASTROLOGY]', '[MONTHS]', '[OUR COUNT]'])
      expect(count(cachedUserContext, head), head).toBe(1)
    expect(cachedUserContext).toContain('Today is Saturday, December 26, 2026.')
    expect(cachedUserContext.length).toBeLessThan(7_800)
    expect(priorTurns).toEqual([])
    expect(userPrompt.trimEnd().endsWith('Should I change jobs this spring?')).toBe(true)
    // What goes with the question: who, the next seven days, the age. No table was asked for.
    expect(userPrompt).toContain('June')
    expect(userPrompt).toMatch(/\[Age today\] 30 \(use as the 'current age' anchor\)\./)
    expect(userPrompt).not.toContain('More of the data')
    expect(userPrompt.length).toBeLessThan(900)
  }, 30_000)

  it('nothing of the old form is left', async () => {
    const sent = await send('How is my love life in 2030, and what does Saturn say?')
    const data = `${sent.cachedUserContext}\n${sent.userPrompt}`
    expect(data).not.toMatch(
      /<\/?(?:daily|question)_context>|daeun|sibsin|PICKED BY THE CALC|^## /m
    )
    // The instruction itself names 'energy' and 'flow' once, as words to leave out.
    expect(data).not.toMatch(/\benerg(?:y|ies)\b|\bflows?\b/i)
    const all = `${sent.systemPrompt}\n${data}`
    expect(all).not.toMatch(/[가-힣㐀-鿿]/)
    expect(all).not.toContain('[Scope for THIS answer]')
  })

  it('a follow-up: the same stored start, the dates given, the rows of the new question', async () => {
    const first = await send('Should I ask for the raise?')
    const next = await send([
      { role: 'user', content: 'Should I ask for the raise?', sources: BOTH },
      {
        role: 'assistant',
        content: 'Yes. Your good time is March 6 to April 4, 2027.',
        sources: BOTH,
      },
      { role: 'user', content: 'October 2027 or March 2028 for the move?', sources: BOTH },
    ])
    expect(next.systemPrompt).toBe(first.systemPrompt)
    expect(next.cachedUserContext).toBe(first.cachedUserContext)
    expect(next.priorTurns).toHaveLength(2)
    const { userPrompt } = next
    expect(userPrompt).toMatch(/\[Dates you already gave\][^\n]*\n- .*March 6 to April 4, 2027\./)
    // Only the dates: the sentences on follow-ups are in the instruction.
    expect(userPrompt).not.toContain('[Follow-up]')
    expect(count(userPrompt, 'More of the data, for this question:')).toBe(1)
    expect(userPrompt).toContain('\n- Mar 4 to Apr 3, 2028: ')
    expect(userPrompt).toContain('\n- Work and pay, 2028: ')
    expect(userPrompt).not.toMatch(/\n- (?:Sat, Oct 9, 2027|Wed, Mar 1, 2028): /)
    expect(userPrompt).not.toContain('[Scope for THIS answer]')
    expect(userPrompt.indexOf('More of the data')).toBeLessThan(userPrompt.indexOf('for the move?'))
  })

  it('the scope line comes only when the chat switched systems', async () => {
    const chat = (before: Sources, now: Sources): Turn[] => [
      { role: 'user', content: 'How is my year?', sources: before },
      { role: 'assistant', content: 'A year of learning.', sources: before },
      { role: 'user', content: 'And my love life?', sources: now },
    ]
    const ASTRO = { saju: false, astro: true }
    const same = await send(chat(ASTRO, ASTRO), { sources: ASTRO })
    expect(same.userPrompt).not.toContain('[Scope for THIS answer]')
    const off = await send(chat(BOTH, ASTRO), { sources: ASTRO })
    expect(off.userPrompt).toContain('[Scope for THIS answer] Astrology only.')
    expect(off.priorTurns[1].content).toContain('[Earlier answer not shown')
    const on = await send(chat(ASTRO, BOTH), { sources: BOTH })
    expect(on.userPrompt).toContain('[Scope for THIS answer] Use both')
  })

  it('one system alone never names the other one', async () => {
    const astro = await send('Will I be happy?', { sources: { saju: false, astro: true } })
    expect(`${astro.systemPrompt}\n${astro.cachedUserContext}\n${astro.userPrompt}`).not.toMatch(
      /saju|yang wood|\[MONTHS\]/i
    )
    const saju = await send('Will I be happy?', { sources: { saju: true, astro: false } })
    expect(`${saju.systemPrompt}\n${saju.cachedUserContext}\n${saju.userPrompt}`).not.toMatch(
      /astrolog|Jupiter|Saturn|house \d/i
    )
  })

  it('under 18: the line in the turn, neither love nor marriage in the data', async () => {
    const { cachedUserContext, userPrompt, systemPrompt } = await send('How is my school year?', {
      birthDate: '2011-07-31',
    })
    expect(userPrompt).toContain('They are under 18 today.')
    expect(systemPrompt).toMatch(/under 18/i)
    expect(cachedUserContext).not.toMatch(/husband|wife|\blove\b|marri/i)
  })

  // Born in Seoul, asked from Los Angeles: there it is still the day before the birthday.
  it.each([
    ['2000-02-29', '2027-02-28T17:00:00Z', 26, 27],
    ['2009-01-20', '2027-01-19T17:00:00Z', 17, 18],
  ])('born %s: the age line and the sheet read the same day', async (birthDate, now, age, next) => {
    vi.setSystemTime(new Date(now))
    const { cachedUserContext, userPrompt } = await send('How is my year?', {
      birthDate,
      city: 'Seoul',
      latitude: 37.57,
      longitude: 126.98,
      timezone: 'Asia/Seoul',
      userTimezone: 'America/Los_Angeles',
    })
    expect(cachedUserContext).toContain(`turning ${next}.`)
    expect(userPrompt).toContain(`[Age today] ${age} `)
    expect(userPrompt.includes('They are under 18 today.')).toBe(age < 18)
  })

  it('a Korean question gets Korean data and a Korean instruction', async () => {
    const sent = await send('이직해도 될까요?', { lang: 'ko' })
    expect(sent.systemPrompt).toContain('사주와 서양 점성술')
    expect(sent.systemPrompt.length).toBeLessThan(1_700)
    expect(sent.cachedUserContext).toMatch(/^여자, 1996년 7월 31일 수요일 출생/)
    expect(sent.cachedUserContext).not.toMatch(/기운|흐름|에너지|[㐀-鿿]/)
  })

  it('one side cannot be built: said once, the other side answers', async () => {
    h.noPlanets = true
    const { cachedUserContext, userPrompt } = await send('Should I move?').finally(() => {
      h.noPlanets = false
    })
    expect(cachedUserContext).toContain('[SAJU]')
    expect(cachedUserContext).not.toContain('[WESTERN ASTROLOGY]')
    expect(userPrompt).toMatch(/\[Data note\]/)
  })

  it('money: one charge, no answer without it, a repeat costs nothing, a failure gives it back', async () => {
    const ok = await send('Should I move?')
    expect(h.consume).toHaveBeenCalledTimes(1)
    await ok.onFailure?.()
    expect(h.refund).toHaveBeenCalledTimes(1)

    vi.clearAllMocks()
    h.consume.mockResolvedValue({ success: false })
    expect((await post([{ role: 'user', content: 'Should I move?' }])).status).toBe(402)
    h.consume.mockRejectedValue(new Error('db'))
    expect((await post([{ role: 'user', content: 'Should I move?' }])).status).toBe(503)
    expect(h.stream).not.toHaveBeenCalled()

    h.claim.mockResolvedValue(false)
    h.consume.mockClear()
    await send('Should I move?')
    expect(h.consume).not.toHaveBeenCalled()
  })
})
