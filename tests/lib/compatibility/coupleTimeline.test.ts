/**
 * 커플 시기표(coupleTimeline) — 순수 부분: 한 줄의 모양(두 사람의 칸), 두 일지에 함께 하는 일(삼합 ·
 * 묶인 두 일지의 충), 상대 일주와 맺는 대운의 관계, 찾아보기 줄(사실만 다시 묶음), 커플 연애의 해 순위,
 * 점성만·한쪽 시각 미상의 꼴. 판정(눌림·무난·가장 예민)은 어디에도 없어야 한다. 천체력이 필요 없다.
 */
import { describe, it, expect } from 'vitest'
import {
  COUPLE_LOVE_YEAR_SPAN,
  calendarMonthsOf,
  coupleMonthsCover,
  coupleYearsDegraded,
  formatCoupleLoveYears,
  formatCoupleMonths,
  formatCoupleYearDetail,
  formatCoupleYears,
  pairHits,
  rankCoupleLoveYears,
  skyText,
  type CoupleMonth,
  type CoupleYear,
  type CoupleYears,
} from '@/lib/compatibility/coupleTimeline'
import type { LifeCycle, LifeMap, LifeMilestone, LifeYear } from '@/lib/destiny/lifeMap'
import { loveSignsOf, periodRelations, type PeriodNatal } from '@/lib/destiny/periodFacts'
import type { ExactHit } from '@/lib/destiny/skyScan'
import { STEMS, BRANCHES } from '@/lib/saju/constants'

// 庚午 辛巳 庚辰 癸未, 여자 — 용신 수 · 희신 토 · 기신 화 · 구신 목.
const ANN: PeriodNatal = {
  dayStem: '庚',
  dayBranch: '辰',
  gender: 'female',
  pillars: {
    year: { stem: '庚', branch: '午' },
    month: { stem: '辛', branch: '巳' },
    day: { stem: '庚', branch: '辰' },
    time: { stem: '癸', branch: '未' },
  },
  includeHour: true,
  voidBranches: ['申', '酉'],
  roles: { 수: 'balancing', 토: 'helper', 화: 'burdening', 목: 'rival' },
}
// 戊辰 壬戌 辛酉 壬辰, 남자 — 용신 목 · 희신 수 · 기신 토 · 구신 금. 두 일지는 辰酉 육합.
const BEN: PeriodNatal = {
  dayStem: '辛',
  dayBranch: '酉',
  gender: 'male',
  pillars: {
    year: { stem: '戊', branch: '辰' },
    month: { stem: '壬', branch: '戌' },
    day: { stem: '辛', branch: '酉' },
    time: { stem: '壬', branch: '辰' },
  },
  includeHour: true,
  voidBranches: ['子', '丑'],
  roles: { 목: 'balancing', 수: 'helper', 토: 'burdening', 금: 'rival' },
}
const LOVE = { love: true }
const JUDGED =
  /decided in code|summary|press|hardest|open run|clear|commit|both[+-]|\b[AB][+-]|(?:love|work|home|ideas)[+-]|눌림|무난|예민|둘다|요약|판정|(?:연애|일|집|계획)[+-]/

