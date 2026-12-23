/**
 * 두 사람 가운데 만 18세가 안 된 사람이 있을 때의 궁합 상담 자료(실제 천체력, 지어낸 사람).
 *
 * 참여자 줄 아래에 사실 한 줄이 붙고, 연애로 읽을 거리(판정과 총점 · 배우자 별 · 도화와 홍염 · 연애 신호 ·
 * 커플 연애의 해)는 자료에 아예 없다. 어른 둘이면 한 글자도 바뀌지 않는다.
 *
 * 나이는 보는 사람의 오늘로 센다 — 참여자 줄의 '(age 17)'과 같은 날짜다.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildCompatCounselorContext, buildCompatCoupleMonthDays, buildCompatCoupleYearDetail } =
  await import('@/lib/compatibility/compatCounselorContext')

const TZ = 'America/Chicago'
const NOW = new Date('2026-12-26T18:00:00Z')
const BOTH = { saju: true, astro: true }

type Lang = 'en' | 'ko'
interface Setup {
  relation?: string
  now?: Date
  viewerTz?: string
  sources?: { saju: boolean; astro: boolean }
}

const seedOf = (date: string, gender: 'male' | 'female') => ({
  date,
  time: gender === 'male' ? '09:15' : '14:40',
  timeUnknown: false,
  gender,
  latitude: 41.8781,
  longitude: -87.6298,
  timeZone: TZ,
  source: {},
})

const inputOf = (a: string, b: string, lang: Lang, set: Setup) => ({
  seeds: [seedOf(a, 'male'), seedOf(b, 'female')] as const,
  viewerTz: set.viewerTz ?? TZ,
  now: set.now ?? NOW,
  lang,
  sources: set.sources ?? BOTH,
  withAstro: true,
})

async function data(a: string, b: string, lang: Lang, set: Setup = {}): Promise<string> {
  const context = await buildCompatCounselorContext({
    ...inputOf(a, b, lang, set),
    persons: [
      { name: 'Leo', date: a, time: '09:15' },
      { name: 'Mia', date: b, time: '14:40', relation: set.relation ?? 'lover' },
    ],
  })
  return context.cachedUserContext
}

const ONE = { en: 'One of them is under 18 today.', ko: '한 사람은 오늘 만 18세 미만이다.' }
const TWO = { en: 'Both of them are under 18 today.', ko: '두 사람 모두 오늘 만 18세 미만이다.' }

/** 연애로 읽을 거리 — 고른 관계(참여자 줄의 이름표)만 빼고 어디에도 없어야 한다. */
const ROMANCE: Record<Lang, RegExp> = {
  en: /VERDICT|TOP BONDS|score \d|spouse|wife|husband|marri|wedding|desire|attract|soulmate|love|peach.?blossom|red charm|partner star/i,
  // 범례의 '합 = 서로 끌림, 충 = 서로 밀어냄'은 글자 사이의 관계다.
  ko: /총평|판정|(?<!서로 )끌림|총점|배우자|아내|남편|처성|부성|결혼|연애|욕망|천생|도화|년살|홍염/,
}
const withoutPicked = (text: string) => text.replace(/^(B \(Mia\): .*) - .*$/m, '$1')

