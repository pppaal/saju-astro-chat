/**
 * 궁합 상담사 — 엔진의 좋다·나쁘다 라벨이 모델에 닿지 않는다. 실제 POST 를 세 모드(둘 다·사주만·점성만)
 * × 두 언어 × 여러 쌍으로 돌려, 모델로 가는 글 전부(시스템 프롬프트, 캐시되는 자료, 이번 턴의 글과 그 안의
 * 그해 달마다·그 달의 날마다)를 훑는다. 라우트가 다른 곳에서 글을 덧붙여도 걸리도록 빌더가 아니라 라우트에서 본다.
 *
 * 코드가 좋은 때와 힘든 때를 고른 줄('계산이 고른 때')도 옛 라벨은 쓰지 않으므로 똑같이 훑는다.
 *
 * 예외는 하나 — 맨 위의 판정 블록. 고객이 궁합 페이지에서 보는 점수와 같은 총평이라 대화도 같은 말을
 * 해야 한다. 그 블록은 딱 하나이고, 시기 이야기는 들어 있지 않다. 왜 라벨을 뺐는지와 찾는 패턴은
 * tests/helpers/engineLabels.ts, 운명 상담사 쪽은 tests/lib/destiny/counselorNoLabels.test.ts.
 * 같은 글로 말투도 본다: 어느 머리나 줄 이름도 '기운, 흐름, 하늘'처럼 말하지 않는다(tests/helpers/poeticWords.ts).
 *
 * 결제·멱등·스트림·캐시만 막고 엔진·포매터·프롬프트는 실제로 돈다(실제 천체력).
 *
 * @vitest-environment node
 */
import '../../../../helpers/rulesForm'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import {
  COUPLE_LABELS,
  ENGINE_LABELS,
  labelHit,
  type LabelLang,
} from '../../../../helpers/engineLabels'
import { poeticHit } from '../../../../helpers/poeticWords'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const stream = vi.hoisted(() => vi.fn())
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: stream }))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: vi.fn(async () => ({ context: { userId: 'user-123', locale: 'en' } })),
  createAuthenticatedGuard: vi.fn(() => ({})),
}))
// 저장소는 늘 비어 있다 — 매번 새로 계산한 글을 훑는다.
vi.mock('@/lib/cache/redis-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: vi.fn(async () => null),
  cacheSet: vi.fn(async () => true),
  cacheOrCalculate: vi.fn(async (_key: string, calculate: () => Promise<unknown>) => calculate()),
}))
vi.mock('@/lib/credits/creditService', () => ({
  consumeCredits: vi.fn(async () => ({ success: true, remaining: 99 })),
}))
vi.mock('@/lib/credits/creditRefund', () => ({
  refundCredits: vi.fn(async () => ({ success: true })),
}))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: vi.fn(() => ({
    keyFor: vi.fn(() => 'test-idem-key'),
    claim: vi.fn(async () => true),
    release: vi.fn(async () => undefined),
  })),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/user/displayName', () => ({ getUserDisplayName: vi.fn(async () => 'Mina') }))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
const warn = vi.hoisted(() => vi.fn())
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn, error: warn, debug: vi.fn() },
}))

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { NextRequest } = await import('next/server')
const { POST } = await import('@/app/api/compatibility/counselor/route')

