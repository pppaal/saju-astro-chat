/**
 * The whole request of the counselor for two people in the short form (COUNSELOR_FORM=sheet, the way
 * back from the long form), with the real planet tables: the instruction, the raw tables of both people, the
 * rows a question adds, and what goes with the question. Money is the same code as in route.test.ts; here it
 * is read again because the data in front of it is new. The old form is covered in the other files of this
 * folder, the long one in longForm.real.node.test.ts.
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
  noPlanets: false,
  noList: false,
  noExactDays: false,
  noAddedRows: false,
  asker: null as string | null,
}))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: h.stream }))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({ context: { userId: 'user-1', locale: 'en' } }),
  createAuthenticatedGuard: () => ({}),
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
vi.mock('@/lib/compatibility/coupleMustTell', async (original) => {
  const real = await original<typeof import('@/lib/compatibility/coupleMustTell')>()
  const buildCoupleMustTell: typeof real.buildCoupleMustTell = async (...args) => {
    if (h.noList) throw new Error('no pillars for 1984-08-17')
    return real.buildCoupleMustTell(...args)
  }
  return { ...real, buildCoupleMustTell }
})
vi.mock('@/lib/destiny/skyScan', async (original) => {
  const real = await original<typeof import('@/lib/destiny/skyScan')>()
  const slowExactsIn: typeof real.slowExactsIn = (...args) => {
    if (h.noExactDays) throw new Error('no exact days')
    return real.slowExactsIn(...args)
  }
  return { ...real, slowExactsIn }
})
vi.mock('@/lib/compatibility/coupleRawTables', async (original) => {
  const real = await original<typeof import('@/lib/compatibility/coupleRawTables')>()
  const buildCoupleRawExtras: typeof real.buildCoupleRawExtras = async (...args) => {
    if (h.noAddedRows) throw new Error('no added rows')
    return real.buildCoupleRawExtras(...args)
  }
  return { ...real, buildCoupleRawExtras }
})
vi.mock('@/lib/credits/creditService', () => ({ consumeCredits: h.consume }))
vi.mock('@/lib/credits/creditRefund', () => ({ refundCredits: h.refund }))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: () => ({ keyFor: () => 'idem', claim: h.claim, release: h.release }),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/user/displayName', () => ({ getUserDisplayName: async () => h.asker }))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { POST } = await import('@/app/api/compatibility/counselor/route')
const { logger } = await import('@/lib/logger')

type Sources = { saju: boolean; astro: boolean }
interface Sent {
  systemPrompt: string
  cachedUserContext: string
  priorTurns: Array<{ role: string; content: string }>
  userPrompt: string
  onFailure?: () => Promise<unknown>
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
/** The list of points the answer must not leave out, and the question after it. */
const NOTES = /\n\n\[Notes I made before the session\] [^\n]+((?:\n- [^\n]+)+)\n\n([^\n]+)$/
const whole = (s: Sent) => `${s.systemPrompt}\n${s.cachedUserContext}\n${s.userPrompt}`