describeRealEphemeris('couple data with somebody under 18', () => {
  it.each([
    ['12 and 41', '1985-03-14', '2014-06-20', ONE],
    ['15 and 16', '2010-04-11', '2011-05-02', TWO],
    ['17 years and 364 days', '1999-01-07', '2008-12-27', ONE],
    ['parent and baby', '1990-02-03', '2026-08-30', ONE],
  ])(
    '%s: the fact is there, nothing to read as romance is',
    async (_, a, b, line) => {
      for (const lang of ['en', 'ko'] as const) {
        const text = await data(a, b, lang)
        const [people] = text.split(/\n(?=\[(?:Meta|메타)\])/)
        expect(people.split('\n').at(-1)).toBe(line[lang])
        expect(text.split(line[lang])).toHaveLength(2)
        expect(withoutPicked(text).match(ROMANCE[lang])?.[0] ?? null).toBeNull()
        // 친구 · 가족 풀이의 재료는 그대로 있다.
        for (const kept of lang === 'en'
          ? ['== Natal core ==', '== Synastry ==', '== COUPLE YEARS ==', '== Timing (']
          : ['== 본명 핵심 ==', '== 시너스트리 ==', '== 커플 해마다 ==', '== 시기 ('])
          expect(text).toContain(kept)
      }
    },
    60_000
  )

  it('the same for one system alone and for every relation somebody can pick', async () => {
    for (const sources of [
      { saju: true, astro: false },
      { saju: false, astro: true },
    ])
      for (const relation of ['spouse', 'crush', 'family', 'other']) {
        const text = await data('1985-03-14', '2014-06-20', 'en', { sources, relation })
        expect(text).toContain(ONE.en)
        expect(withoutPicked(text).match(ROMANCE.en)?.[0] ?? null).toBeNull()
      }
  }, 60_000)

  it.each([
    ['exactly 18 today', '1999-01-07', '2008-12-26'],
    ['two adults', '1984-08-17', '1986-05-02'],
  ])(
    '%s: read as before',
    async (_, a, b) => {
      const en = await data(a, b, 'en')
      expect(en).not.toContain('under 18')
      expect(en.startsWith('== Reading (decided in code) ==\n[VERDICT]')).toBe(true)
      expect(en).toContain('[CRITICAL · spouse-stars (ten-gods)]')
      expect(en).toContain('== COUPLE LOVE YEARS ==')
      const ko = await data(a, b, 'ko')
      expect(ko).not.toContain('만 18세 미만')
      expect(ko).toContain('== 커플 연애의 해 ==')
    },
    60_000
  )

  it('born on 29 February: 17 until the end of February, 18 on 1 March', async () => {
    const at = (now: string) =>
      data('1999-01-07', '2012-02-29', 'en', {
        now: new Date(now),
        sources: { saju: true, astro: false },
      })
    expect(await at('2030-02-28T18:00:00Z')).toContain('(age 17)')
    expect(await at('2030-02-28T18:00:00Z')).toContain(ONE.en)
    expect(await at('2030-03-01T18:00:00Z')).not.toContain('under 18')
  }, 60_000)

  it('counts by the day of the person who looks, like the age beside the name', async () => {
    const at = (viewerTz: string) =>
      data('1999-01-07', '2008-12-26', 'en', {
        now: new Date('2026-12-26T05:00:00Z'),
        viewerTz,
        sources: { saju: true, astro: false },
      })
    const honolulu = await at('Pacific/Honolulu')
    expect(honolulu).toContain('(age 17)')
    expect(honolulu).toContain(ONE.en)
    const seoul = await at('Asia/Seoul')
    expect(seoul).toContain('(age 18)')
    expect(seoul).not.toContain('under 18')
  }, 60_000)

  it('more than two people: how many of them', async () => {
    const context = await buildCompatCounselorContext({
      ...inputOf('1985-03-14', '2014-06-20', 'en', { sources: { saju: true, astro: false } }),
      persons: [
        { name: 'Leo', date: '1985-03-14', time: '09:15' },
        { name: 'Mia', date: '2014-06-20', time: '14:40', relation: 'family' },
        { name: 'Kim', date: '2012-01-09', time: '08:00', relation: 'family' },
      ],
    })
    expect(context.cachedUserContext).toContain('\n2 of them are under 18 today.\n')
  }, 60_000)

  it('the day pillar stands for love only between two adults who read love', async () => {
    const legend = async (b: string, relation: string) =>
      (await data('1984-08-17', b, 'en', { relation })).match(/day = [a-z ]+/)?.[0]
    expect(await legend('1986-05-02', 'lover')).toBe('day = love and closest ties')
    expect(await legend('1986-05-02', 'family')).toBe('day = closest ties')
    expect(await legend('2011-05-02', 'lover')).toBe('day = closest ties')
  }, 60_000)

  it('the tables for a named year and a named month carry no love signs either', async () => {
    const ask = (b: string, relation: string) => ({
      ...inputOf('1985-03-14', b, 'en', {}),
      relation,
      texts: ['How will June 2029 be for us?'],
    })
    for (const build of [buildCompatCoupleYearDetail, buildCompatCoupleMonthDays]) {
      const young = await build(ask('2014-06-20', 'lover'))
      expect(young).not.toBe('')
      expect(young).toBe(await build(ask('2014-06-20', 'family')))
      expect(young.match(ROMANCE.en)?.[0] ?? null).toBeNull()
      const adults = await build(ask('1986-05-02', 'lover'))
      expect(adults).not.toBe(await build(ask('1986-05-02', 'family')))
    }
  }, 60_000)
})
