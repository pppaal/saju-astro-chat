/**
 * 연애·결혼의 해 순위(## LOVE YEARS) — 해마다 표의 신호로 코드가 고른다.
 *
 * 왜 잠그나: 사실만 준 상담사가 '언제 결혼하나요?'에 두 번 다른 해를 말했고, 그 가운데 하나는 표에
 * 연애 신호가 없는 해였다. 같은 사람은 무엇을 어떻게 묻든 같은 해를 들어야 한다.
 */
import { describe, expect, it } from 'vitest'
import {
  LOVE_YEAR_MIN_AGE,
  LOVE_YEAR_MIN_DAYS_LEFT,
  LOVE_YEAR_WEIGHT,
  LOVE_YEAR_WINDOW,
  formatLoveYears,
  loveYearSigns,
  rankLoveYears,
  type LoveYearRanking,
} from '@/lib/destiny/loveYears'
import { buildLifeMap, type LifeHouseStatus, type LifeYear } from '@/lib/destiny/lifeMap'
import type { LoveSign } from '@/lib/destiny/periodFacts'
import { buildDestinyContext, counselorDayAnchor } from '@/lib/destiny/counselorContext'

const TODAY = '2026-12-23'

/** 표의 한 해 — 사주 해(입춘~입춘 전날). born 해로 나이를 준다. */
function year(
  y: number,
  over: { love?: LoveSign[]; jupiter?: number[]; saturn?: number[]; born?: number } = {}
): LifeYear {
  return {
    year: y,
    age: y - (over.born ?? 1990),
    from: `${y}-02-04`,
    through: `${y + 1}-02-03`,
    stem: '甲',
    branch: '子',
    verdict: { tone: 'mixed', voidHit: false, areas: {}, love: over.love ?? [] },
    jupiter: over.jupiter,
    saturn: over.saturn,
  }
}
const span = (from: number, to: number, over: Record<number, Parameters<typeof year>[1]> = {}) =>
  Array.from({ length: to - from + 1 }, (_, i) => year(from + i, over[from + i]))
const yearsOf = (r: LoveYearRanking) => r.ranks.map((g) => g.map((x) => x.year.year))

describe('loveYearSigns — exactly the signs in the year table', () => {
  it('adds Jupiter/Saturn in the 7th and Jupiter in the 5th to the saju signs, strongest first', () => {
    expect(
      loveYearSigns(year(2030, { love: ['charm', 'partner'], jupiter: [5, 6, 7], saturn: [7, 8] }))
    ).toEqual(['partner', 'jupiter7', 'saturn7', 'charm', 'jupiter5'])
    expect(loveYearSigns(year(2030, { jupiter: [6, 8], saturn: [5] }))).toEqual([])
    expect(loveYearSigns({ year: 2030, age: 30, from: '', through: '' })).toEqual([])
  })
})