/** 갑자 순번으로 그해 간지. */
const gz = (y: number) => {
  const i = (((y - 4) % 60) + 60) % 60
  return { stem: STEMS[i % 10].name, branch: BRANCHES[i % 12].name }
}
const lifeYear = (n: PeriodNatal | undefined, born: number, y: number): LifeYear => {
  const p = gz(y)
  return {
    year: y,
    age: y - born,
    from: n ? `${y}-02-04` : `${y}-01-01`,
    through: n ? `${y + 1}-02-03` : `${y}-12-31`,
    ...(n
      ? { ...p, love: loveSignsOf(n, p.stem, p.branch, periodRelations(n, p.stem, p.branch)) }
      : {}),
  }
}
function map(
  n: PeriodNatal | undefined,
  born: number,
  years: LifeYear[],
  over: Partial<LifeMap> = {}
): LifeMap {
  return {
    sources: { saju: !!n, astro: false },
    period: n,
    cycles: [],
    milestones: [],
    years,
    houses: 'off',
    ...over,
  }
}
/** 두 사람의 표 — edit 로 해마다 하우스·신호를 얹는다. */
function table(
  from: number,
  to: number,
  o: {
    saju?: boolean
    a?: Partial<LifeMap>
    b?: Partial<LifeMap>
    edit?: (y: LifeYear, who: 'A' | 'B') => void
  } = {}
): CoupleYears {
  const [na, nb] = o.saju === false ? [undefined, undefined] : [ANN, BEN]
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const rowsOf = (n: PeriodNatal | undefined, born: number, who: 'A' | 'B') =>
    years.map((y) => {
      const r = lifeYear(n, born, y)
      o.edit?.(r, who)
      return r
    })
  const ya = rowsOf(na, 1990, 'A')
  const yb = rowsOf(nb, 1988, 'B')
  return {
    a: map(na, 1990, ya, o.a),
    b: map(nb, 1988, yb, o.b),
    rows: years.map(
      (year, i): CoupleYear => ({
        year,
        stem: ya[i].stem,
        branch: ya[i].branch,
        a: ya[i],
        b: yb[i],
      })
    ),
  }
}

describe('pairHits — what a branch does to the two day branches together', () => {
  it('a trine through both, a clash on one of two joined seats, and nothing otherwise', () => {
    expect(pairHits('申', '子', '辰')).toEqual([
      { kind: 'trine', branches: '申子辰', element: '수' },
    ])
    // 辰酉 육합 — 戌은 辰을, 卯는 酉를 충한다.
    expect(pairHits('戌', '辰', '酉')).toEqual([{ kind: 'tieClash', clash: '戌辰', tie: '辰酉' }])
    expect(pairHits('卯', '辰', '酉')).toEqual([{ kind: 'tieClash', clash: '卯酉', tie: '辰酉' }])
    expect(pairHits('巳', '辰', '酉')).toEqual([])
    // 묶이지 않은 두 일지의 충은 각자의 칸에만 있다.
    expect(pairHits('午', '子', '寅')).toEqual([])
  })
})

