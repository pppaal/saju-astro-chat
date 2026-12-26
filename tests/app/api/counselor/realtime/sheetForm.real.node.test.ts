/**
 * The whole request of the counselor for one person in the short form (COUNSELOR_FORM=sheet, the way
 * back from the long form), with the real planet tables: the instruction, the raw tables, the rows a question
 * adds, and what goes with the question. Money is the same code as in route.test.ts; here it is read again
 * because the data in front of it is new. The old form is covered in route.test.ts, the long one in
 * longForm.real.node.test.ts.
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
  noList: false,
  noExactDays: false,
  noAddedRows: false,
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
vi.mock('@/lib/destiny/mustTell', async (original) => {
  const real = await original<typeof import('@/lib/destiny/mustTell')>()
  const buildMustTell: typeof real.buildMustTell = async (...args) => {
    if (h.noList) throw new Error('no pillars for 1996-07-31')
    return real.buildMustTell(...args)
  }
  return { ...real, buildMustTell }
})
vi.mock('@/lib/destiny/skyScan', async (original) => {
  const real = await original<typeof import('@/lib/destiny/skyScan')>()
  const slowExactsIn: typeof real.slowExactsIn = (...args) => {
    if (h.noExactDays) throw new Error('no exact days')
    return real.slowExactsIn(...args)
  }
  return { ...real, slowExactsIn }
})
vi.mock('@/lib/destiny/rawTables/extras', async (original) => {
  const real = await original<typeof import('@/lib/destiny/rawTables/extras')>()
  const buildRawExtras: typeof real.buildRawExtras = async (...args) => {
    if (h.noAddedRows) throw new Error('no added rows')
    return real.buildRawExtras(...args)
  }
  return { ...real, buildRawExtras }
})
vi.mock('@/lib/user/displayName', async (original) => ({
  ...(await original<typeof import('@/lib/user/displayName')>()),
  getUserDisplayName: async () => null,
}))

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { POST } = await import('@/app/api/counselor/realtime/route')
const { logger } = await import('@/lib/logger')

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
/** The list of points the answer must not leave out, and what stands around it. */
const NOTES = /\n\n\[Notes I made before the session\] [^\n]+((?:\n- [^\n]+)+)\n\n([^\n]+)$/
const withoutNotes = (userPrompt: string) => userPrompt.replace(NOTES, '\n\n$2')