describe('rankLoveYears — the rule', () => {
  it('weights: partner star = seat union > a 7th-house passage > attraction; a seat clash adds nothing', () => {
    expect(LOVE_YEAR_WEIGHT).toEqual({
      partner: 3,
      tie: 3,
      jupiter7: 2,
      saturn7: 2,
      charm: 1,
      jupiter5: 1,
      shake: 0,
    })
    const r = rankLoveYears(
      span(2027, 2038, {
        2028: { love: ['partner', 'tie'] }, // 6
        2030: { love: ['partner'], saturn: [7] }, // 5
        2031: { love: ['tie', 'charm'] }, // 4
        2033: { jupiter: [7] }, // 2 — 이미 세 해가 찼다
      }),
      TODAY
    )
    expect(yearsOf(r)).toEqual([[2028], [2030], [2031]])
    expect(r.ranks.map((g) => g[0].score)).toEqual([6, 5, 4])
  })

  it('a seat clash is listed but moves the year neither up nor down', () => {
    const r = rankLoveYears(
      span(2027, 2038, { 2029: { love: ['partner', 'shake'] }, 2032: { love: ['partner'] } }),
      TODAY
    )
    expect(yearsOf(r)).toEqual([[2029, 2032]])
    expect(r.ranks[0][0].signs).toEqual(['partner', 'shake'])
  })

  it('ties share a rank, nearest year first, and are never cut to make three', () => {
    const r = rankLoveYears(
      span(2027, 2038, {
        2028: { love: ['partner', 'tie'] },
        2029: { love: ['partner'] },
        2031: { love: ['tie'] },
        2035: { love: ['partner'] },
        2036: { love: ['tie'] },
        2037: { jupiter: [7] },
      }),
      TODAY
    )
    expect(yearsOf(r)).toEqual([[2028], [2029, 2031, 2035, 2036]])
  })

  it('attraction alone is not enough to rank a year', () => {
    const r = rankLoveYears(
      span(2027, 2038, { 2028: { love: ['charm'] }, 2030: { jupiter: [5] } }),
      TODAY
    )
    expect(r.ranks).toEqual([])
    expect(r.window).toEqual({ from: 2027, to: 2038 })
    // 둘이 함께면 무게 2 — 오른다.
    expect(
      yearsOf(rankLoveYears(span(2027, 2038, { 2028: { love: ['charm'], jupiter: [5] } }), TODAY))
    ).toEqual([[2028]])
  })

  it('only years from now: a past year never, the running year only while enough of it is left', () => {
    const years = span(2020, 2040, { 2020: { love: ['partner', 'tie'] }, 2026: { love: ['tie'] } })
    // 2026년(2027-02-03 까지)은 12월 23일에 42일 남았다.
    expect(rankLoveYears(years, TODAY).window).toEqual({ from: 2027, to: 2038 })
    expect(yearsOf(rankLoveYears(years, TODAY))).toEqual([])
    expect(yearsOf(rankLoveYears(years, '2026-06-01'))).toEqual([[2026]])
    // 경계 — 정확히 90일 남으면 다음 해부터.
    expect(LOVE_YEAR_MIN_DAYS_LEFT).toBe(90)
    expect(rankLoveYears(years, '2026-11-05').window?.from).toBe(2027)
    expect(rankLoveYears(years, '2026-11-04').window?.from).toBe(2026)
  })

  it('only from age 18, for twelve years', () => {
    expect([LOVE_YEAR_MIN_AGE, LOVE_YEAR_WINDOW]).toEqual([18, 12])
    const born = 2014
    const years = Array.from({ length: 30 }, (_, i) =>
      year(2027 + i, { born, love: [2030, 2033, 2044].includes(2027 + i) ? ['partner'] : [] })
    )
    const r = rankLoveYears(years, TODAY)
    // 만 18세가 되는 해(2032)부터 12년 — 2030(16세)도 2044(30세)도 들지 않는다.
    expect(r.window).toEqual({ from: 2032, to: 2043 })
    expect(yearsOf(r)).toEqual([[2033]])
    expect(rankLoveYears([], TODAY)).toEqual({ window: null, ranks: [] })
  })

  it('pure: the same ranking whatever the row order, and the input is left alone', () => {
    const years = span(2020, 2045, {
      2028: { love: ['partner'] },
      2031: { love: ['tie'] },
      2034: { love: ['partner'], jupiter: [7] },
    })
    const shuffled = [...years].reverse()
    const before = JSON.stringify(shuffled)
    expect(rankLoveYears(shuffled, TODAY)).toEqual(rankLoveYears(years, TODAY))
    expect(JSON.stringify(shuffled)).toBe(before)
  })
})

describe('formatLoveYears — facts, not scores', () => {
  const both = { saju: true, astro: true }
  const text = (
    years: LifeYear[],
    locale: 'en' | 'ko' = 'en',
    sources = both,
    houses: LifeHouseStatus = 'ok'
  ) => formatLoveYears({ sources, years, houses }, TODAY, locale)

  it('names the signs of each year and marks ties (en/ko)', () => {
    const years = span(2027, 2038, {
      2029: { love: ['partner'], saturn: [7] },
      2031: { love: ['tie', 'charm', 'shake'] },
      2034: { love: ['partner'], jupiter: [5] },
    })
    const en = text(years).split('\n')
    expect(en[0]).toBe(
      '## LOVE YEARS (for when to marry or meet someone: 2027~2038 ranked by code on love signs, partner star and seat union, then Jupiter or Saturn in the 7th house, then peach blossom and Jupiter in the 5th; a seat clash is shown, not counted; years on one line tie)'
    )
    expect(en.slice(1)).toEqual([
      'rank 1: 2029 甲子 age 39, partner star, Saturn in the 7th house',
      'rank 2 (tie): 2031 甲子 age 41, seat union, peach blossom, seat clash · 2034 甲子 age 44, partner star, Jupiter in the 5th house',
    ])
    const ko = text(years, 'ko').split('\n')
    expect(ko[0]).toMatch(
      /^## 연애의 해 \(결혼·만남 시기용: 2027~2038년을 연애 신호로 코드가 매긴 순위\./
    )
    expect(ko.slice(1)).toEqual([
      '1위: 2029 甲子 만 39세, 배우자 별, 토성 7하우스',
      '2위 (동점): 2031 甲子 만 41세, 일지 합, 도화, 일지 충 · 2034 甲子 만 44세, 배우자 별, 목성 5하우스',
    ])
    expect(en.slice(1).join('\n')).not.toMatch(/score|point|\b[56]\b(?!th)/)
  })

  it('no year with enough signs: says so', () => {
    expect(text(span(2027, 2038)).split('\n')[1]).toBe(
      'no year in that span carries enough love signs to rank'
    )
    expect(text(span(2027, 2038), 'ko').split('\n')[1]).toBe(
      '순위에 넣을 만한 연애 신호가 든 해가 없음'
    )
  })

  it('astrology only without houses: nothing to rank, with the reason', () => {
    const astro = { saju: false, astro: true }
    const bare = span(2027, 2038).map(({ verdict: _v, stem: _s, branch: _b, ...y }) => y)
    expect(text(bare, 'en', astro, 'time-unknown')).toBe(
      '## LOVE YEARS\nno year can be ranked: the birth time is unknown, so there are no houses'
    )
    expect(text(bare, 'ko', astro, 'place-unknown')).toBe(
      '## 연애의 해\n매길 수 있는 해가 없음: 출생지를 몰라 하우스가 없음'
    )
  })
})