const PERSON = {
  mina: {
    name: 'Mina',
    date: '1993-08-21',
    time: '04:45',
    gender: 'female',
    timeZone: 'Asia/Seoul',
    latitude: 37.5665,
    longitude: 126.978,
  },
  jun: {
    name: 'Jun',
    date: '1990-05-15',
    time: '14:30',
    gender: 'male',
    timeZone: 'Asia/Seoul',
    latitude: 35.1796,
    longitude: 129.0756,
  },
  // 시간 미상 — 시주·하우스가 없는 줄도 훑는다.
  eli: {
    name: 'Eli',
    date: '1988-11-02',
    timeUnknown: true,
    gender: 'male',
    timeZone: 'America/Chicago',
    latitude: 41.8781,
    longitude: -87.6298,
  },
  rose: {
    name: 'Rose',
    date: '1971-08-30',
    time: '03:20',
    gender: 'female',
    timeZone: 'Europe/London',
    latitude: 51.5074,
    longitude: -0.1278,
  },
}
/** 관계에 따라 싣는 블록이 다르다 — 연인·부부는 커플 연애의 해가 있고, 친구는 없다. */
const PAIRS = [
  { name: 'married', persons: [PERSON.mina, { ...PERSON.jun, relation: 'spouse' }], love: true },
  {
    name: 'dating, one unknown time',
    persons: [PERSON.mina, { ...PERSON.eli, relation: 'lover' }],
    love: true,
  },
  { name: 'friends', persons: [PERSON.rose, { ...PERSON.eli, relation: 'friend' }], love: false },
]
const MODES = {
  both: { saju: true, astro: true },
  'saju only': { saju: true, astro: false },
  'astrology only': { saju: false, astro: true },
}
const ASK = {
  // 지난 해와 먼 해 — 둘 다 커플 달마다 밖이라 그해 달마다가 붙고, 짚은 달의 날마다도 붙는다.
  en: 'How was 2019 for us, and what does May 2034 look like?',
  ko: '2019년은 우리한테 어땠고 2034년 5월은 어때요?',
}
const TITLES = {
  en: {
    reading: '== Reading (decided in code) ==',
    years: '== COUPLE YEARS ==',
    love: '== COUPLE LOVE YEARS ==',
    picks: '== PICKED BY THE CALCULATION ==',
    months: '== COUPLE MONTHS ==',
    detail: '## COUPLE YEAR DETAIL',
    days: '## COUPLE MONTH DAYS 2034-05',
  },
  ko: {
    reading: '== 판정 (코드가 내림) ==',
    years: '== 커플 해마다 ==',
    love: '== 커플 연애의 해 ==',
    picks: '== 계산이 고른 때 ==',
    months: '== 커플 달마다 ==',
    detail: '## 커플 그해 달마다',
    days: '## 커플 그 달의 날마다 2034-05',
  },
} as const

const hit = (text: string, lang: LabelLang) =>
  labelHit(text, ENGINE_LABELS[lang], COUPLE_LABELS[lang])

type Sent = {
  systemPrompt: string
  cachedUserContext: string
  userPrompt: string
}
async function sent(
  persons: unknown[],
  sources: { saju: boolean; astro: boolean },
  lang: LabelLang
): Promise<Sent> {
  const res = await POST(
    new NextRequest('http://localhost/api/compatibility/counselor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persons,
        lang,
        sources,
        userTimezone: 'Asia/Seoul',
        messages: [{ role: 'user', content: ASK[lang] }],
      }),
    })
  )
  expect(res.status).toBe(200)
  expect(stream).toHaveBeenCalledTimes(1)
  return stream.mock.calls[0][0] as Sent
}

/** 맨 위 판정 블록과 나머지. */
function splitReading(context: string, title: string): { reading: string; rest: string } {
  expect(context.startsWith(`${title}\n`)).toBe(true)
  const end = context.indexOf('\n== ', title.length)
  return { reading: context.slice(0, end), rest: context.slice(end) }
}

