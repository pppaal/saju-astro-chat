/**
 * The whole request of the counselor for one person in the long form, the one that goes out when nothing is
 * set, with the real planet tables: the long instruction, the Zi Wei tables, the list with the days inside
 * every named time, the short memory of earlier long answers, and the length and time an answer may take.
 * What it shares with the short form is covered in sheetForm.real.node.test.ts.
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
  noZiwei: false,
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
vi.mock('@/lib/ziwei', async (original) => {
  const real = await original<typeof import('@/lib/ziwei')>()
  const calculateZiweiChart: typeof real.calculateZiweiChart = (...args) => {
    if (h.noZiwei) throw new Error('no chart for 1996-07-31')
    return real.calculateZiweiChart(...args)
  }
  return { ...real, calculateZiweiChart }
})
vi.mock('@/lib/user/displayName', async (original) => ({
  ...(await original<typeof import('@/lib/user/displayName')>()),
  getUserDisplayName: async () => null,
}))

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { POST } = await import('@/app/api/counselor/realtime/route')
const { logger } = await import('@/lib/logger')
const { CREDIT_COSTS } = await import('@/lib/config/creditCosts')
const { rememberAnswer } = await import('@/lib/counselor/priorAnswer')
const { SOFT_STOP_MS } = await import('@/lib/counselor/streamLimits')

type Sources = { saju: boolean; astro: boolean }
type Turn = { role: string; content: string; sources?: Sources }
interface Sent {
  systemPrompt: string
  cachedUserContext: string
  priorTurns: Array<{ role: string; content: string }>
  userPrompt: string
  maxTokens: number
  maxContinuations: number
  maxTotalOutputChars: number
  deadlineAt: number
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

const ZIWEI = ['ZI WEI BIRTH CHART', 'ZI WEI TEN-YEAR PERIODS', 'ZI WEI YEARS', 'ZI WEI MONTHS']
const tables = (context: string) => [...context.matchAll(/^\[([A-Z -]+)/gm)].map((m) => m[1].trim())
const LONG_ANSWER = [
  '# You can move next year',
  'Yes, and autumn 2027 is the best time.',
  '## How you work',
  `You finish things alone. ${'This one only fills the room. '.repeat(500)}`,
  '## The end',
  'Sign between October 8 and October 28, 2027.',
].join('\n\n')

describeRealEphemeris('the long form of the counselor for one person', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    vi.stubEnv('COUNSELOR_FORM', '')
    store.clear()
    h.can.mockResolvedValue({ allowed: true })
    h.consume.mockResolvedValue({ success: true })
    h.refund.mockResolvedValue({ success: true })
    h.claim.mockResolvedValue(true)
    h.stream.mockImplementation(async () => new NextResponse('ok'))
    return () => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
      h.noZiwei = false
    }
  })

  it('goes out by default: long instruction, three systems, room for a long answer', async () => {
    const sent = await send('Should I change jobs next year?')
    expect(sent.systemPrompt).toContain('Zi Wei')
    expect(tables(sent.cachedUserContext).filter((t) => t.startsWith('ZI WEI'))).toEqual(ZIWEI)
    expect(sent).toMatchObject({
      maxTokens: 32_000,
      maxContinuations: 1,
      maxTotalOutputChars: 60_000,
      deadlineAt: Date.now() + SOFT_STOP_MS,
    })
    // The days inside the times, the list, the question last.
    const [days, list, question] = [
      '[MONTHS AND DAYS TO CHOOSE FROM]',
      '[Facts for this question]',
      'Should I change jobs next year?',
    ].map((x) => sent.userPrompt.indexOf(x))
    expect(days).toBeGreaterThan(0)
    expect(list).toBeGreaterThan(days)
    expect(question).toBeGreaterThan(list)
    expect(sent.userPrompt.trimEnd().endsWith('next year?')).toBe(true)
    expect(sent.userPrompt).toMatch(/\n- Core nature: Saju [^\n]+ \/ Zi Wei Life Palace: /)
    const all = `${sent.systemPrompt}\n${sent.cachedUserContext}\n${sent.userPrompt}`
    expect(all).not.toMatch(/[가-힣]/)
    // Charged once, with the price of one question.
    expect(h.consume).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(h.consume.mock.calls[0])).toContain(String(CREDIT_COSTS.counselorTurn))
    expect(h.refund).not.toHaveBeenCalled()
  }, 30_000)

  it('a Korean question gets the same in Korean', async () => {
    const sent = await send('내년에 이직해도 될까요?', { lang: 'ko' })
    expect(sent.systemPrompt).toContain('자미두수')
    expect(sent.cachedUserContext).toMatch(/\n\[자미두수 명반\]/)
    expect(sent.userPrompt).toMatch(/\[이 질문에 쓸 사실\][^\n]*\n- /)
  }, 30_000)

  it('the way back sends no Zi Wei and the old length', async () => {
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    const sent = await send('Should I change jobs next year?')
    expect(`${sent.systemPrompt}${sent.cachedUserContext}${sent.userPrompt}`).not.toMatch(
      /Zi Wei|ZI WEI/
    )
    expect(sent).toMatchObject({ maxTokens: 10_000, maxContinuations: 2 })
  }, 30_000)

  it('Zi Wei only with both systems, and only with a birth time', async () => {
    for (const sources of [
      { saju: true, astro: false },
      { saju: false, astro: true },
    ]) {
      const sent = await send('Who am I?', { sources })
      expect(`${sent.systemPrompt}${sent.cachedUserContext}${sent.userPrompt}`).not.toMatch(
        /Zi Wei|ZI WEI/
      )
    }
    const noTime = await send('Who am I?', { birthTime: '12:00', birthTimeUnknown: true })
    expect(tables(noTime.cachedUserContext).filter((t) => t.startsWith('ZI WEI'))).toEqual([])
    // Said once, so that the answer does not make one up.
    expect(noTime.cachedUserContext).toMatch(/Birth time unknown/)
    expect(noTime.userPrompt).not.toMatch(/Zi Wei/)
  }, 60_000)

  it('without the Zi Wei tables the rest answers as before, and nothing is said about them', async () => {
    h.noZiwei = true
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const sent = await send('Should I change jobs next year?')
    expect(tables(sent.cachedUserContext)).toEqual(
      expect.arrayContaining(['SAJU BIRTH CHART', 'WESTERN BIRTH CHART'])
    )
    expect(tables(sent.cachedUserContext).filter((t) => t.startsWith('ZI WEI'))).toEqual([])
    expect(sent.userPrompt).toContain('[Facts for this question]')
    expect(sent.userPrompt).not.toMatch(/Zi Wei (?:Life|Career|period|months)/)
    // The birth is not written to the log.
    expect(JSON.stringify(warn.mock.calls)).not.toContain('1996')
  }, 30_000)

  it('a follow-up gets the short memory of a long answer, the same one every time', async () => {
    const turns = (more: Turn[] = []): Turn[] => [
      { role: 'user', content: 'Should I change jobs next year?', sources: BOTH },
      { role: 'assistant', content: LONG_ANSWER, sources: BOTH },
      ...more,
      { role: 'user', content: 'What if I move in March?', sources: BOTH },
    ]
    const next = await send(turns())
    const memory = rememberAnswer(LONG_ANSWER)
    expect(memory.length).toBeLessThan(500)
    expect(next.priorTurns[1].content).toBe(memory)
    expect(next.priorTurns[1].content).toMatch(/Sign between October 8 and October 28, 2027\.$/)
    const later = await send(
      turns([
        { role: 'user', content: 'And the money?', sources: BOTH },
        { role: 'assistant', content: 'Fine.', sources: BOTH },
      ])
    )
    expect(later.priorTurns.slice(0, 2)).toEqual(next.priorTurns)
    expect(later.cachedUserContext).toBe(next.cachedUserContext)
    // The month they name leads, then their matter again with other facts than the first list.
    expect(next.userPrompt).toMatch(/\n- The month they ask about \(March 2027\): /)
    expect(next.userPrompt).not.toMatch(/\n- (?:Core nature|Good time)/)
  }, 60_000)

  it('a follow-up that asks when gets other times than the answer before', async () => {
    const asked = 'Should I open my own shop next summer? I would need a loan too.'
    const listOf = (sent: Sent) =>
      sent.userPrompt
        .slice(sent.userPrompt.indexOf('[Facts for this question]'))
        .split('\n')
        .filter((row) => row.startsWith('- '))
    const first = listOf(await send(asked))
    // The season they name leads, with both of their matters after it.
    expect(first[0]).toMatch(/^- The time they ask about: June to August 2027.* \/ hard then: /)
    expect(first.join('\n')).toMatch(/\n- Work and talent: [\s\S]*\n- Money: /)
    const sent = await send([
      { role: 'user', content: asked, sources: BOTH },
      { role: 'assistant', content: LONG_ANSWER, sources: BOTH },
      { role: 'user', content: 'So when does money get easier?', sources: BOTH },
    ])
    const next = listOf(sent)
    const topics = (rows: string[]) => rows.map((r) => r.split(': ')[0])
    // Money leads although the first answer had it too, with facts it did not have.
    expect(topics(next)[0]).toBe('- Money')
    const facts = (rows: string[]) =>
      rows
        .filter((r) => /^- (?:Money|Work and talent): /.test(r))
        .flatMap((r) => r.replace(/^- [^:]+: /, '').split(/ \/ |, (?![^(]*\))/))
        .map((f) => f.replace(/^(?:Saju|Astrology|Zi Wei) /, ''))
    expect(facts(next).length).toBeGreaterThan(1)
    expect(facts(next).filter((f) => facts(first).includes(f))).toEqual([])
    // The answer may lie past the three years with exact days: ten years, both halves of each.
    expect(topics(next).join()).toMatch(/- The years after that/)
    const years = sent.userPrompt.match(/\n20\d\d, age \d+ \| year .* \| hard: /g)
    expect(years?.length).toBeGreaterThan(6)
    const seasons = (rows: string[]) =>
      rows
        .filter((r) => /\btime(?: |:)[^:]*:? /i.test(r) && !/ten-year/.test(r))
        .map((r) => r.split(/: | \/ /)[1])
    expect(seasons(next).length).toBeGreaterThan(0)
    expect(next.join('\n')).toMatch(/\n- Another good time 1: /)
    expect(seasons(next).filter((s) => seasons(first).includes(s))).toEqual([])
    // The dates of the answer they have read go along, named as read.
    expect(sent.userPrompt).toMatch(
      /\[Dates you already gave\][^\n]*They have read these[^\n]*\n(?:- [^\n]*\n)*- Sign between October 8/
    )
  }, 60_000)

  it('something that happened last week gets the best near day, then the next two or three months', async () => {
    const sent = await send('My ex texted me last week. Should I answer?')
    expect(sent.userPrompt).toMatch(
      /\[Facts for this question\][^\n]*\n- A small step[^\n]*\n- The next two or three months: now to February 2027/
    )
    expect(sent.userPrompt).not.toContain('[MONTHS AND DAYS TO CHOOSE FROM')
  }, 30_000)
})