describe('formatCoupleYears', () => {
  it("one row a year: pillar | A's part | B's part | what the branch does to both day branches", () => {
    const lines = formatCoupleYears(table(2028, 2030), 'en', LOVE).split('\n')
    expect(lines[0]).toBe('== COUPLE YEARS ==')
    expect(lines[1]).toBe(
      `(one row per saju year from Ipchun, early February: pillar | A's part | B's part. A part = the age that person turns that year (ten gods): its elements (stem/branch, each with its role in that person's chart) · relations to that person's natal pillars · love signs. What the year does to the partner's day pillar = "close ties" and "self" in the partner's part. pair = what its branch does to the two day branches together)`
    )
    expect(lines.slice(2, 6).map((l) => l.split(':')[0])).toEqual([
      '- ten gods',
      '- elements',
      '- relations',
      '- love signs',
    ])
    expect(lines.slice(6, 9)).toEqual([
      '2028 戊申 | A 38 (Indirect Resource/Companion): Earth helper/Metal neither · void 申 · work: joined + lightly opposed, plans: joined | B 40 (Direct Resource/Rob Wealth): Earth burdening/Metal rival · no natal relation',
      '2029 己酉 | A 39 (Direct Resource/Rob Wealth): Earth helper/Metal neither · void 酉 · work: lightly joined, close ties: joined · seat union, peach blossom | B 41 (Indirect Resource/Companion): Earth burdening/Metal rival · home: joined, work: lightly opposed, close ties: lightly opposed, plans: joined',
      '2030 庚戌 | A 40 (Companion/Indirect Resource): Metal neither/Earth helper · home: lightly joined, work: lightly opposed, close ties: opposed, plans: lightly opposed · seat clash | B 42 (Rob Wealth/Direct Resource): Metal rival/Earth burdening · home: opposed, close ties: lightly opposed, plans: opposed | pair: 戌辰 clash on the 辰酉 union',
    ])
  })

  it('KO: the same rows with Korean words', () => {
    const ko = formatCoupleYears(table(2028, 2030), 'ko', LOVE).split('\n')
    expect(ko[0]).toBe('== 커플 해마다 ==')
    expect(ko).toContain(
      '2030 庚戌 | A 40세 (비견/편인): 금(한신)/토(희신) · 집: 가볍게 이어짐, 하는 일: 약한 부딪힘, 가까운 사이: 맞부딪침, 계획: 약한 부딪힘 · 일지 충 | B 42세 (겁재/정인): 금(구신)/토(기신) · 집: 맞부딪침, 가까운 사이: 약한 부딪힘, 계획: 맞부딪침 | 두 일지: 辰酉 육합에 戌辰 충'
    )
    expect(ko.join('\n')).not.toMatch(/\b(?:clash|union|helper|pair)\b/)
  })

  it('no verdict words in either language', () => {
    for (const lang of ['en', 'ko'] as const)
      expect(formatCoupleYears(table(2016, 2056), lang, LOVE)).not.toMatch(JUDGED)
  })

  it('the glance lines only regroup facts: A, B, and where the two overlap', () => {
    const lines = formatCoupleYears(table(2026, 2037), 'en', LOVE).split('\n')
    // 庚(A): 수 용신 · 화 기신, 辛(B): 목 용신 · 토 기신 — 병오·정미(화)·병진·정사(화), 무신~경술(토)…
    expect(lines.filter((l) => l.startsWith('at a glance'))).toEqual([
      'at a glance · with the balancing element (anything opposed in that stretch is in its row): A 2031~2033 · B 2034~2035',
      'at a glance · with the burdening element: A 2026~2027, 2036~2037 · B 2027~2030, 2033, 2036 · both 2027, 2036',
      'at a glance · day branch joined (union or trine): A 2029 · B 2036',
      'at a glance · day branch clashed: A 2030 · B 2035',
    ])
    // 아무에게도 없는 사실은 줄이 없고, 한 사람에게만 없으면 '없음'이라 적는다.
    const short = formatCoupleYears(table(2030, 2030), 'ko', LOVE)
    expect(short).toContain('한눈에 · 일지가 충: A 2030 · B 없음')
    expect(short).not.toContain('일지가 합')
  })

  it('a chart without a burdening element says so — a bare "none" would read as no hard years', () => {
    const free: PeriodNatal = { ...BEN, roles: { 목: 'balancing', 수: 'helper' } }
    const glance = (lang: 'en' | 'ko') =>
      formatCoupleYears(table(2026, 2037, { b: { period: free } }), lang, LOVE)
        .split('\n')
        .filter((l) => /^(?:at a glance|한눈에)/.test(l))
    expect(glance('en')).toEqual([
      'at a glance · with the balancing element (anything opposed in that stretch is in its row): A 2031~2033 · B 2034~2035',
      'at a glance · with the burdening element: A 2026~2027, 2036~2037 · B none (this chart has no burdening element)',
      'at a glance · day branch joined (union or trine): A 2029 · B 2036',
      'at a glance · day branch clashed: A 2030 · B 2035',
    ])
    expect(glance('ko')[1]).toBe(
      '한눈에 · 기신 오행이 든 때: A 2026~2027, 2036~2037 · B 없음(이 차트엔 기신이 없음)'
    )
  })

  it('houses and life milestones sit in the part of the person they belong to', () => {
    const milestone: LifeMilestone = {
      kind: 'saturn_return_1',
      exact: '2029-06-01',
      lastExact: '2029-06-01',
      at: Date.UTC(2029, 5, 1),
    }
    const t = table(2028, 2030, {
      a: { houses: 'ok', milestones: [milestone], sources: { saju: true, astro: true } },
      b: { houses: 'time-unknown', sources: { saju: true, astro: true } },
      edit: (y, who) => {
        if (who === 'A') Object.assign(y, { jupiter: [2, 3], saturn: [8] })
      },
    })
    const en = formatCoupleYears(t, 'en', LOVE)
    expect(en).toContain('J/S = the natal houses Jupiter/Saturn pass through for that person')
    expect(en).toContain('\nB (birth time unknown: no houses)\n')
    expect(en).toMatch(
      /^2029 己酉 \| A 39 .+ · J2→3 S8 · first Saturn return 2029-06-01 \| B 41 [^|]+$/m
    )
    expect(en.split('\n').find((l) => l.startsWith('2030 '))).not.toContain('Saturn return')
  })

  it("ten-year cycles say what each one does to the partner's day pillar", () => {
    const cycle = (startAge: number, from: string, through: string, gzText: string): LifeCycle => ({
      startAge,
      endAge: startAge + 9,
      from,
      through,
      stem: gzText[0],
      branch: gzText[1],
      milestones: [],
    })
    const t = table(2028, 2036, {
      a: {
        cycles: [
          cycle(23, '2013-09-13', '2023-09-12', '戊寅'),
          cycle(33, '2023-09-13', '2033-09-12', '丁丑'),
          cycle(43, '2033-09-13', '2043-09-12', '丙子'),
        ],
      },
      b: { cycles: [cycle(31, '2020-05-16', '2030-05-16', '丙寅')] },
    })
    const lines = formatCoupleYears(t, 'en', LOVE).split('\n')
    const at = lines.findIndex((l) => l.startsWith('ten-year cycles'))
    // 표가 닿지 않는 옛 대운(戊寅)은 뺀다.
    expect(lines.slice(at + 1, at + 5)).toEqual([
      'A 33~42 2023-09-13~2033-09-12 丁丑 (Direct Officer/Direct Resource): Fire burdening/Earth helper · 丑午 harm,resentment year · 丑辰 break day · 丁癸 clash hour · 丑未 clash hour · home: lightly opposed, close ties: lightly opposed, plans: opposed x2 · partner star · to B 丑酉 half-trine day',
      'A 43~52 2033-09-13~2043-09-12 丙子 (Seven Killings/Hurting Officer): Fire burdening/Water balancing · 子午 clash year · 丙辛 combine month · 子辰 half-trine day · 子未 harm,resentment hour · home: opposed, work: joined, close ties: lightly joined, plans: lightly opposed · partner star · to B 丙辛 combine day, 子酉 break day',
      'B 31~40 2020-05-16~2030-05-16 丙寅 (Direct Officer/Direct Wealth): Fire neither/Wood balancing · 丙壬 clash month,hour · 丙辛 combine day · 寅酉 resentment day · work: opposed, close ties: lightly opposed, self: joined, plans: opposed · partner star',
      'years:',
    ])
    const ko = formatCoupleYears(t, 'ko', LOVE)
    expect(ko).toContain('· B에게 丙辛 합 일, 子酉 파 일\n')
  })

  it("a cycle that completes a trine through the partner's day branch says so, with every pillar in it", () => {
    // 상대가 丑·酉 를 함께 가지면 巳 대운은 반합이 아니라 삼합이다 — 예전엔 칸이 비었다.
    const withOx: PeriodNatal = {
      ...BEN,
      pillars: { ...BEN.pillars, year: { stem: '己', branch: '丑' } },
    }
    const cycle: LifeCycle = {
      startAge: 33,
      endAge: 42,
      stem: '丁',
      branch: '巳',
      from: '2023-09-13',
      through: '2033-09-12',
      milestones: [],
    }
    const of = (partner: PeriodNatal, lang: 'en' | 'ko') =>
      formatCoupleYears(
        table(2028, 2030, { a: { cycles: [cycle] }, b: { period: partner } }),
        lang,
        LOVE
      )
        .split('\n')
        .find((l) => l.startsWith('A 33~42'))
    expect(of(BEN, 'en')).toMatch(/ · to B 巳酉 half-trine day$/)
    expect(of(withOx, 'en')).toMatch(/ · to B 巳丑酉 trine year,day \(Metal\)$/)
    expect(of(withOx, 'ko')).toMatch(/ · B에게 巳丑酉 삼합 년,일 \(금\)$/)
  })

  it('friends and family: no love signs, no love-sign legend', () => {
    const en = formatCoupleYears(table(2028, 2030), 'en', { love: false })
    expect(en).not.toMatch(/partner star|seat union|seat clash|peach blossom|love signs/)
    expect(en).toContain('close ties: joined')
  })

  it('no rows, no block', () => {
    expect(formatCoupleYears({ ...table(2028, 2028), rows: [] }, 'en', LOVE)).toBe('')
  })

  it('astrology only: calendar years with houses and milestones, and not one saju word', () => {
    const t = table(2027, 2029, {
      saju: false,
      a: { houses: 'ok', sources: { saju: false, astro: true } },
      b: { houses: 'time-unknown', sources: { saju: false, astro: true } },
      edit: (y, who) => {
        if (who === 'A' && y.year !== 2028) Object.assign(y, { jupiter: [7], saturn: [1] })
      },
    })
    const en = formatCoupleYears(t, 'en', LOVE)
    // 아무 말도 없는 2028 은 줄이 없다.
    expect(en.split('\n').slice(2)).toEqual([
      'B (birth time unknown: no houses)',
      '2027 | A 37: J7 S1 | B 39',
      '2029 | A 39: J7 S1 | B 41',
    ])
    expect(en).not.toMatch(/[\u4e00-\u9fff]|ten god|pillar|Ipchun|partner star|at a glance/)
    expect(formatCoupleYears(t, 'ko', LOVE)).not.toMatch(/십성|간지|입춘|대운|사주|한눈에/)
  })

  it('marks a table built without its planets part, so the cache keeps it only briefly', () => {
    expect(coupleYearsDegraded(table(2028, 2030))).toBe(false)
    const astro = { sources: { saju: true, astro: true } }
    expect(coupleYearsDegraded(table(2028, 2030, { a: { ...astro, houses: 'unavailable' } }))).toBe(
      true
    )
    // 시각 미상은 고장이 아니다 — 마디가 있으면 온전하다.
    const milestones: LifeMilestone[] = [
      { kind: 'saturn_return_1', exact: '2019-01-01', lastExact: '2019-01-01', at: 0 },
    ]
    expect(
      coupleYearsDegraded(
        table(2028, 2030, { a: { ...astro, houses: 'time-unknown', milestones } })
      )
    ).toBe(false)
  })
})

