/**
 * What the person wrote, read in the whole request as it goes out, for one person and for two. First: they set the
 * counselor right. The
 * correction must arrive complete, nothing may state the wrong premise as a fact any more, and a date from the first
 * answer may come back only as the counselor's own earlier reading next to the question it answered.
 *
 * @vitest-environment node
 */
import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import {
  CORRECTIONS,
  longAnswer,
  talkOf,
  type Correction,
} from '../../../../lib/destiny/evidence/corrections.cases'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
// The Korean side is written too, although the site shows English only today.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})

const store = vi.hoisted(() => new Map<string, unknown>())
const h = vi.hoisted(() => ({ stream: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: async () => ({ user: { id: 'user-1' } }),
}))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: () => null }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: async () => ({ context: { userId: 'user-1', locale: 'en' } }),
  createAuthenticatedGuard: () => ({}),
}))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: h.stream }))
vi.mock('@/lib/credits/creditService', () => ({
  canUseCredits: async () => ({ allowed: true }),
  consumeCredits: async () => ({ success: true, remaining: 9 }),
}))
vi.mock('@/lib/credits/refundOnce', () => ({ refundCreditsOnce: vi.fn() }))
vi.mock('@/lib/credits/creditRefund', () => ({ refundCredits: vi.fn() }))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: () => ({
    ...{ keyFor: () => 'idem', claim: async () => true, release: async () => undefined },
  }),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/cache/redis-cache', async (original) => ({
  ...(await original<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: async (key: string) => store.get(key) ?? null,
  cacheSet: async (key: string, value: unknown) => (store.set(key, value), true),
  cacheOrCalculate: async (_key: string, calculate: () => Promise<unknown>) => calculate(),
}))
vi.mock('@/lib/user/displayName', async (original) => ({
  ...(await original<typeof import('@/lib/user/displayName')>()),
  getUserDisplayName: async () => null,
}))

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { POST: one } = await import('@/app/api/counselor/realtime/route')
const { POST: couple } = await import('@/app/api/compatibility/counselor/route')
const { sentencesOf } = await import('@/lib/destiny/priorDates')