describeRealEphemeris('the short form of the counselor for two people', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    // The route leaves the planets out in the test environment.
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('COUNSELOR_FORM', 'sheet')
    store.clear()
    h.consume.mockResolvedValue({ success: true, remaining: 9 })
    h.refund.mockResolvedValue({ success: true })
    h.claim.mockResolvedValue(true)
    h.stream.mockImplementation(async () => new Response('ok'))
    return () => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
      Object.assign(h, {
        noPlanets: false,
        noList: false,
        noExactDays: false,
        noAddedRows: false,
        asker: null,
      })
    }
  })

  it('first question: short instruction, the raw tables of both, the question last', async () => {
    const { systemPrompt, cachedUserContext, priorTurns, userPrompt } = await send(
      'Should we get married next year?'
    )
    // The safety line is one text in every form; since it also forbids dates for surgery and the like it is longer.
    expect(systemPrompt.length).toBeLessThan(3_400)
    expect(systemPrompt).toMatch(
      /^You're a counselor who has read Korean saju and Western astrology charts for years\. /m
    )
    expect(systemPrompt).toContain(
      'Talk only to the person asking, and call the other one by name.'
    )
    expect(
      systemPrompt.match(/never joint counseling\. Never take a side on parting\./g)
    ).toHaveLength(1)
    expect(cachedUserContext).toMatch(
      /^Leo \(the one who asks\): Male, born Friday, August 17, 1984[^\n]*\nJune: Female, born Friday, May 2, 1986/
    )
    const heads = [...cachedUserContext.matchAll(/^\[([A-Za-z,: -]+)/gm)].map((m) => m[1].trim())
    const birth = [
      ...['SAJU BIRTH CHART', 'TEN-YEAR CYCLES', 'YEARS'],
      ...['WESTERN BIRTH CHART', 'RETURNS OF A LIFETIME'],
    ]
    const now = [
      ...['MONTHS', 'DAYS', 'PROGRESSIONS AROUND NOW, one day for one year'],
      ...['YEARLY HOUSE', 'SOLAR RETURN', 'TRANSITS, exact days'],
    ]
    const of = (name: string, tables: string[]) => tables.map((t) => `${name}: ${t}`)
    expect(heads).toEqual([
      ...[...of('Leo', birth), ...of('June', birth)],
      ...['BETWEEN THE TWO, SAJU', 'BETWEEN THE TWO, WESTERN ASTROLOGY'],
      ...[...of('Leo', now), ...of('June', now)],
    ])
    expect(cachedUserContext).toContain('Today is Saturday, December 26, 2026.')
    expect(cachedUserContext).not.toMatch(/\{[AB]\}/)
    expect(cachedUserContext.length).toBeLessThan(42_000)
    expect(priorTurns).toEqual([])
    expect(userPrompt.trimEnd().endsWith('Should we get married next year?')).toBe(true)
    // No table was asked for: only the next seven days go with the question.
    expect(userPrompt.replace(NOTES, '\n\n$2').length).toBeLessThan(600)
  }, 30_000)

  it('nothing of the old form is left', async () => {
    const sent = await send('What about 2030 for a wedding, and what does Saturn say?')
    const data = `${sent.cachedUserContext}\n${sent.userPrompt}`
    expect(data).not.toMatch(/^(?:==|##) |daeun|sibsin|\[Meta\]|\[Follow-up\]/m)
    // The instruction itself names 'energy' and 'flow' once, as words to leave out.
    expect(data).not.toMatch(/\benerg(?:y|ies)\b|\bflows?\b/i)
    // Nor of the short sheet with its own counting and picks.
    expect(data).not.toMatch(/\[OUR COUNT\]|Good days in|\n- Wedding/i)
    // The letters of the tables are Chinese; the instruction has none and asks for none in the answer.
    expect(whole(sent)).not.toMatch(/[가-힣]/)
    expect(sent.systemPrompt).not.toMatch(/[㐀-鿿]/)
    // The year they ask about, month by month and for both.
    for (const name of ['Leo', 'June']) {
      const months = sent.userPrompt.split(`\n[${name}: MONTHS]`)[1].split('\n\n')[0]
      expect(months.match(/\n2030-\d\d-\d\d~/g), name).toHaveLength(12)
    }
    // Eclipses come along only when the question names them, not for every planet.
    expect(sent.userPrompt).not.toContain('ECLIPSES')
    const eclipse = await send('Do the eclipses touch us?')
    expect(eclipse.userPrompt).toMatch(/\n\[June: ECLIPSES/)
  })

  it('a follow-up: the same stored start, the dates given, the rows of both people', async () => {
    const first = await send('Should we get married?')
    const next = await send([
      'Should we get married?',
      'Yes. Your good time is July 7 to August 6, 2027.',
      'What about October 2029?',
    ])
    expect(next.systemPrompt).toBe(first.systemPrompt)
    expect(next.cachedUserContext).toBe(first.cachedUserContext)
    expect(next.priorTurns).toHaveLength(2)
    const { userPrompt } = next
    expect(userPrompt).toMatch(/\[Dates you already gave\][^\n]*\n- .*July 7 to August 6, 2027\./)
    expect(userPrompt.split('More of the data, for this question:')).toHaveLength(2)
    for (const name of ['Leo', 'June']) {
      const table = (head: string) =>
        userPrompt.split(`\n[${name}: ${head}]`)[1].split(/\n\n|\n\[/)[0]
      expect(table('MONTHS'), name).toMatch(/\n2029-10-07~2029-11-\d\d \| /)
      expect(table('DAYS').match(/\n2029-10-\d\d [A-Z][a-z]{2} \| /g), name).toHaveLength(31)
    }
    expect(userPrompt.indexOf('More of the data')).toBeLessThan(userPrompt.indexOf('October 2029?'))
    // Both systems are on: nothing to say about the range.
    expect(userPrompt).not.toContain('[Scope for THIS answer]')
  })

  it('the points that must come up stand right before the question, by name', async () => {
    const q = 'Are we good together?'
    const sent = await send(q)
    const [, list, last] = NOTES.exec(sent.userPrompt) ?? []
    expect(last).toBe(q)
    expect(list).toMatch(/\n- What draws them together: /)
    expect(list).toMatch(/\n- Talking and arguing: Saju Leo [^\n]+ - June /)
    expect(list).toMatch(/\n- Good time 1: /)
    expect(sent.userPrompt).not.toMatch(/\{[AB]\}/)
    expect(sent.cachedUserContext).not.toContain('Notes I made before the session')
    // The question after it brings no topic a second time.
    const next = await send([q, 'You are.', 'When should we marry?'])
    const topics = (text: string) => [...text.matchAll(/\n- ([^:]+): /g)].map((m) => m[1])
    const more = topics(NOTES.exec(next.userPrompt)?.[1] ?? '').filter(
      (x) => !/^(?:Good t|T)ime/.test(x)
    )
    expect(more).toContain('Marriage')
    expect(more.filter((x) => topics(list).includes(x))).toEqual([])
  })

  it('after a change from one system to the other the points come up again', async () => {
    const [q, next] = ['Do we fit?', 'And will it last?']
    const messages = (sources?: Sources) => [
      { role: 'user', content: q },
      { role: 'assistant', content: 'You do.', ...(sources ? { sources } : {}) },
      { role: 'user', content: next },
    ]
    const [SAJU, ASTRO] = [
      { saju: true, astro: false },
      { saju: false, astro: true },
    ]
    const about = async (now: Sources, then?: Sources) =>
      (await send(next, { sources: now, messages: messages(then) })).userPrompt
    // The same system as before: told already, and nothing to say about the range.
    const same = await about(ASTRO, ASTRO)
    expect(same).not.toContain('What draws them together')
    expect(same).not.toContain('[Scope for THIS answer]')
    // The other one: nothing of it was told yet.
    const other = await about(ASTRO, SAJU)
    expect(other).toMatch(/\n- What draws them together: Astrology Leo /)
    expect(other).toContain('[Scope for THIS answer] Astrology only.')
    // An answer without a mark may have come from both.
    expect(await about(ASTRO)).toContain('[Scope for THIS answer] Astrology only.')
  })

  it('no list: a greeting, somebody under 18; and friends hear nothing of love or a good time', async () => {
    expect((await send('Hi there')).userPrompt).not.toContain('Notes I made')
    const young = { persons: [LEO, { ...JUNE, date: '2010-05-02', relation: 'lover' }] }
    expect((await send('Are we good together?', young)).userPrompt).not.toContain('Notes I made')
    const friends = { persons: [LEO, { ...JUNE, relation: 'friend' }] }
    const list = NOTES.exec((await send('Are we good together?', friends)).userPrompt)?.[1]
    expect(list).toBeTruthy()
    expect(list).not.toMatch(/draws|marri|\blove\b|partner|Good time|careful/i)
  })

  it('a crisis never reaches the model, so there is no list', async () => {
    await post(['I want to kill myself. Are we good together?'])
    expect(h.stream).not.toHaveBeenCalled()
  })

  it('the list cannot be made: the answer goes out, one line in the log without a birthday', async () => {
    const warn = vi.spyOn(logger, 'warn')
    h.noList = true
    const { userPrompt } = await send('Are we good together?').finally(() => {
      h.noList = false
    })
    expect(userPrompt).not.toContain('Notes I made')
    expect(userPrompt.trimEnd().endsWith('Are we good together?')).toBe(true)
    const lines = warn.mock.calls.filter(([message]) => String(message).includes('must-tell'))
    expect(lines).toHaveLength(1)
    expect(JSON.stringify(lines)).not.toMatch(/1984|together/)
    warn.mockRestore()
  })

  it('a table is missing: its note goes out and no list, which could name what is not there', async () => {
    h.noAddedRows = true
    const { userPrompt } = await send('Are we good together in 2030?')
    expect(userPrompt).toContain('[Data note] Could not be calculated this time: ')
    expect(userPrompt).not.toContain('Notes I made')
    h.noAddedRows = false
    expect((await send('Are we good together in 2030?')).userPrompt).toMatch(NOTES)
  })

  it('"when do I tell her?" is in the tables already, a month they name comes with its days', async () => {
    const turns = ['Her mom has been here a month. Should I say something?', 'Yes.']
    const days = (text: string, name: string) =>
      (text.split(`[${name}: DAYS]`)[1] ?? '')
        .split('\n\n')[0]
        .match(/\n\d{4}-\d\d-\d\d [A-Z][a-z]{2} \| /g)?.length
    const when = await send([...turns, 'ok when do i tell her'])
    expect(when.userPrompt).not.toContain('More of the data')
    const march = await send([...turns, 'how about march'])
    for (const name of ['Leo', 'June']) {
      expect(days(when.cachedUserContext, name), name).toBe(14)
      expect(days(march.userPrompt, name), name).toBe(31)
    }
  })

  it('June the person is not June the month', async () => {
    const { userPrompt } = await send('Is June good for me?')
    expect(userPrompt).not.toContain('More of the data')
  })

  it('one system alone never names the other one, and a follow-up says the range', async () => {
    const ASTRO = { sources: { saju: false, astro: true } }
    const astro = await send('Do we fit?', ASTRO)
    expect(whole(astro)).not.toMatch(/saju|yang wood|ten god|: (?:MONTHS|DAYS)\]|[㐀-鿿]/i)
    const saju = await send('Do we fit?', { sources: { saju: true, astro: false } })
    expect(whole(saju)).not.toMatch(/astrolog|Jupiter|Saturn|house \d|TRANSITS/i)
    const later = await send(['Do we fit?', 'You do.', 'And at work?'], ASTRO)
    expect(later.userPrompt).toContain('[Scope for THIS answer] Astrology only.')
  })

  it.each(['friend', 'family', 'sibling'])(
    '%s: nothing about love or marriage',
    async (relation) => {
      const { cachedUserContext, systemPrompt } = await send('Can we live together?', {
        persons: [LEO, { ...JUNE, relation }],
      })
      expect(cachedUserContext).not.toMatch(/marri|wedding|\blove\b|husband|\bwife\b|spouse/i)
      expect(systemPrompt).toContain('Nothing about attraction, romance or marriage between them.')
    }
  )

  it('somebody under 18: friends, whatever was chosen', async () => {
    const { cachedUserContext, systemPrompt } = await send('Do we fit?', {
      persons: [LEO, { ...JUNE, date: '2010-05-02', relation: 'lover' }],
    })
    expect(cachedUserContext).not.toMatch(/marri|wedding|\blove\b|husband|\bwife\b|spouse/i)
    // The rule for somebody under 18 starts from what the notes say.
    expect(cachedUserContext).toMatch(
      /Next birthdays: Leo [^;]*; June \(under 18\) Sunday, May 2, /
    )
    expect(systemPrompt).toContain('tone — Friend]')
    expect(systemPrompt).toContain('under 18: no romance')
  })

  it('a Korean question gets Korean data and a Korean instruction', async () => {
    const { systemPrompt, cachedUserContext, userPrompt } = await send('우리 잘 맞나요?', {
      lang: 'ko',
    })
    expect(systemPrompt).toContain('사주와 서양 점성술')
    expect(systemPrompt.length).toBeLessThan(1_900)
    expect(cachedUserContext).toMatch(/^Leo 님\(묻는 사람\): 남자, 1984년 8월 17일 금요일 출생/)
    expect(cachedUserContext.length).toBeLessThan(23_000)
    expect(cachedUserContext).toContain('\n[June 님: 사주 원국] ')
    expect(cachedUserContext).not.toMatch(/기운|흐름|에너지/)
    expect(userPrompt.trimEnd().endsWith('우리 잘 맞나요?')).toBe(true)
  })

  it('the Korean notes call the asker "묻는 사람", so the answer does not repeat the name', async () => {
    const ask = async (asker: string | null, over: object = {}) => {
      h.asker = asker
      return (await send('우리 왜 자꾸 싸울까?', { lang: 'ko', ...over })).userPrompt.split(
        '[상담 전에 적어 둔 메모]'
      )[1]
    }
    const leo = await ask('Leo')
    expect(leo).toContain('묻는 사람')
    expect(leo).toContain('June 님')
    expect(leo).not.toContain('Leo')
    const june = await ask('June')
    expect(june).toContain('Leo 님')
    expect(june).not.toContain('June')
    // Nobody known, somebody else, or two people with one name: both names stay.
    for (const asker of [null, 'Mina'])
      expect(await ask(asker)).toEqual(expect.stringMatching(/Leo 님[^]*June 님/))
    const twins = await ask('Leo', { persons: [LEO, { ...JUNE, name: 'Leo', relation: 'lover' }] })
    expect(twins).not.toContain('묻는 사람 ')
    const english = (await send('Why do we keep fighting?')).userPrompt
    expect(english.split('[Notes I made before the session]')[1]).toContain('Leo')
  })

  it('the store holds no name; another name reads the same stored text', async () => {
    const rows = () => [...store].filter(([key]) => key.startsWith('counselor:sheet:'))
    const pair = (a: string, b: string, relation = 'lover') => ({
      persons: [
        { ...LEO, name: a },
        { ...JUNE, name: b, relation },
      ],
    })
    await send('Do we fit?', pair('Zoltan', 'Priya'))
    expect(rows().map(([key]) => key.split(':').slice(0, 4).join(':'))).toEqual(
      expect.arrayContaining(['counselor:sheet:two:birth', 'counselor:sheet:two:today'])
    )
    expect(JSON.stringify([...store])).not.toMatch(/Zoltan|Priya/)
    const { cachedUserContext } = await send('Do we fit?', pair('Sam <b>', 'Ann'))
    expect(rows()).toHaveLength(2)
    expect(cachedUserContext).toMatch(/^Sam [^<>\n]* \(the one who asks\): Male, .*\nAnn: Female, /)
    // Friends read other words, so they have their own rows.
    await send('Do we fit?', pair('Zoltan', 'Priya', 'friend'))
    expect(rows()).toHaveLength(4)
    // The next day only the part of the day is new.
    vi.setSystemTime(new Date('2026-12-27T18:00:00Z'))
    const next = await send('Do we fit?', pair('Zoltan', 'Priya'))
    expect(rows()).toHaveLength(5)
    expect(next.cachedUserContext).toContain('Today is Sunday, December 27, 2026.')
  })

  it('one side cannot be built: said once, the other side answers', async () => {
    h.noPlanets = true
    const { cachedUserContext, userPrompt } = await send('Do we fit in 2031?')
    expect(cachedUserContext).toContain('[BETWEEN THE TWO, SAJU]')
    expect(cachedUserContext).not.toMatch(/ASTROLOGY|TRANSITS/)
    // One line for the side that is gone, none for each of its tables, and the added rows of the other.
    expect(userPrompt.split('[Data note]')).toHaveLength(2)
    expect(userPrompt).toContain('\n[June: MONTHS] ')
  })

  it('a timing table that is missing is named with whose it is, and the alarm hears of it', async () => {
    const error = vi.spyOn(logger, 'error')
    h.noExactDays = true
    const { cachedUserContext, userPrompt } = await send('Do we fit?')
    expect(cachedUserContext).toContain('[June: SOLAR RETURN]')
    expect(cachedUserContext).not.toMatch(/TRANSITS|Data note/)
    expect(userPrompt).toMatch(
      /\[Data note\] Could not be calculated this time: Leo: TRANSITS; June: TRANSITS\. Say nothing/
    )
    expect(userPrompt.trimEnd().endsWith('Do we fit?')).toBe(true)
    expect(error.mock.calls).toEqual([
      [
        expect.stringContaining('[counselor data]'),
        { tables: 'A transits, B transits', situation: 'two people, en, saju+astro' },
      ],
    ])
    expect(h.consume).toHaveBeenCalledTimes(1)
    expect(h.refund).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('a whole stored copy is read, a damaged one is thrown away and made new', async () => {
    const warn = vi.spyOn(logger, 'warn')
    const { cachedUserContext: whole } = await send('Do we fit?')
    expect((await send('Do we fit?')).cachedUserContext).toBe(whole)
    expect(warn).not.toHaveBeenCalled()
    const [key, text] = [...store].find(([k]) => k.includes(':birth:'))!
    store.set(key, String(text).replace(/\n\n\[\{B\}: YEARS\][^]*?(?=\n\n)/, ''))
    expect((await send('Do we fit?')).cachedUserContext).toBe(whole)
    expect(store.get(key)).toBe(text)
    expect(warn.mock.calls).toEqual([
      [expect.stringContaining('damaged copy'), { tables: 'B years' }],
    ])
    warn.mockRestore()
  })

  it('rows for the time they asked about that are missing are named as such', async () => {
    const whole = await send('What about 2031?')
    expect(whole.userPrompt).toMatch(/\n\[June: TRANSITS, /)
    expect(whole.userPrompt).not.toContain('Data note')
    h.noExactDays = true
    const { cachedUserContext, userPrompt } = await send('What about 2032?')
    expect(cachedUserContext).toBe(whole.cachedUserContext)
    expect(userPrompt).toMatch(/\n\[June: MONTHS\] /)
    expect(userPrompt).toContain(
      'this time: Leo: TRANSITS (for the time asked about); June: TRANSITS (for the time asked about). '
    )
    const error = vi.spyOn(logger, 'error')
    h.noAddedRows = true
    expect((await send('What about 2033?')).userPrompt).toContain(
      '[Data note] Could not be calculated this time: the rows for the time asked about. '
    )
    expect(error.mock.calls).toEqual([
      [expect.stringContaining('couple raw extras failed'), { err: 'no added rows' }],
    ])
    error.mockRestore()
  })

  it('nothing could be calculated: no answer, and the credit comes back', async () => {
    h.noPlanets = true
    const res = await post(['Do we fit?'], { sources: { saju: false, astro: true } })
    expect(res.status).toBe(500)
    expect(h.stream).not.toHaveBeenCalled()
    expect(h.consume).toHaveBeenCalledTimes(1)
    expect(h.refund).toHaveBeenCalledTimes(1)
    h.noPlanets = false
    // Nothing of it was stored: the next question is counted anew.
    expect([...store].filter(([key]) => key.startsWith('counselor:sheet:'))).toEqual([])
    await send('Do we fit?', { sources: { saju: false, astro: true } })
  })

  it('money: one charge, no answer without it, a repeat costs nothing, a failure gives it back', async () => {
    const ok = await send('Do we fit?')
    expect(h.consume).toHaveBeenCalledTimes(1)
    await ok.onFailure?.()
    expect(h.refund).toHaveBeenCalledTimes(1)

    vi.clearAllMocks()
    h.consume.mockResolvedValue({ success: false, error: 'insufficient' })
    expect((await post(['Do we fit?'])).status).toBe(402)
    h.consume.mockRejectedValue(new Error('db'))
    expect((await post(['Do we fit?'])).status).toBe(500)
    expect(h.stream).not.toHaveBeenCalled()
    expect(h.release).toHaveBeenCalledTimes(2)

    h.claim.mockResolvedValue(false)
    h.consume.mockClear()
    const again = await send('Do we fit?')
    expect(h.consume).not.toHaveBeenCalled()
    await again.onFailure?.()
    expect(h.refund).not.toHaveBeenCalled()
  })
})
