/**
 * The whole request of the counselor for two people in the long form, the one that goes out when nothing is
 * set, with the real planet tables. What it shares with the short form is covered in
 * sheetForm.real.node.test.ts.
 *
 * @vitest-environment node
 */
import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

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
  consume: vi.fn(),
  refund: vi.fn(),
  claim: vi.fn(),
  release: vi.fn(),
  noZiwei: false,
  asker: null as string | null,
}))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: h.stream }))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({ context: { userId: 'user-1', locale: 'en' } }),
  createAuthenticatedGuard: () => ({}),
  withApiMiddleware: (handler: (req: Request) => unknown) => handler,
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
    if (h.noZiwei) throw new Error('no chart for 1984-08-17')
    return real.calculateZiweiChart(...args)
  }
  return { ...real, calculateZiweiChart }
})
vi.mock('@/lib/credits/creditService', () => ({ consumeCredits: h.consume }))
vi.mock('@/lib/credits/creditRefund', () => ({ refundCredits: h.refund }))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: () => ({ keyFor: () => 'idem', claim: h.claim, release: h.release }),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/user/displayName', async (original) => ({
  ...(await original<typeof import('@/lib/user/displayName')>()),
  getUserDisplayName: async () => h.asker,
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { POST } = await import('@/app/api/compatibility/counselor/route')
const { POST: warm } = await import('@/app/api/compatibility/counselor/warm/route')
const { CREDIT_COSTS } = await import('@/lib/config/creditCosts')
const { rememberAnswer } = await import('@/lib/counselor/priorAnswer')
const { SOFT_STOP_MS } = await import('@/lib/counselor/streamLimits')
const { logger } = await import('@/lib/logger')
const { prisma } = await import('@/lib/db/prisma')

type AnswerEnd = import('@/lib/llm/claudeSSE').AnswerEnd
type Sources = { saju: boolean; astro: boolean }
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
// Made-up births.
const PLACE = { timeZone: 'America/Chicago', latitude: 41.8781, longitude: -87.6298 }
const LEO = { name: 'Leo', date: '1984-08-17', time: '09:15', gender: 'male', ...PLACE }
const JUNE = { name: 'June', date: '1986-05-02', time: '21:40', gender: 'female', ...PLACE }
const BOTH = { saju: true, astro: true }
const post = (turns: string[], over: object = {}) =>
  POST(
    new NextRequest('http://localhost/api/compatibility/counselor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persons: [LEO, { ...JUNE, relation: 'lover' }],
        lang: 'en',
        sources: BOTH,
        userTimezone: 'America/Chicago',
        turnId: 'turn-1',
        messages: turns.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content })),
        ...over,
      }),
    })
  )