describeRealEphemeris('the short form of the counselor for one person', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    store.clear()
    h.can.mockResolvedValue({ allowed: true })
    h.consume.mockResolvedValue({ success: true })
    h.refund.mockResolvedValue({ success: true })
    h.claim.mockResolvedValue(true)
    h.stream.mockImplementation(async () => new NextResponse('ok'))
    return () => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
      Object.assign(h, { noPlanets: false, noList: false, noExactDays: false, noAddedRows: false })
    }
  })

  it('first question: short instruction, every raw table, the question last', async () => {
    const { systemPrompt, cachedUserContext, priorTurns, userPrompt } = await send(
      'Should I change jobs this spring?'
    )
    expect(systemPrompt.length).toBeLessThan(3_000)
    expect(systemPrompt).toMatch(
      /^You're a counselor who has read Korean saju and Western astrology charts for years\. /m
    )
    expect(cachedUserContext).toMatch(/^Female, born Wednesday, July 31, 1996/)
    expect([...cachedUserContext.matchAll(/^\[([A-Z -]+)/gm)].map((m) => m[1].trim())).toEqual([
      ...['SAJU BIRTH CHART', 'TEN-YEAR CYCLES', 'YEARS'],
      ...['WESTERN BIRTH CHART', 'RETURNS OF A LIFETIME', 'PROGRESSIONS'],
      ...['MONTHS', 'DAYS', 'PROGRESSIONS AROUND NOW'],
      ...['YEARLY HOUSE', 'SOLAR RETURN', 'TRANSITS'],
    ])
    expect(cachedUserContext).toContain('Today is Saturday, December 26, 2026.')
    // Every year from birth to 90, 25 months, 40 days.
    const row = (re: RegExp) => cachedUserContext.match(re)?.length
    expect(row(/^\d{4} age \d+ \| /gm)).toBe(91)
    expect(row(/^\d{4}-\d\d-\d\d~\d{4}-\d\d-\d\d \| /gm)).toBeGreaterThanOrEqual(24)
    expect(row(/^\d{4}-\d\d-\d\d [A-Z][a-z]{2} \| /gm)).toBe(40)
    expect(cachedUserContext.length).toBeLessThan(35_000)
    expect(priorTurns).toEqual([])
    expect(userPrompt.trimEnd().endsWith('Should I change jobs this spring?')).toBe(true)
    // What goes with the question: who, the next seven days, the age. No table was asked for.
    expect(userPrompt).toContain('June')
    expect(userPrompt).toMatch(/\[Age today\] 30 \(use as the 'current age' anchor\)\./)
    expect(userPrompt).not.toContain('More of the data')
    expect(withoutNotes(userPrompt).length).toBeLessThan(900)
  }, 30_000)

  it('nothing of the old form is left', async () => {
    const sent = await send('How is my love life in 2030, and what does Saturn say?')
    const data = `${sent.cachedUserContext}\n${sent.userPrompt}`
    expect(data).not.toMatch(
      /<\/?(?:daily|question)_context>|daeun|sibsin|PICKED BY THE CALC|^## /m
    )
    // Nor of the short sheet with its own counting and picks.
    expect(data).not.toMatch(/\[OUR COUNT\]|Good days in|: good time/i)
    // The instruction itself names 'energy' and 'flow' once, as words to leave out.
    expect(data).not.toMatch(/\benerg(?:y|ies)\b|\bflows?\b/i)
    const all = `${sent.systemPrompt}\n${data}`
    // The letters of the tables are Chinese; the instruction has none and asks for none in the answer.
    expect(all).not.toMatch(/[가-힣]/)
    expect(sent.systemPrompt).not.toMatch(/[㐀-鿿]/)
    expect(sent.systemPrompt).toContain('No Chinese characters')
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
      { role: 'user', content: 'October 2029 or March 2030 for the move?', sources: BOTH },
    ])
    expect(next.systemPrompt).toBe(first.systemPrompt)
    expect(next.cachedUserContext).toBe(first.cachedUserContext)
    expect(next.priorTurns).toHaveLength(2)
    const { userPrompt } = next
    expect(userPrompt).toMatch(/\[Dates you already gave\][^\n]*\n- .*March 6 to April 4, 2027\./)
    // Only the dates: no rule on how to write a follow-up.
    expect(userPrompt).not.toContain('[Follow-up]')
    expect(count(userPrompt, 'More of the data, for this question:')).toBe(1)
    expect(userPrompt).toMatch(/\n\[MONTHS\] /)
    for (const month of ['2029-10', '2030-03'])
      expect(userPrompt, month).toMatch(new RegExp(`\\n${month}-\\d\\d~\\d{4}-\\d\\d-\\d\\d \\| `))
    // One or two months come with their days, more than two without.
    expect(userPrompt.match(/^20(?:29-10|30-03)-\d\d [A-Z][a-z]{2} \| /gm)).toHaveLength(62)
    const more = (await send('April, May or June 2029 for the move?')).userPrompt
    expect(more).toMatch(/\n\[MONTHS\] /)
    expect(more).not.toMatch(/\n\[DAYS\] /)
    expect(userPrompt).not.toContain('[Scope for THIS answer]')
    expect(userPrompt.indexOf('More of the data')).toBeLessThan(userPrompt.indexOf('for the move?'))
    // What the tables hold already is not sent again.
    expect((await send('How is 2027 for the move?')).userPrompt).not.toContain('More of')
  })

  it('the points that must come up stand right before the question, outside the stored part', async () => {
    const q = 'Should I change jobs this spring?'
    const sent = await send(q)
    const [, list, last] = NOTES.exec(sent.userPrompt) ?? []
    expect(last).toBe(q)
    expect(list).toMatch(/\n- Work and talent: Saju [^\n]+ \/ Astrology /)
    expect(list).toMatch(/\n- Good time 1: /)
    expect(sent.cachedUserContext).not.toContain('Notes I made before the session')
    expect((await send(q)).userPrompt).toBe(sent.userPrompt)
    // With a file: the file first, then the list, then the question.
    const filed = await send(q, { cvText: 'Ten years of teaching.' })
    expect(NOTES.exec(filed.userPrompt)?.[2]).toBe(q)
    expect(filed.userPrompt.indexOf('</attached_file>')).toBeLessThan(
      filed.userPrompt.indexOf('Notes I made')
    )
  })

  it('a follow-up gets only the points the question before did not have', async () => {
    const topics = (s: Sent) =>
      [...(NOTES.exec(s.userPrompt)?.[1] ?? '').matchAll(/\n- ([^:]+): /g)].map((m) => m[1])
    const first = topics(await send('Can you read my chart?'))
    const chat = (sources: Sources): Turn[] => [
      { role: 'user', content: 'Can you read my chart?', sources },
      { role: 'assistant', content: 'You like to finish what you start.', sources },
      { role: 'user', content: 'When will I meet someone?', sources: BOTH },
    ]
    const next = topics(await send(chat(BOTH)))
    expect(first).toContain('Love and partner')
    expect(next).not.toContain('Love and partner')
    expect(next).toContain('What they are like in love')
    // The answer before read astrology only, and the model does not see it: nothing was told yet.
    expect(topics(await send(chat({ saju: false, astro: true })))).toContain('Love and partner')
  })

  it('no list: a greeting, a question about nothing here, love under 18', async () => {
    for (const q of ['Hi there', 'What should I have for lunch?'])
      expect((await send(q)).userPrompt, q).not.toContain('Notes I made')
    const young = { birthDate: '2011-07-31' }
    expect((await send('When will I get a boyfriend?', young)).userPrompt).not.toContain('Notes I')
    expect(NOTES.exec((await send('Who am I?', young)).userPrompt)?.[1]).not.toMatch(
      /love|partner|marri/i
    )
  })

  it('a crisis never reaches the model, so there is no list', async () => {
    await post([{ role: 'user', content: 'I want to kill myself. Will I have money?' }])
    expect(h.stream).not.toHaveBeenCalled()
  })

  it('the list cannot be made: the answer goes out, one line in the log without the birthday', async () => {
    const warn = vi.spyOn(logger, 'warn')
    h.noList = true
    const { userPrompt, cachedUserContext } = await send('Will I have money?').finally(() => {
      h.noList = false
    })
    expect(userPrompt).not.toContain('Notes I made')
    expect(userPrompt.trimEnd().endsWith('Will I have money?')).toBe(true)
    expect(cachedUserContext).toContain('[SAJU BIRTH CHART]')
    const lines = warn.mock.calls.filter(([message]) => String(message).includes('must-tell'))
    expect(lines).toHaveLength(1)
    expect(JSON.stringify(lines)).not.toMatch(/1996|money/)
    warn.mockRestore()
  })

  it('a table is missing: its note goes out and no list, which could name what is not there', async () => {
    h.noAddedRows = true
    const { userPrompt } = await send('Will I have money in 2030?')
    expect(userPrompt).toContain('[Data note] Could not be calculated this time: ')
    expect(userPrompt).not.toContain('Notes I made')
    h.noAddedRows = false
    expect((await send('Will I have money in 2030?')).userPrompt).toMatch(NOTES)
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
      /saju|yang wood|ten god|\[(?:MONTHS|DAYS)\]|[㐀-鿿]/i
    )
    const saju = await send('Will I be happy?', { sources: { saju: true, astro: false } })
    expect(`${saju.systemPrompt}\n${saju.cachedUserContext}\n${saju.userPrompt}`).not.toMatch(
      /astrolog|Jupiter|Saturn|house \d|\[TRANSITS/i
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
  ])(
    'born %s: the age line and the tables read the same day',
    async (birthDate, now, age, next) => {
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
    }
  )

  it('a Korean question gets Korean data and a Korean instruction', async () => {
    const sent = await send('이직해도 될까요?', { lang: 'ko' })
    expect(sent.systemPrompt).toContain('사주와 서양 점성술')
    expect(sent.systemPrompt.length).toBeLessThan(1_700)
    expect(sent.cachedUserContext).toMatch(/^여자, 1996년 7월 31일 수요일 출생/)
    expect(sent.cachedUserContext).toMatch(/\n일주: [㐀-鿿]{2}\([가-힣]{2}\) \| 일간 \/ /)
    expect(sent.cachedUserContext).not.toMatch(/기운|흐름|에너지/)
  })

  it('one side cannot be built: said once, the other side answers', async () => {
    h.noPlanets = true
    const { cachedUserContext, userPrompt } = await send('Should I move in 2033?')
    expect(cachedUserContext).toContain('[SAJU BIRTH CHART]')
    expect(cachedUserContext).not.toMatch(/\[(?:WESTERN|TRANSITS|SOLAR)/)
    // One line for the side that is gone, none for each of its tables, and the added rows of the other.
    expect(count(userPrompt, '[Data note]')).toBe(1)
    expect(userPrompt).toMatch(/\n\[MONTHS\] /)
  })

  it('nothing could be calculated: no answer and no charge', async () => {
    h.noPlanets = true
    const sources = { saju: false, astro: true }
    const res = await post([{ role: 'user', content: 'Should I move?' }], { sources })
    expect(res.status).toBe(500)
    expect(h.stream).not.toHaveBeenCalled()
    expect(h.consume).not.toHaveBeenCalled()
    expect([...store.keys()].filter((key) => key.startsWith('counselor:sheet:'))).toEqual([])
    // The next question is counted anew.
    h.noPlanets = false
    await send('Should I move?', { sources })
  })

  it('a timing table that is missing is named beside the question, and the alarm hears of it', async () => {
    const error = vi.spyOn(logger, 'error')
    h.noExactDays = true
    const { cachedUserContext, userPrompt } = await send('Should I move?')
    expect(cachedUserContext).toContain('[SOLAR RETURN]')
    expect(cachedUserContext).not.toMatch(/\[TRANSITS|Data note/)
    expect(userPrompt).toMatch(
      /\[Data note\] Could not be calculated this time: TRANSITS\. Say nothing from it[^\n]*\n\n/
    )
    expect(userPrompt.trimEnd().endsWith('Should I move?')).toBe(true)
    expect(error.mock.calls).toEqual([
      [
        expect.stringContaining('[counselor data]'),
        { tables: 'transits', situation: 'one person, en, saju+astro' },
      ],
    ])
    expect(h.consume).toHaveBeenCalledTimes(1)
    // In Korean, too, and gone with the next good calculation.
    const ko = await send('이사해도 될까요?', { lang: 'ko' })
    expect(ko.userPrompt).toContain('[데이터 안내] 이번에 계산하지 못한 자료: 트랜짓. ')
    h.noExactDays = false
    store.clear()
    expect((await send('Should I move?')).userPrompt).not.toContain('Data note')
    error.mockRestore()
  })

  it('a whole stored copy is read, a damaged one is thrown away and made new', async () => {
    const warn = vi.spyOn(logger, 'warn')
    const { cachedUserContext: whole } = await send('Should I move?')
    expect((await send('Should I move?')).cachedUserContext).toBe(whole)
    expect(warn).not.toHaveBeenCalled()
    const [key, text] = [...store].find(([k]) => k.includes(':birth:'))!
    store.set(key, String(text).replace(/\n\n\[YEARS\][^]*?(?=\n\n)/, ''))
    expect((await send('Should I move?')).cachedUserContext).toBe(whole)
    expect(store.get(key)).toBe(text)
    expect(warn.mock.calls).toEqual([
      [expect.stringContaining('damaged copy'), { tables: 'years' }],
    ])
    warn.mockRestore()
  })

  it('rows for the time they asked about that are missing are named as such', async () => {
    const whole = await send('Should I move in 2033?')
    expect(whole.userPrompt).toMatch(/\n\[TRANSITS, /)
    expect(whole.userPrompt).not.toContain('Data note')
    h.noExactDays = true
    const { cachedUserContext, userPrompt } = await send('Should I move in 2034?')
    expect(cachedUserContext).toBe(whole.cachedUserContext)
    expect(userPrompt).toMatch(/\n\[MONTHS\] /)
    expect(userPrompt).toContain(
      '[Data note] Could not be calculated this time: TRANSITS (for the time asked about). '
    )
    const error = vi.spyOn(logger, 'error')
    h.noAddedRows = true
    expect((await send('Should I move in 2035?')).userPrompt).toContain(
      '[Data note] Could not be calculated this time: the rows for the time asked about. '
    )
    expect(error.mock.calls).toEqual([
      [expect.stringContaining('raw extras failed'), { err: 'no added rows' }],
    ])
    error.mockRestore()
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
