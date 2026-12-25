/**
 * 연인이 아닌 두 어른(친구 · 가족 · 형제자매 · 동료 · 동업자)의 궁합 상담 자료 — 실제 천체력, 지어낸 사람.
 *
 * 총평과 점수는 궁합 페이지와 같은 값 그대로 있고, 끌림 · 연애 · 결혼 · 배우자로 읽을 말만 없다. 연인 ·
 * 부부 같은 사이와 '기타'에는 그 말이 그대로 있다.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildCompatCounselorContext } = await import('@/lib/compatibility/compatCounselorContext')

const NOW = new Date('2026-12-26T12:00:00Z')
const LANGS = ['en', 'ko'] as const
type Lang = (typeof LANGS)[number]
type Sex = 'male' | 'female'
interface Person {
  date: string
  time: string
  gender: Sex
  timeZone: string
  latitude: number
  longitude: number
}
const at = (date: string, time: string, gender: Sex, place: [string, number, number]): Person => ({
  date,
  time,
  gender,
  timeZone: place[0],
  latitude: place[1],
  longitude: place[2],
})
const NAIROBI: [string, number, number] = ['Africa/Nairobi', -1.2921, 36.8219]
const AUCKLAND: [string, number, number] = ['Pacific/Auckland', -36.8485, 174.7633]
const CHICAGO: [string, number, number] = ['America/Chicago', 41.8781, -87.6298]

/** 세 쌍이 모든 연애 근거를 한 번 이상 건드린다: 도화 · 홍염, 배우자 별(일간 · 일지), 일간의 합, 일지의 합과 충. */
const PAIRS: Record<string, [Person, Person]> = {
  'peach blossom, red charm, colliding day branches': [
    at('1990-04-05', '17:40', 'female', NAIROBI),
    at('1987-10-21', '06:10', 'male', AUCKLAND),
  ],
  'partner stars both ways': [
    at('1984-08-17', '09:15', 'male', CHICAGO),
    at('1986-05-02', '14:40', 'female', CHICAGO),
  ],
  'combining day stems': [
    at('1991-03-02', '11:20', 'male', CHICAGO),
    at('1992-07-19', '08:05', 'female', AUCKLAND),
  ],
}

const NOT_A_COUPLE = ['friend', 'family', 'sibling', 'colleague', 'business'] as const
const MAYBE_A_COUPLE = ['lover', 'crush', 'engaged', 'ex', 'other'] as const
/** 결혼할 때를 고른 줄 — 이미 결혼한 두 사람에게는 이 줄만 없다. */
const WEDDING_ROW: Record<Lang, RegExp> = {
  en: /^(?:marriage, the |\d{4}, (?:best weeks for|weeks to avoid for) a wedding)/,
  ko: /^(?:결혼, |\d{4}년에 식)/,
}

/** 끌림 · 연애 · 결혼으로 읽을 말 — 고른 관계의 이름표만 빼고 어디에도 없어야 한다. */
const ROMANCE: Record<Lang, RegExp> = {
  en: /spouse|wife|husband|marri|wedding|desire|attract|soulmate|\blov(?:e|es|ing|ers?)\b|romanc|romantic|chemistry|physical pull|partner star|partnership house|merging|peach.?blossom|red charm/i,
  ko: /배우자|아내|남편|처성|부성|결혼|연애|욕망|천생|도화|년살|홍염|끌림|끌려|끌리|설렘|애정|사랑|동반자/,
}

async function data(pair: [Person, Person], relation: string, lang: Lang): Promise<string> {
  const [a, b] = pair
  const seed = (p: Person) => ({ ...p, timeUnknown: false, source: {} })
  const context = await buildCompatCounselorContext({
    seeds: [seed(a), seed(b)],
    persons: [
      { name: 'Wanja', date: a.date, time: a.time },
      { name: 'Noah', date: b.date, time: b.time, relation },
    ],
    viewerTz: 'America/New_York',
    now: NOW,
    lang,
    sources: { saju: true, astro: true },
    withAstro: true,
  })
  return context.cachedUserContext.replace(/^(B \(Noah\): .*) - .*$/m, '$1')
}

const verdictLine = (text: string) => text.split('\n')[1]

describeRealEphemeris('two adults who are not a couple', () => {
  it.each(Object.keys(PAIRS))(
    '%s: nothing about attraction, marriage or a spouse, for every such relation',
    async (name) => {
      for (const lang of LANGS) {
        const couple = await data(PAIRS[name], 'lover', lang)
        expect(couple).toMatch(ROMANCE[lang])
        for (const relation of NOT_A_COUPLE) {
          const text = await data(PAIRS[name], relation, lang)
          const hit = text.match(new RegExp(`.{0,60}(?:${ROMANCE[lang].source}).{0,60}`, 'i'))
          expect({ relation, hit: hit?.[0] ?? null }).toEqual({ relation, hit: null })
          // 점수와 이름표는 궁합 페이지와 같은 값 그대로다.
          const score = lang === 'en' ? /score \d+\/100/ : /점수 \d+\/100/
          expect(verdictLine(text).match(score)?.[0]).toBe(verdictLine(couple).match(score)?.[0])
          // 풀이의 재료는 그대로 있다.
          for (const kept of lang === 'en'
            ? ['[TOP BONDS', '[TOP FRICTIONS', '[BOTH SYSTEMS AGREE ON]', '== Synastry ==']
            : ['[통하는 점 상위 3', '[마찰 상위 3', '[두 체계가 같은 말]', '== 시너스트리 =='])
            expect(text).toContain(kept)
        }
      }
    },
    240_000
  )

  it('people who may be a couple are all read the same way as partners', async () => {
    const pair = PAIRS['peach blossom, red charm, colliding day branches']
    for (const lang of LANGS) {
      const lover = await data(pair, 'lover', lang)
      for (const relation of MAYBE_A_COUPLE)
        expect({ relation, same: (await data(pair, relation, lang)) === lover }).toEqual({
          relation,
          same: true,
        })
      // 부부는 그 결혼 줄과, 그 줄을 설명하는 표 머리말만 빠지고 나머지는 같다.
      const lines = async (relation: string) =>
        (await data(pair, relation, lang))
          .split('\n')
          .filter((l) => !/2027-01-05~2028-01-04/.test(l))
      const [partners, spouses] = [await lines('lover'), await lines('spouse')]
      expect(partners.filter((l) => WEDDING_ROW[lang].test(l)).length).toBeGreaterThan(0)
      expect(spouses).toEqual(partners.filter((l) => !WEDDING_ROW[lang].test(l)))
      expect(lover).toContain(lang === 'en' ? 'Your spouse seats (' : '배우자 자리')
      expect(lover).toMatch(lang === 'en' ? /Attraction stars \(/ : /끌림의 신살\(/)
    }
  }, 240_000)
})