describe('COUPLE LOVE YEARS — the year of a big step, picked by code on both charts', () => {
  const TODAY = '2026-12-23'
  const years = (r: ReturnType<typeof rankCoupleLoveYears>) =>
    r.ranks.map((g) => g.map((x) => x.row.year))

  it("adds up both people's signs over the next six years", () => {
    expect(COUPLE_LOVE_YEAR_SPAN).toBe(6)
    const r = rankCoupleLoveYears(table(2016, 2056), TODAY)
    // 2026년(2027-02-03 까지)은 42일 남아 다음 해부터.
    expect(r.window).toEqual({ from: 2027, to: 2032 })
    // A: 2027 丁(정관) 3, 2029 酉(일지 합+도화) 4. B: 없음 — 辛 남자의 재성은 목이라 이 창에 없다.
    expect(years(r)).toEqual([[2029], [2027]])
    expect(r.ranks[0][0]).toMatchObject({ a: ['tie', 'charm'], b: [], score: 4 })
  })

  it('a year that joins both seats in a trine counts once more, like a seat union', () => {
    const t = table(2027, 2032)
    t.a.period = { ...ANN, dayBranch: '寅' }
    t.b.period = { ...BEN, dayBranch: '午' }
    // 2030 戌 — 寅午戌.
    const hit = rankCoupleLoveYears(t, TODAY)
      .ranks.flat()
      .find((r) => r.row.year === 2030)
    expect(hit?.trine).toBe(true)
    expect(formatCoupleLoveYears(t, TODAY, 'en')).toContain('trine with both day branches)')
  })

  it('says who has the signs and who has none, never a score', () => {
    const en = formatCoupleLoveYears(table(2016, 2056), TODAY, 'en').split('\n')
    expect(en).toEqual([
      '== COUPLE LOVE YEARS ==',
      `(for when to marry or move in together: 2027~2032 ranked by code on both people's love signs added up, partner star and seat union, then peach blossom; a seat clash is shown, not counted; the number after a name = the age they turn that year; "none" = no love sign for that person that year; years on one line tie)`,
      'rank 1: 2029 己酉 (A 39 seat union, peach blossom; B 41 none)',
      'rank 2: 2027 丁未 (A 37 partner star; B 39 none)',
    ])
    const ko = formatCoupleLoveYears(table(2016, 2056), TODAY, 'ko').split('\n')
    expect(ko[0]).toBe('== 커플 연애의 해 ==')
    expect(ko.slice(2)).toEqual([
      '1위: 2029 己酉 (A 39세 일지 합, 도화; B 41세 없음)',
      '2위: 2027 丁未 (A 37세 배우자 십성; B 39세 없음)',
    ])
  })

  it('no ranked year, an underage partner, and no material each say so', () => {
    const t = table(2027, 2032)
    for (const r of t.rows) Object.assign(r, { a: { ...r.a, love: [] }, b: { ...r.b, love: [] } })
    expect(formatCoupleLoveYears(t, TODAY, 'en').split('\n').pop()).toBe(
      'no year in that span carries enough love signs to rank'
    )
    // 어린 쪽이 만 18세가 되는 해부터 — 닿는 해가 없으면 블록 자체가 없다.
    const young = table(2027, 2032)
    for (const r of young.rows) r.b.age = 12
    expect(formatCoupleLoveYears(young, TODAY, 'en')).toBe('')
    // 점성만 + 두 사람 다 시각 미상: 매길 재료가 없다.
    const astro = { houses: 'time-unknown', sources: { saju: false, astro: true } } as const
    expect(
      formatCoupleLoveYears(table(2027, 2032, { saju: false, a: astro, b: astro }), TODAY, 'en')
    ).toBe(
      '== COUPLE LOVE YEARS ==\nno year can be ranked: A (birth time unknown: no houses), B (birth time unknown: no houses)'
    )
  })

  it('astrology only with one birth time unknown: the other person is "not known", not "none"', () => {
    const t = table(2027, 2032, {
      saju: false,
      a: { houses: 'ok', sources: { saju: false, astro: true } },
      b: { houses: 'time-unknown', sources: { saju: false, astro: true } },
      edit: (y, who) => {
        if (who === 'A') Object.assign(y, { jupiter: [y.year === 2028 ? 7 : 2], saturn: [1] })
      },
    })
    expect(formatCoupleLoveYears(t, TODAY, 'en').split('\n').slice(2)).toEqual([
      'rank 1: 2028 (A 38 Jupiter in the 7th house; B 40 not known)',
    ])
    expect(formatCoupleLoveYears(t, TODAY, 'ko')).toContain('B 40세 알 수 없음')
  })
})