describeRealEphemeris('compat counselor route — no good/bad label reaches the model', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T03:00:00Z') })
    // 라우트는 테스트 환경에서 점성 계산을 끈다 — 실제로 보내는 글을 보려고 켠다.
    vi.stubEnv('NODE_ENV', 'production')
  })
  afterAll(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })
  beforeEach(() => {
    vi.clearAllMocks()
    stream.mockImplementation(
      async () => new Response('', { headers: { 'Content-Type': 'text/event-stream' } })
    )
  })

  for (const [mode, sources] of Object.entries(MODES))
    for (const lang of ['en', 'ko'] as const)
      it.each(PAIRS)(`${mode} · ${lang}: $name`, async ({ persons, love }) => {
        const t = TITLES[lang]
        const { cachedUserContext, userPrompt } = await sent(persons, sources, lang)
        // 어느 블록도 실패로 빠지지 않았다 — 빠진 블록은 훑어도 늘 깨끗하다.
        expect(warn).not.toHaveBeenCalled()

        const { reading, rest } = splitReading(cachedUserContext, t.reading)
        expect(hit(rest, lang)).toBeNull()
        expect(hit(userPrompt.replace(ASK[lang], ''), lang)).toBeNull()
        // 판정 블록을 포함해 어느 머리나 줄 이름도 시처럼 말하지 않는다 — 모델은 읽은 말을 따라 한다.
        expect(poeticHit(`${cachedUserContext}\n${userPrompt}`, lang)).toBeNull()

        // 판정 블록은 하나뿐이고, 페이지와 같은 점수를 싣고, 해나 달은 판정하지 않는다.
        expect(cachedUserContext.split(t.reading)).toHaveLength(2)
        expect(reading).toMatch(/\d{1,3}\/100/)
        expect(reading).not.toMatch(/\b(?:19|20)\d{2}\b/)

        // 라벨을 뺀 자리에 두 사람 각자의 사실이 있다.
        expect(rest).toContain(t.years)
        expect(rest.includes(t.love)).toBe(love)
        // 고른 때는 연인으로 읽는 사이에만 — 점성만이면 고를 해가 없을 수 있다.
        if (sources.saju || !love) expect(rest.includes(t.picks)).toBe(love)
        expect(rest.includes(t.months)).toBe(sources.saju)
        expect(userPrompt.split(t.detail)).toHaveLength(3)
        expect(userPrompt.split(t.days)).toHaveLength(2)
        const year = rest.match(/^2034(?: \S\S)? \| .+$/m)?.[0] ?? ''
        const parts = year.split(' | ')
        expect(parts[1]).toMatch(/^A \d+/)
        expect(parts[2]).toMatch(/^B \d+/)
        if (sources.saju)
          for (const part of parts.slice(1, 3))
            expect(part).toMatch(
              lang === 'en'
                ? /: (?:Wood|Fire|Earth|Metal|Water) (?:balancing|helper|burdening|rival|neither)/
                : /: [목화토금수]\([용희기구한]신\)/
            )
        if (sources.astro) expect(year).toMatch(lang === 'en' ? /\bJ\d+|\bS\d+/ : /목성\d+|토성\d+/)
      })

  it('the system prompt names no couple label and follows no verdict on timing', async () => {
    for (const [mode, sources] of Object.entries(MODES))
      for (const lang of ['en', 'ko'] as const) {
        stream.mockClear()
        const { systemPrompt } = await sent(PAIRS[0].persons, sources, lang)
        // 판정 블록을 읽는 법(제목·[VERDICT]·마찰)은 프롬프트에 있어야 한다. 시기 라벨만 찾는다.
        const tags =
          lang === 'en'
            ? /\b(?:supportive|pressing|jolt|no help|heavy runs?|weak start)\b|\bboth[+±-]|summary \(code\)|\bpressed\b|\btie shaken\b|\bcommit row|\b(?:love|work|home)[+±-](?=[\s,·]|$)/im
            : /순함|섞임|버거움|잔잔함|무거운 구간|눌림|눌린|무난|둘다|예민|자리 잡기|묶인 자리|요약\(코드\)|(?:연애|일|집)[+±-](?=[\s,·]|$)/m
        expect(labelHit(systemPrompt, tags), `${mode} ${lang}`).toBeNull()
      }
  })

  it('the patterns do catch the old couple labels', () => {
    // 이 테스트가 헛돌지 않게 — 예전 표가 싣던 줄 그대로 두 언어 모두 걸린다.
    for (const t of [
      '2027-03-05 癸卯 | A- pressing love- | B+ supportive home+ | both±: tie shaken',
      'summary (code): no one pressed 2027-02-03~2027-03-04',
      'both pressed 2027-07-07~2027-08-07 · hardest: 2027-07',
      'commit: 2028, 2031',
    ])
      expect(hit(t, 'en')).not.toBeNull()
    for (const t of [
      '2027-03-05 癸卯 | A- 버거움 연애- | B+ 순함 집+ | 둘다±: 묶인 자리 흔들림',
      '요약(코드): 둘 다 무난 2027-02-03~2027-03-04',
      '둘 다 눌림 2027-07-07~2027-08-07 · 가장 예민: 2027-07',
      '자리 잡기 좋음: 2028, 2031',
    ])
      expect(hit(t, 'ko')).not.toBeNull()
    // 사실의 이름은 걸리지 않는다.
    expect(
      hit(
        '2027 丁未 | A 37 (Direct Officer/Direct Resource): Fire burdening/Earth helper · 未午 union year · partner star · J11→12→1 S7→8 | B 39 (Seven Killings/Indirect Resource): Fire neither/Earth burdening · void 未 | pair: 卯酉 clash on the 辰酉 union',
        'en'
      )
    ).toBeNull()
    expect(
      hit(
        '2027 丁未 | A 37세 (정관/정인): 화(기신)/토(희신) · 未午 육합 년 · 배우자 십성, 일지 충 · 목성11→12→1 | B 39세 (편관/편인): 화(한신)/토(기신) · 공망 未 | 두 일지: 辰酉 육합에 卯酉 충',
        'ko'
      )
    ).toBeNull()
  })
})
