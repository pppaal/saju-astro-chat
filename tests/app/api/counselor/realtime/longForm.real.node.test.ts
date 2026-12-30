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
const { prisma } = await import('@/lib/db/prisma')

type AnswerEnd = import('@/lib/llm/claudeSSE').AnswerEnd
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
  gate?: (source: ReadableStream<string>) => ReadableStream<string>
  onEnd?: (end: AnswerEnd) => void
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

const NO_TOKENS = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
/** The line in the log when the model writes this text (COUNSELOR_CHECK=count). */
const checked = async (sent: Sent, answer: string) => {
  const info = vi.spyOn(logger, 'info')
  const source = new ReadableStream<string>({
    start(c) {
      for (const piece of answer.match(/[\s\S]{1,7}/g)!) c.enqueue(piece)
      c.close()
    },
  })
  let shown = ''
  for await (const piece of sent.gate!(source)) shown += piece
  expect(shown).toBe(answer)
  // The answer has ended: one line of counts, and no text of it.
  sent.onEnd!({ end: 'whole', chars: answer.length, firstMs: 9, calls: 1, tokens: NO_TOKENS })
  const line = info.mock.calls.find(([m]) => m === '[counselor-answer]')
  info.mockRestore()
  return line?.[1]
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
    // The facts and times of every part of life are in the stored block, the question alone comes after it.
    const [menu, days] = [
      '[Facts and times, part by part]',
      '[MONTHS AND DAYS TO CHOOSE FROM]',
    ].map((x) => sent.cachedUserContext.indexOf(x))
    expect(days).toBeGreaterThan(sent.cachedUserContext.indexOf('[ZI WEI MONTHS]'))
    // The months the parts point back to stand above them.
    expect(menu).toBeGreaterThan(days)
    expect(sent.cachedUserContext).toMatch(/\n- Core nature: Saju [^\n]+ \/ Zi Wei Life Palace: /)
    expect(sent.userPrompt).not.toMatch(/\n- |\[Facts for/)
    expect(sent.userPrompt.trimEnd().endsWith('next year?')).toBe(true)
    const all = `${sent.systemPrompt}\n${sent.cachedUserContext}\n${sent.userPrompt}`
    expect(all).not.toMatch(/[가-힣]/)
    // Charged once, with the price of one question.
    expect(h.consume).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(h.consume.mock.calls[0])).toContain(String(CREDIT_COSTS.counselorTurn))
    expect(h.refund).not.toHaveBeenCalled()
  }, 30_000)

  it('a finished answer is checked against the calculation of this person', async () => {
    const sent = await send('Should I change jobs next year?')
    const right = 'Your Sun is in Leo. Friday, October 8, 2027 is a good day to ask.\n'
    const line = await checked(sent, right)
    expect(line).toMatchObject({
      counselor: 'one',
      form: 'long',
      lang: 'en',
      question: 1,
      charts: { saju: 1, western: 1, ziwei: 1 },
      unavailable: [],
      missing: [],
      menu: true,
      memory: 0,
      check: { checked: true, found: {} },
      end: 'whole',
    })
    // Nothing about the person or the question.
    expect(JSON.stringify(line)).not.toMatch(/June|Chicago|1996|07-31|12:15|jobs|user-1|turn-1/)
    const wrong = 'Your Sun is in Virgo. Monday, October 8, 2027 is a good day to ask.\n'
    expect(await checked(sent, wrong)).toMatchObject({
      check: { found: { sign: 1, weekday: 1 }, calls: 0 },
    })
    // A third language, or the check switched off: nothing between the model and the screen.
    expect((await send('¿Debería cambiar de trabajo el próximo año?')).gate).toBeUndefined()
    vi.stubEnv('COUNSELOR_CHECK', 'off')
    expect((await send('Should I change jobs next year?')).gate).toBeUndefined()
  }, 30_000)

  it('what they wrote before goes with the question of a new talk, once it is switched on', async () => {
    const find = vi.mocked(prisma.counselorChatSession.findMany)
    const { name, birthDate, birthTime, gender } = BODY
    find.mockResolvedValue([
      {
        messages: [
          { role: 'user', content: 'My boss Dana reads my mail' },
          { role: 'assistant', content: 'ANSWER' },
        ],
        meta: { subject: { name, birthDate, birthTime, gender } },
        lastMessageAt: new Date('2026-12-20T18:00:00Z'),
        updatedAt: new Date('2026-12-20T18:00:00Z'),
      },
    ] as never)
    const asked = 'Should I change jobs next year?'
    const off = await send(asked)
    expect(find).not.toHaveBeenCalled()
    vi.stubEnv('COUNSELOR_MEMORY', 'on')
    const on = await send(asked)
    const block = on.userPrompt.match(/\[What they said before\][\s\S]*?\n\n/)![0]
    expect(block).toContain('- 2026-12-20: "My boss Dana reads my mail"')
    expect(block).not.toContain('ANSWER')
    // Only this block is new, and the stored part of the request is the same for every talk.
    expect(on.userPrompt.replace(block, '')).toBe(off.userPrompt)
    expect(on.cachedUserContext).toBe(off.cachedUserContext)
    expect(on.systemPrompt).toBe(off.systemPrompt)
    // Inside a talk the talk itself is the memory.
    find.mockClear()
    const next = await send([
      { role: 'user', content: asked },
      { role: 'assistant', content: 'Yes.' },
      { role: 'user', content: 'Why?' },
    ])
    expect(next.userPrompt).not.toContain('What they said before')
    expect(find).not.toHaveBeenCalled()
  }, 30_000)

  it('a Korean question gets the same in Korean', async () => {
    const sent = await send('내년에 이직해도 될까요?', { lang: 'ko' })
    expect(sent.systemPrompt).toContain('자미두수')
    expect(sent.cachedUserContext).toMatch(/\n\[자미두수 명반\]/)
    expect(sent.cachedUserContext).toMatch(/\n\[부분마다 뽑아 둔 사실과 때\]/)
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
    expect(noTime.cachedUserContext.match(/.*Zi Wei.*/g)).toEqual([
      'No Zi Wei Dou Shu chart: it needs the birth time.',
    ])
  }, 60_000)

  it('without the Zi Wei tables the rest answers as before, and nothing is said about them', async () => {
    h.noZiwei = true
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const sent = await send('Should I change jobs next year?')
    expect(tables(sent.cachedUserContext)).toEqual(
      expect.arrayContaining(['SAJU BIRTH CHART', 'WESTERN BIRTH CHART'])
    )
    expect(tables(sent.cachedUserContext).filter((t) => t.startsWith('ZI WEI'))).toEqual([])
    expect(sent.cachedUserContext).toContain('[Facts and times, part by part]')
    expect(sent.cachedUserContext).not.toMatch(/Zi Wei (?:Life|Career|period|months)/)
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
    // The dates of the answer they have read go along, named as read.
    expect(next.userPrompt).toMatch(
      /\[Dates you already gave\][^\n]*They have read these[^\n]*\n(?:- [^\n]*\n)*- Sign between October 8/
    )
  }, 60_000)

  it('no wording of a question changes what the AI gets: it reads the question itself', async () => {
    const asked = [
      'Should I change jobs next year?',
      'why is my bank account always empty lol, when can I breathe',
      'my ex texted me last week. do I answer?',
      'hm',
    ]
    const sent: Sent[] = []
    for (const q of asked) sent.push(await send(q))
    expect(new Set(sent.map((s) => s.cachedUserContext)).size).toBe(1)
    // What stands before the question is the same as well.
    expect(new Set(sent.map((s, i) => s.userPrompt.replace(asked[i], ''))).size).toBe(1)
  }, 60_000)
})