describe('COUPLE MONTHS / COUPLE YEAR DETAIL', () => {
  const month = (from: string, through: string, gzText: string): CoupleMonth => ({
    from,
    through,
    stem: gzText[0],
    branch: gzText[1],
  })
  const MONTHS = [
    month('2026-12-06', '2027-01-04', '庚子'),
    month('2027-01-05', '2027-02-03', '辛丑'),
    month('2027-02-04', '2027-03-05', '壬寅'),
    month('2027-03-06', '2027-04-04', '癸卯'),
  ]
  const hit = (over: Partial<ExactHit>): ExactHit =>
    ({
      body: 'Saturn',
      aspect: 'conjunction',
      target: 'Venus',
      ymd: '2027-03-01',
      instantMs: Date.UTC(2027, 2, 1),
      retro: false,
      varies: false,
      ...over,
    }) as ExactHit

  it('marks the running month, puts the slow planets in the right part, regroups by date span', () => {
    const lines = formatCoupleMonths(
      { rows: MONTHS, a: ANN, b: BEN, skyA: [hit({})], skyB: [hit({ retro: true })] },
      'en',
      { love: true, today: '2026-12-23' }
    ).split('\n')
    expect(lines[0]).toBe('== COUPLE MONTHS ==')
    expect(lines[1]).toContain(
      "parts as in COUPLE YEARS. planets = slow planets exact that month to that person's Sun"
    )
    expect(lines[2]).toBe(
      '2026-12-06~2027-01-04 庚子 (now) | A (Companion/Hurting Officer): Metal neither/Water balancing · 子午 clash year · 子辰 half-trine day · 子未 harm,resentment hour · home: opposed, close ties: lightly joined, plans: lightly opposed | B (Rob Wealth/Eating God): Metal rival/Water helper · 子辰 half-trine year,hour · 子酉 break day · void 子 · home: lightly joined, close ties: lightly opposed, plans: lightly joined'
    )
    expect(lines[4]).toMatch(
      /^2027-02-04~2027-03-05 壬寅 \| A .+ · planets Saturn \[conjunction\] Venus 2027-03-01 \| B .+ · partner star · planets Saturn \[conjunction\] Venus 2027-03-01 R$/
    )
    expect(lines[5]).toMatch(/ \| pair: 卯酉 clash on the 辰酉 union$/)
    expect(lines).toContain(
      'at a glance · with the balancing element (anything opposed in that stretch is in its row): A 2026-12-06~2027-01-04, 2027-02-04~2027-04-04 · B 2027-02-04~2027-04-04 · both 2027-02-04~2027-04-04'
    )
    expect(lines).toContain('at a glance · day branch clashed: A none · B 2027-03-06~2027-04-04')
    expect(lines.join('\n')).not.toMatch(JUDGED)
  })

  it('skyText: dates inside the month only, in order, KO with the Korean names', () => {
    const m = { from: '2027-02-04', through: '2027-03-05' }
    const hits = [
      hit({ body: 'Jupiter', aspect: 'trine', target: 'Sun', ymd: '2027-03-04', instantMs: 3 }),
      hit({ instantMs: 1 }),
      hit({ ymd: '2027-04-10', instantMs: 9 }),
    ]
    expect(skyText(hits, m, 'en')).toBe(
      'planets Saturn [conjunction] Venus 2027-03-01, Jupiter [trine] Sun 2027-03-04'
    )
    expect(skyText(hits, m, 'ko')).toMatch(/^행성 토성 .*금성 2027-03-01, 목성 .*태양 2027-03-04$/)
    expect(skyText(undefined, m, 'en')).toBe('')
  })

  it('year detail: the saju year first, then its months, EN and KO', () => {
    const opts = { love: true, timeZone: 'America/New_York' }
    const en = formatCoupleYearDetail(2027, { rows: MONTHS, a: ANN, b: BEN }, 'en', opts)
    const lines = en.split('\n')
    expect(lines[0]).toBe('## COUPLE YEAR DETAIL 2027')
    expect(lines[1]).toBe('(the months that start in 2027; parts as in COUPLE MONTHS)')
    expect(lines[2]).toMatch(
      /^annual 丁未 from 2027-02-0\d \| A \(Direct Officer\/Direct Resource\): Fire burdening\/Earth helper · /
    )
    expect(lines[3]).toMatch(/^2026-12-06~2027-01-04 庚子 \| A /)
    expect(en).not.toMatch(JUDGED)
    const ko = formatCoupleYearDetail(2027, { rows: MONTHS, a: ANN, b: BEN }, 'ko', opts)
    expect(ko.split('\n')[0]).toBe('## 커플 그해 달마다 2027')
    expect(ko.split('\n')[2]).toMatch(/^세운 丁未 2027-02-0\d부터 \| A /)
    expect(ko).not.toMatch(JUDGED)
    expect(formatCoupleYearDetail(2027, { rows: [], a: ANN, b: BEN }, 'en', opts)).toBe('')
  })

  it('astrology only: calendar months that carry an exact date, no pillars', () => {
    expect(calendarMonthsOf(2028)[1]).toEqual({ from: '2028-02-01', through: '2028-02-29' })
    const en = formatCoupleYearDetail(
      2027,
      { rows: calendarMonthsOf(2027), skyA: [hit({})], skyB: [] },
      'en',
      { love: true, timeZone: 'America/New_York' }
    )
    expect(en.split('\n').slice(2)).toEqual([
      '2027-03 | A: planets Saturn [conjunction] Venus 2027-03-01 | B',
    ])
    expect(en).not.toMatch(/[\u4e00-\u9fff]/)
  })

  it('a year already whole inside COUPLE MONTHS needs no detail', () => {
    expect(coupleMonthsCover(2027, '2026-12-23', 'America/New_York')).toBe(true)
    expect(coupleMonthsCover(2026, '2026-12-23', 'America/New_York')).toBe(false)
    expect(coupleMonthsCover(2028, '2026-12-23', 'America/New_York')).toBe(false)
  })
})