interface Sent {
  systemPrompt: string
  cachedUserContext: string
  priorTurns: Array<{ role: string; content: string }>
  userPrompt: string
}
// Made-up births.
const PLACE = { latitude: 37.57, longitude: 126.98 }
const BASE = { userTimezone: 'Asia/Seoul', turnId: 'turn-1', sources: { saju: true, astro: true } }
const BODY = {
  one: {
    ...{ name: 'Mina', birthDate: '1990-04-18', birthTime: '08:20', gender: 'female' },
    ...{ ...PLACE, timezone: 'Asia/Seoul' },
  },
  couple: {
    persons: [
      { name: 'Mina', date: '1990-04-18', time: '08:20', gender: 'female' },
      { name: 'Juno', date: '1988-02-03', time: '21:40', gender: 'male', relation: 'other' },
    ].map((p) => ({ ...p, ...PLACE, timeZone: 'Asia/Seoul' })),
  },
}
const send = (c: Correction) => sendTalk(c, talkOf(c))
const sendTalk = async (
  c: Pick<Correction, 'who' | 'lang'>,
  talk: Array<{ role: string; content: string }>,
  more: { cvText?: string } = {}
): Promise<Sent> => {
  const path = c.who === 'one' ? 'counselor/realtime' : 'compatibility/counselor'
  // The page sends the last twenty messages for one person, the last ten for two.
  const messages = talk.slice(c.who === 'one' ? -20 : -10)
  const res = await (c.who === 'one' ? one : couple)(
    new NextRequest(`http://localhost/api/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...BASE, ...BODY[c.who], ...more, lang: c.lang, messages }),
    })
  )
  expect(res.status).toBe(200)
  return h.stream.mock.calls.at(-1)![0] as Sent
}

const READ = {
  ko: '[앞서 상담사가 한 풀이(확인된 사실 아님)',
  en: "[The counselor's earlier readings (not confirmed facts)",
}
const OWN = { ko: '[묻는 사람이 앞서 한 말', en: '[What the person asking said earlier' }
const ASKED = { ko: '- 물음: ', en: '- Asked: ' }
const THEN = { ko: '그 뒤 들은 말: ', en: 'Then they said: ' }
const blockOf = (text: string, head: string) => {
  const at = text.indexOf(head)
  return at < 0 ? '' : text.slice(at, text.indexOf('\n\n', at))
}
const plain = (s: string) => s.replace(/\s+/g, '')
const title = (c: Correction) => `${c.who}, ${c.lang}: ${c.correction}`

describeRealEphemeris('what the person wrote', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T03:00:00Z') })
    // The couple route leaves the planets out in the test environment.
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('COUNSELOR_FORM', '')
    vi.stubEnv('COUNSELOR_VARIANT', 'e0')
    store.clear()
    h.stream.mockReset().mockImplementation(async () => new Response('ok'))
    return () => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    }
  })

  it('there are at least ten dialogues, in both languages and for one and two people', () => {
    expect(CORRECTIONS.length).toBeGreaterThanOrEqual(10)
    for (const lang of ['ko', 'en'])
      for (const who of ['one', 'couple'])
        expect(CORRECTIONS.some((c) => c.lang === lang && c.who === who)).toBe(true)
  })

  it.each(CORRECTIONS.map((c) => [title(c), c] as const))(
    '%s',
    async (_, c) => {
      const sent = await send(c)
      const talk = talkOf(c)
      const { userPrompt } = sent
      const said = sent.priorTurns.filter((t) => t.role === 'user').map((t) => t.content)
      const read = blockOf(userPrompt, READ[c.lang])
      const own = blockOf(userPrompt, OWN[c.lang])

      // The newest words of the person close the request, whole.
      expect(userPrompt.endsWith(talk.at(-1)!.content)).toBe(true)
      // The correction is there word for word: as the question, in the talk, or among the person's own words.
      if (c.more)
        expect(said.includes(c.correction) || own.includes(`- ${c.correction}`)).toBe(true)

      // A date of the first answer is a reading beside its question, or not here at all.
      const old = sentencesOf(longAnswer(c)).filter((s) => c.premise.test(s))
      expect(old.length).toBeGreaterThan(50)
      const again = old.filter((s) => userPrompt.includes(s))
      expect(again.length).toBeGreaterThan(0)
      expect(again.every((s) => read.includes(s))).toBe(true)
      expect(read).toContain(c.more ? '- ' : `${ASKED[c.lang]}${c.asked}\n`)
      if (c.more) expect(read).toContain(`${THEN[c.lang]}${c.correction}`)
      // What the talk still shows isn't said a second time.
      const shown = plain(sent.priorTurns.map((t) => t.content).join('\n'))
      expect(again.filter((s) => shown.includes(plain(s)))).toEqual([])

      // Outside those quotes nothing states the premise, and nothing asks to keep the old dates.
      const rest = [read, own].reduce((t, b) => (b ? t.replace(b, '') : t), userPrompt)
      expect(rest.slice(0, rest.length - talk.at(-1)!.content.length)).not.toMatch(c.premise)
      expect(userPrompt).not.toMatch(/같게 둔다|이미 말한 때|Keep the same|Dates you already gave/)
    },
    60_000
  )

  it('today’s version still repeats the old dates as given and loses the correction', async () => {
    vi.stubEnv('COUNSELOR_VARIANT', 'a')
    const c = CORRECTIONS.find((x) => x.more && x.lang === 'ko')!
    const sent = await send(c)
    expect(sent.userPrompt).toContain('[앞 답에서 이미 말한 때]')
    expect(sent.userPrompt).toMatch(c.premise)
    expect(JSON.stringify(sent)).not.toContain(c.correction)
  }, 60_000)

  it.each([
    ['one', 'ko', '여권 2027-03-15 만료예요. 그 전에 나가도 돼요?', '2027-03-15(월)'],
    ['couple', 'ko', '2027.3.15 4.20 5.30 중에 언제가 나아요?', '2027-04-20(화)'],
    ['one', 'en', 'My passport is 2027-03-15 at the latest. Go before?', '2027-03-15 Mon'],
    ['couple', 'en', '20270315-20270420, is that a good time?', '2027-04-20 Tue'],
  ] as const)(
    'a day still to come survives the masking (%s, %s): %s',
    async (who, lang, question, row) => {
      const secret =
        lang === 'ko'
          ? ' 계좌번호는 110-123-456789, 연락처는 010-1234-5678이에요.'
          : ' SSN 123-45-6789.'
      const talk = [{ role: 'user', content: `${question}${secret}` }]
      const sent = await sendTalk({ who, lang }, talk)
      const last = sent.userPrompt.split('\n\n').at(-1)!
      expect(last.startsWith(question)).toBe(true)
      expect(last).toContain('[number removed]')
      // The rows of that day come with it.
      expect(sent.userPrompt).toContain(`\n${row} | `)
      expect(JSON.stringify(sent)).not.toMatch(/456789|1234-5678|123-45/)
      vi.stubEnv('COUNSELOR_VARIANT', 'a')
      const today = await sendTalk({ who, lang }, talk)
      expect(today.userPrompt.split('\n\n').at(-1)!.startsWith(question)).toBe(false)
    },
    60_000
  )

  it.each(['one', 'couple'] as const)(
    'and so does one in the attached file (%s)',
    async (who) => {
      const talk = [{ role: 'user', content: 'Which of these is better for me?' }]
      const cvText = 'Offer. My passport is 2027-03-15 at the latest. Phone 010-1234-5678.'
      const { userPrompt } = await sendTalk({ who, lang: 'en' }, talk, { cvText })
      expect(userPrompt).toContain('passport is 2027-03-15')
      expect(userPrompt).not.toContain('1234-5678')
    },
    60_000
  )
})