const send = async (turns: string | string[], over: object = {}): Promise<Sent> => {
  const res = await post([turns].flat(), over)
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

const whole = (s: Sent) => `${s.systemPrompt}\n${s.cachedUserContext}\n${s.userPrompt}`
const count = (text: string, part: string) => text.split(part).length - 1

describeRealEphemeris('the long form of the counselor for two people', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    // The route leaves the planets out in the test environment.
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('COUNSELOR_FORM', '')
    store.clear()
    h.consume.mockResolvedValue({ success: true, remaining: 9 })
    h.refund.mockResolvedValue({ success: true })
    h.claim.mockResolvedValue(true)
    h.stream.mockImplementation(async () => new Response('ok'))
    return () => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
      Object.assign(h, { noZiwei: false, asker: null })
    }
  })

  it('goes out by default: long instruction, Zi Wei of both, room for a long answer', async () => {
    const sent = await send('Should we get married next year?')
    expect(sent.systemPrompt).toContain('Zi Wei')
    expect(count(sent.cachedUserContext, 'ZI WEI BIRTH CHART]')).toBe(2)
    expect(sent).toMatchObject({
      maxTokens: 32_000,
      maxContinuations: 1,
      maxTotalOutputChars: 60_000,
      deadlineAt: Date.now() + SOFT_STOP_MS,
    })
    expect(sent.cachedUserContext).toContain('[MONTHS AND DAYS TO CHOOSE FROM]')
    // Both people, month by month, inside every named time.
    for (const name of ['Leo', 'June'])
      for (const row of ['saju months', 'Zi Wei months'])
        expect(sent.cachedUserContext, `${name} ${row}`).toContain(`\n${name} ${row}: `)
    expect(sent.cachedUserContext).toMatch(
      /\n- Marriage: [^\n]*Zi Wei Leo Spouse Palace: [^\n]*June Spouse Palace: /
    )
    expect(sent.userPrompt.trimEnd().endsWith('Should we get married next year?')).toBe(true)
    expect(whole(sent)).not.toMatch(/[가-힣]|\{[AB]\}/)
    expect(h.consume).toHaveBeenCalledTimes(1)
    expect(h.consume.mock.calls[0]).toContain(CREDIT_COSTS.compatibilityTurn)
    expect(h.refund).not.toHaveBeenCalled()
  }, 30_000)

  it('a finished answer is checked against the calculation of both people', async () => {
    const sent = await send('Should we get married next year?')
    const right = 'Leo has the Sun in Leo. Saturday, October 9, 2027 suits you both.\n'
    const line = await checked(sent, right)
    expect(line).toMatchObject({
      counselor: 'couple',
      form: 'long',
      lang: 'en',
      question: 1,
      charts: { saju: 2, western: 2, ziwei: 2 },
      unavailable: [],
      missing: [],
      menu: true,
      memory: 0,
      check: { checked: true, found: {} },
      end: 'whole',
    })
    // Nothing about the two or the question.
    expect(JSON.stringify(line)).not.toMatch(/June|Leo|Chicago|198[46]|09:15|married|user-1|turn-1/)
    const wrong = 'Leo has the Sun in Virgo. Sunday, October 9, 2027 suits you both.\n'
    expect(await checked(sent, wrong)).toMatchObject({
      check: { found: { sign: 1, weekday: 1 }, calls: 0 },
    })
    vi.stubEnv('COUNSELOR_CHECK', 'off')
    expect((await send('Should we get married next year?')).gate).toBeUndefined()
  }, 30_000)

  it('what they wrote before about the same two goes with a new talk, once it is switched on', async () => {
    const find = vi.mocked(prisma.counselorChatSession.findMany)
    const row = (persons: unknown[], content: string) => ({
      messages: [
        { role: 'user', content },
        { role: 'assistant', content: 'ANSWER' },
      ],
      meta: { persons },
      lastMessageAt: new Date('2026-12-20T18:00:00Z'),
      updatedAt: new Date('2026-12-20T18:00:00Z'),
    })
    find.mockResolvedValue([
      row([LEO, { ...JUNE, name: 'Ann' }], 'about somebody else'),
      row([LEO, JUNE], 'She wants a house and I want to rent'),
    ] as never)
    const asked = 'Should we get married next year?'
    const off = await send(asked)
    expect(find).not.toHaveBeenCalled()
    vi.stubEnv('COUNSELOR_MEMORY', 'on')
    const on = await send(asked)
    const block = on.userPrompt.match(/\[What they said before\][\s\S]*?\n\n/)![0]
    expect(block).toContain('- 2026-12-20: "She wants a house and I want to rent"')
    expect(on.userPrompt).not.toMatch(/ANSWER|about somebody else/)
    expect(on.userPrompt.replace(block, '')).toBe(off.userPrompt)
    expect(on.cachedUserContext).toBe(off.cachedUserContext)
    expect(on.systemPrompt).toBe(off.systemPrompt)
  }, 30_000)

  it('what is counted when the counselor is opened is what the first question reads', async () => {
    const { name: _leo, ...leo } = LEO
    const { name: _june, ...june } = JUNE
    const opened = await warm(
      new NextRequest('http://localhost/api/compatibility/counselor/warm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persons: [leo, { ...june, relation: 'lover' }],
          lang: 'en',
          sources: BOTH,
          userTimezone: 'America/Chicago',
        }),
      })
    )
    expect(await opened.json()).toEqual({ ok: true })
    const counted = new Map(store)
    expect(counted.size).toBeGreaterThan(1)
    await send('When is a good time for a wedding?')
    expect([...store.keys()].filter((key) => !counted.has(key))).toEqual([])
    // Read, not written again.
    for (const [key, value] of counted) expect(store.get(key), key).toBe(value)
  }, 60_000)

  it('home and money are there for both, whatever they ask', async () => {
    const sent = await send('We keep getting grumpy about the same thing. Is this going anywhere?')
    expect(sent.cachedUserContext).toMatch(
      /\n- Home and money together: [^\n]*Zi Wei Leo Property Palace: [^\n]*June Property Palace: /
    )
    expect(sent.cachedUserContext).toMatch(/\n## Arguing\n- Where the arguments start: /)
    expect(sent.userPrompt).not.toMatch(/\[Facts for|\n- /)
    const other = await send('Should we move in together this summer?')
    expect(other.cachedUserContext).toBe(sent.cachedUserContext)
  }, 30_000)

  it('the way back sends no Zi Wei and the old length', async () => {
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    const sent = await send('Should we get married next year?')
    expect(whole(sent)).not.toMatch(/Zi Wei|ZI WEI/)
    expect(sent).toMatchObject({ maxTokens: 10_000, maxContinuations: 2 })
  }, 30_000)

  // A long answer compares the two on every line: without a name nobody knows whose line it is.
  it('in Korean both are called by name where they are compared; the short form keeps its own line', async () => {
    h.asker = 'June'
    const first = async () =>
      (await send('우리 내년에 결혼해도 돼?', { lang: 'ko' })).userPrompt.split('\n\n')[0]
    expect(await first()).toBe(
      `[호출자(질문자)] June — 묻는 사람이고, 지금 마주 앉아 있는 사람이에요. 표에 적힌 "June 님"은 모두 이 사람이에요. 둘 중 한 사람이면, 이 사람에게만 하는 말에서는 이름을 빼고("먼저 말하는 편이시죠"), 두 사람을 견주거나 누구 이야기인지 헷갈릴 수 있을 때는 둘 다 이름에 "님"을 붙여 말해요("June 님은 먼저 말하는 편이고 …"). 이름 대신 다른 말로 부르지 않고, 높임말은 사람에게만 써요. 상대는 이름에 "님"을 붙여요. 인사로 열지 않아요.`
    )
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    expect(await first()).toBe(
      `[호출자(질문자)] June — 묻는 사람이고, 지금 마주 앉아 있는 사람이에요. 둘 중 한 사람이면 "June 님"은 처음 한 번만 부르고, 그다음부터는 앞에 있는 사람에게 말할 때처럼 이름 없이 말해요("June 님은 먼저 말하는 편"이 아니라 "먼저 말하는 편이시죠"). 표에 적힌 "June 님"은 모두 이 사람이에요. 상대는 이름에 "님"을 붙이되, 누구 이야기인지 알 수 있으면 자꾸 되풀이하지 않아요. 인사로 열지 않아요.`
    )
  }, 30_000)

  it('one birth time unknown: the chart of the other one only', async () => {
    const sent = await send('Should we get married next year?', {
      persons: [LEO, { ...JUNE, time: '', timeUnknown: true, relation: 'lover' }],
    })
    expect(count(sent.cachedUserContext, 'ZI WEI BIRTH CHART]')).toBe(1)
    expect(sent.cachedUserContext).toContain('\nLeo Zi Wei months: ')
    expect(sent.cachedUserContext).not.toContain('\nJune Zi Wei months: ')
  }, 30_000)

  it('without the Zi Wei tables the rest answers as before', async () => {
    h.noZiwei = true
    const sent = await send('Should we get married next year?')
    expect(sent.cachedUserContext).not.toContain('ZI WEI BIRTH CHART]')
    expect(sent.cachedUserContext).toContain('[Facts and times, part by part]')
    expect(sent.cachedUserContext).not.toMatch(/Zi Wei (?:Leo|June|months)/)
  }, 30_000)

  it('a follow-up gets the short memory of a long answer and the same facts', async () => {
    const answer = `# Yes\n\nMarry in spring 2028.\n\n## You two\n\nYou talk late. ${'This one only fills the room. '.repeat(500)}\n\n## The end\n\nTalk it over in May 2027.`
    const next = await send(['Should we get married next year?', answer, 'Why do we fight?'])
    expect(next.priorTurns).toEqual([
      { role: 'user', content: 'Should we get married next year?' },
      { role: 'assistant', content: rememberAnswer(answer) },
    ])
    expect(next.priorTurns[1].content.length).toBeLessThan(500)
    expect(next.cachedUserContext).toBe(
      (await send('Should we get married next year?')).cachedUserContext
    )
  }, 60_000)
})