// 실제 엔진 경로 — 전역 setup 의 모의 천체력이라 하우스 숫자는 모양만 본다.
describe('through the real life map and counselor context', () => {
  const PERSON = {
    birthDate: '1990-05-15',
    birthTime: '14:30',
    gender: 'female' as const,
    timeZone: 'Asia/Seoul',
    latitude: 37.5665,
    longitude: 126.978,
  }
  const at = (month: number, day: number, y = 2026) =>
    counselorDayAnchor({ year: y, month, day }, 'Asia/Seoul')

  it.each([
    ['saju only', { saju: true, astro: false }, false],
    ['saju only, birth time unknown', { saju: true, astro: false }, true],
    ['both', { saju: true, astro: true }, false],
    ['both, birth time unknown', { saju: true, astro: true }, true],
    ['astrology only', { saju: false, astro: true }, false],
    ['astrology only, birth time unknown', { saju: false, astro: true }, true],
  ] as const)(
    '%s: every ranked year carries its signs in the year table',
    async (_n, sources, unknown) => {
      const map = await buildLifeMap(
        { ...PERSON, birthTimeUnknown: unknown, birthTime: unknown ? '12:00' : PERSON.birthTime },
        { now: at(12, 23), sources }
      )
      const r = rankLoveYears(map.years, TODAY)
      const table = new Map(map.years.map((y) => [y.year, y]))
      for (const g of r.ranks.flat()) {
        expect(g.signs.length).toBeGreaterThan(0)
        expect(loveYearSigns(table.get(g.year.year)!)).toEqual(g.signs)
        if (!sources.saju) expect(g.signs.every((s) => /^(jupiter|saturn)/.test(s))).toBe(true)
        if (unknown || !sources.astro)
          expect(g.signs.every((s) => !/^(jupiter|saturn)/.test(s))).toBe(true)
      }
      if (sources.saju) expect(yearsOf(r)[0]?.length).toBeGreaterThan(0)
      if (!sources.saju && unknown)
        expect(formatLoveYears(map, TODAY, 'en')).toContain('no year can be ranked')
    }
  )

  it('stable for one person: any day of the same months gives the same years', async () => {
    const seen = new Set<string>()
    for (const [m, d] of [
      [11, 20],
      [12, 7],
      [12, 23],
      [12, 31],
    ]) {
      const { daily } = await buildDestinyContext(
        { ...PERSON, timezone: PERSON.timeZone },
        at(m, d),
        'en',
        undefined,
        { saju: true, astro: false }
      )
      seen.add(daily.slice(daily.indexOf('## LOVE YEARS')).split('\n\n')[0])
    }
    expect(seen.size).toBe(1)
    // 해가 바뀐 뒤(표의 창이 한 해 움직인 뒤)에도 같은 순위다.
    const next = await buildDestinyContext(
      { ...PERSON, timezone: PERSON.timeZone },
      at(3, 1, 2027),
      'en',
      undefined,
      { saju: true, astro: false }
    )
    expect(seen.has(next.daily.slice(next.daily.indexOf('## LOVE YEARS')).split('\n\n')[0])).toBe(
      true
    )
  })
})
