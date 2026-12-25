/**
 * The whole request of the counselor for two people in the short form (COUNSELOR_FORM=sheet, the
 * default), with the real planet tables: the instruction, the sheet of both people, the rows a question
 * adds, and what goes with the question. Money is the same code as in route.test.ts; here it is read
 * again because the data in front of it is new. The old form is covered in the other files of this folder.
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
vi.mock('@/lib/credits/creditService', () => ({ consumeCredits: h.consume }))
vi.mock('@/lib/credits/creditRefund', () => ({ refundCredits: h.refund }))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: () => ({ keyFor: () => 'idem', claim: h.claim, release: h.release }),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/user/displayName', () => ({ getUserDisplayName: async () => null }))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { POST } = await import('@/app/api/compatibility/counselor/route')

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
const whole = (s: Sent) => `${s.systemPrompt}\n${s.cachedUserContext}\n${s.userPrompt}`

describeRealEphemeris('the short form of the counselor for two people', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    // The route leaves the planets out in the test environment.
    vi.stubEnv('NODE_ENV', 'production')
    store.clear()
    h.consume.mockResolvedValue({ success: true, remaining: 9 })
    h.refund.mockResolvedValue({ success: true })
    h.claim.mockResolvedValue(true)
    h.stream.mockImplementation(async () => new Response('ok'))
    return () => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    }
  })

  it('first question: short instruction, the sheet of both, the question last', async () => {
    const { systemPrompt, cachedUserContext, priorTurns, userPrompt } = await send(
      'Should we get married next year?'
    )
    expect(systemPrompt.length).toBeLessThan(3_300)
    expect(systemPrompt).toMatch(/^You read Korean saju and Western astrology, /m)
    expect(systemPrompt).toContain('talk only to the one who asks, and call the other by name.')
    expect(
      systemPrompt.match(/never joint counseling\. Never take a side on parting\./g)
    ).toHaveLength(1)
    expect(cachedUserContext).toMatch(
      /^Leo \(the one who asks\): Male, born Friday, August 17, 1984[^\n]*\nJune: Female, born Friday, May 2, 1986/
    )
    for (const head of [
      '[SAJU]',
      '[BETWEEN THE TWO, SAJU]',
      '[WESTERN ASTROLOGY]',
      '[BETWEEN THE TWO, ASTROLOGY]',
      '[MONTHS]',
      '[OUR COUNT]',
    ])
      expect(cachedUserContext.split(head), head).toHaveLength(2)
    expect(cachedUserContext).toContain('Today is Saturday, December 26, 2026.')
    expect(cachedUserContext).not.toMatch(/\{[AB]\}/)
    expect(cachedUserContext.length).toBeLessThan(12_800)
    expect(priorTurns).toEqual([])
    expect(userPrompt.trimEnd().endsWith('Should we get married next year?')).toBe(true)
    // No table was asked for: only the next seven days go with the question.
    expect(userPrompt.length).toBeLessThan(600)
  }, 30_000)

  it('nothing of the old form is left', async () => {
    const sent = await send('What about 2030 for a wedding, and what does Saturn say?')
    const data = `${sent.cachedUserContext}\n${sent.userPrompt}`
    expect(data).not.toMatch(/^(?:==|##) |daeun|sibsin|\[Meta\]|\[Follow-up\]/m)
    // The instruction itself names 'energy' and 'flow' once, as words to leave out.
    expect(data).not.toMatch(/\benerg(?:y|ies)\b|\bflows?\b/i)
    expect(whole(sent)).not.toMatch(/[가-힣㐀-鿿]/)
    expect(sent.userPrompt).toContain('\n- Wedding in saju year 2030: ')
    // Eclipses come along only when the question names them, not for every planet.
    expect(sent.userPrompt).not.toContain('eclipses in the next 12 months')
    const eclipse = await send('Do the eclipses touch us?')
    expect(eclipse.userPrompt).toMatch(/\n- June, eclipses in the next 12 months: /)
  })

  it('a follow-up: the same stored start, the dates given, one row for both people', async () => {
    const first = await send('Should we get married?')
    const next = await send([
      'Should we get married?',
      'Yes. Your good time is July 7 to August 6, 2027.',
      'What about October 2028?',
    ])
    expect(next.systemPrompt).toBe(first.systemPrompt)
    expect(next.cachedUserContext).toBe(first.cachedUserContext)
    expect(next.priorTurns).toHaveLength(2)
    const { userPrompt } = next
    expect(userPrompt).toMatch(/\[Dates you already gave\][^\n]*\n- .*July 7 to August 6, 2027\./)
    expect(userPrompt.split('More of the data, for this question:')).toHaveLength(2)
    expect(userPrompt).toMatch(/\n- Oct 7 to Nov 5, 2028: [^\n]*Leo: [^\n]* \/ June: /)
    // The days of a month are longer than the whole sheet: only when a day is asked for.
    expect(userPrompt).not.toMatch(/\n- Sun, Oct 1, 2028: /)
    const day = await send(['Yes, July.', 'Go on.', 'Which day in October 2028 is best?'])
    // The best days of the time asked about, chosen by code, each with its own row; no whole month.
    expect(day.userPrompt).toMatch(
      /\n- Good days in the time asked about, the best first: [^\n]*Oct \d+, 2028 \((?:for both|only for \w+)/
    )
    const rows = day.userPrompt.match(
      /\n- [A-Z][a-z]{2}, Oct \d+, 2028: [^\n]*Leo: [^\n]* \/ June: /g
    )
    expect(rows).toHaveLength(5)
    expect(userPrompt.indexOf('More of the data')).toBeLessThan(userPrompt.indexOf('October 2028?'))
    // Both systems are on: nothing to say about the range.
    expect(userPrompt).not.toContain('[Scope for THIS answer]')
  })

  it('"when do I tell her?" gets days of the next two weeks, "till march" none of March', async () => {
    const turns = ['Her mom has been here a month. Should I say something?', 'Yes.']
    const when = await send([...turns, 'ok when do i tell her'])
    const near =
      /\n- Good days in the next two weeks \(a join with the day letters\)[^:]*: ([^\n]*)/
    expect(when.userPrompt.match(near)?.[1]).toMatch(/(?:Dec \d+, 2026|Jan \d+, 2027)/)
    expect(when.userPrompt).not.toMatch(/partner's place/)
    const till = await send([...turns, 'she wants to stay till march. now what'])
    // The month itself is in the stored sheet.
    expect(till.cachedUserContext).toMatch(/\n- Mar \d+ to Apr \d+, 2027: /)
    expect(till.userPrompt).not.toContain('Good days in')
    const trip = await send('Is a romantic weekend away in april a good idea?')
    expect(trip.userPrompt).toMatch(/\n- Good days in the time asked about/)
  })

  it('from eight in the evening of the one who asks, today is no longer a good day to tell somebody', async () => {
    const good = async (now: string, userTimezone: string) => {
      vi.setSystemTime(new Date(now))
      const { userPrompt } = await send('When do I tell her about the loan?', { userTimezone })
      return userPrompt.match(/\n- Good days in the next two weeks [^\n]*/)?.[0] ?? ''
    }
    // December 30 joins the day letters of both.
    const today = 'Wed, Dec 30, 2026 (for both)'
    expect(await good('2026-12-31T01:59:00Z', 'America/Chicago')).toContain(today)
    const late = await good('2026-12-31T02:00:00Z', 'America/Chicago')
    expect(late).toMatch(/(?:Dec \d+, 2026|Jan \d+, 2027)/)
    expect(late).not.toContain('Dec 30')
    // The same moment is six o'clock further west.
    expect(await good('2026-12-31T02:00:00Z', 'America/Los_Angeles')).toContain(today)
  })

  it('June the person is not June the month', async () => {
    const { userPrompt } = await send('Is June good for me?')
    expect(userPrompt).not.toContain('More of the data')
  })

  it('one system alone never names the other one, and a follow-up says the range', async () => {
    const ASTRO = { sources: { saju: false, astro: true } }
    const astro = await send('Do we fit?', ASTRO)
    expect(whole(astro)).not.toMatch(/saju|yang wood|\[MONTHS\]/i)
    const saju = await send('Do we fit?', { sources: { saju: true, astro: false } })
    expect(whole(saju)).not.toMatch(/astrolog|Jupiter|Saturn|house \d/i)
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
    expect(cachedUserContext.length).toBeLessThan(7_900)
    expect(cachedUserContext).not.toMatch(/기운|흐름|에너지|[㐀-鿿]/)
    expect(userPrompt.trimEnd().endsWith('우리 잘 맞나요?')).toBe(true)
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
    const { cachedUserContext, userPrompt } = await send('Do we fit?').finally(() => {
      h.noPlanets = false
    })
    expect(cachedUserContext).toContain('[BETWEEN THE TWO, SAJU]')
    expect(cachedUserContext).not.toContain('ASTROLOGY]')
    expect(userPrompt).toMatch(/\[Data note\]/)
  })

  it('nothing could be calculated: no answer, and the credit comes back', async () => {
    h.noPlanets = true
    const res = await post(['Do we fit?'], { sources: { saju: false, astro: true } }).finally(
      () => {
        h.noPlanets = false
      }
    )
    expect(res.status).toBe(500)
    expect(h.stream).not.toHaveBeenCalled()
    expect(h.consume).toHaveBeenCalledTimes(1)
    expect(h.refund).toHaveBeenCalledTimes(1)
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
