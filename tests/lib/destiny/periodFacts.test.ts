/**
 * 시기 한 칸의 계산된 사실 — 그 시기의 오행과 역할, 연애 신호, 줄, 영역별 색인(순수 단위).
 * 관계 토큰 자체의 문법은 relationTokens(leanPlus.helpers.test.ts)가 잠근다.
 */
import { describe, expect, it } from 'vitest'
import {
  elementRolesOf,
  formatAreaIndex,
  formatElements,
  formatPeriodFacts,
  isPartnerSign,
  lifeAreaWords,
  loveSignsOf,
  natalPillarsLabel,
  periodRelations,
  type AreaIndexRow,
  type PeriodNatal,
} from '@/lib/destiny/periodFacts'

type Yongsin = Parameters<typeof elementRolesOf>[0]
const yongsin = (y: Partial<NonNullable<Yongsin>>): Yongsin => y as Yongsin

// 庚午 辛巳 庚辰 癸未, 여자 — 용신 수 · 희신 토 · 기신 화 · 구신 목(금은 어느 쪽도 아님). 일주 공망 申酉.
const NATAL: PeriodNatal = {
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
const NO_HOUR: PeriodNatal = {
  ...NATAL,
  pillars: { ...NATAL.pillars, time: null },
  includeHour: false,
}

describe('elementRolesOf — one role per element, from the balancing-element line', () => {
  it('primary is balancing, secondary helper; rival only with a burdening one', () => {
    expect(
      elementRolesOf(
        yongsin({ primaryYongsin: '수', secondaryYongsin: '토', kibsin: '화', gusin: '목' })
      )
    ).toEqual({ 수: 'balancing', 토: 'helper', 화: 'burdening', 목: 'rival' })
    expect(elementRolesOf(yongsin({ primaryYongsin: '금', gusin: '목' }))).toEqual({
      금: 'balancing',
    })
    // 한 오행이 두 자리에 있으면 먼저 온 역할 — 용신이 희신으로 덮이지 않는다.
    expect(
      elementRolesOf(yongsin({ primaryYongsin: '금', secondaryYongsin: '금', kibsin: '화' }))
    ).toEqual({ 금: 'balancing', 화: 'burdening' })
    expect(elementRolesOf(null)).toBeNull()
  })
})

describe('formatElements — stem element / branch element, each with its role', () => {
  it('names both, and says it once when they are the same', () => {
    expect(formatElements('庚', '子', NATAL.roles, 'en')).toBe('Metal neither/Water balancing')
    expect(formatElements('庚', '子', NATAL.roles, 'ko')).toBe('금(한신)/수(용신)')
    expect(formatElements('丙', '午', NATAL.roles, 'en')).toBe('Fire burdening x2')
    expect(formatElements('戊', '戌', NATAL.roles, 'ko')).toBe('토(희신) x2')
    expect(formatElements('甲', '辰', NATAL.roles, 'en')).toBe('Wood rival/Earth helper')
  })
  it('no balancing element in the data: elements without a role; unknown letters: nothing', () => {
    expect(formatElements('庚', '子', null, 'en')).toBe('Metal/Water')
    expect(formatElements('庚', '子', null, 'ko')).toBe('금/수')
    expect(formatElements('X', '子', NATAL.roles, 'en')).toBe('')
  })
})

describe('isPartnerSign — officer stars for a woman, wealth stars for a man (stem or branch main qi)', () => {
  it('reads the stem and the branch main qi; no gender, no sign', () => {
    expect(isPartnerSign('庚', '丁', '未', 'female')).toBe(true) // 丁 = Direct Officer
    expect(isPartnerSign('庚', '甲', '巳', 'female')).toBe(true) // 巳 main qi 丙 = Seven Killings
    expect(isPartnerSign('庚', '甲', '寅', 'female')).toBe(false)
    expect(isPartnerSign('癸', '甲', '巳', 'male')).toBe(true) // 巳 main qi 丙 = Direct Wealth
    expect(isPartnerSign('癸', '戊', '申', 'male')).toBe(false) // 戊癸 combine is not a partner star
    expect(isPartnerSign('庚', '丁', '未', null)).toBe(false)
  })
})

describe('loveSignsOf — partner star, seat union, seat clash, peach blossom', () => {
  const signs = (stem: string, branch: string, n: PeriodNatal = NATAL) =>
    loveSignsOf(n, stem, branch, periodRelations(n, stem, branch))
  it('reads the four signs, and none where there is none', () => {
    expect(signs('丁', '未')).toEqual(['partner']) // 丁 = 정관
    expect(signs('己', '酉')).toEqual(['tie', 'charm']) // 酉辰 육합 · 辰 일지의 도화 酉
    expect(signs('庚', '戌')).toEqual(['shake']) // 戌辰 충
    expect(signs('丁', '酉')).toEqual(['partner', 'tie', 'charm'])
    expect(signs('己', '亥')).toEqual([])
  })
  it('a half-trine on the seat is not a seat union; a full trine is', () => {
    expect(signs('壬', '子')).toEqual([]) // 子辰 반합(申 없음)
    const withMonkey: PeriodNatal = {
      ...NATAL,
      pillars: { ...NATAL.pillars, month: { stem: '甲', branch: '申' } },
    }
    expect(signs('壬', '子', withMonkey)).toEqual(['tie'])
  })
  it('the partner star follows the gender: wealth for a man', () => {
    const man = { ...NATAL, gender: 'male' }
    expect(signs('丁', '未', man)).toEqual([])
    expect(signs('甲', '寅', man)).toEqual(['partner'])
  })
})

describe('formatPeriodFacts — one row: elements · relations · love signs', () => {
  it('EN and KO', () => {
    expect(formatPeriodFacts(NATAL, '己', '酉', 'en')).toBe(
      'Earth helper/Metal neither · 酉巳 half-trine month (丑 absent) · 酉辰 union day · void 酉 · work: lightly joined, close ties: joined · seat union, peach blossom'
    )
    expect(formatPeriodFacts(NATAL, '己', '酉', 'ko')).toBe(
      '토(희신)/금(한신) · 酉巳 반합 월 (丑 없음) · 酉辰 육합 일 · 공망 酉 · 하는 일: 가볍게 이어짐, 가까운 사이: 이어짐 · 일지 합, 도화'
    )
    expect(formatPeriodFacts(NATAL, '己', '巳', 'en', { love: false })).toBe(
      'Earth helper/Fire burdening · no natal relation'
    )
  })
  it('options: brief drops the absent tail, love off drops the signs, relations are replaced', () => {
    expect(formatPeriodFacts(NATAL, '己', '酉', 'en', { brief: true, love: false })).toBe(
      'Earth helper/Metal neither · 酉巳 half-trine month · 酉辰 union day · void 酉 · work: lightly joined, close ties: joined'
    )
    expect(formatPeriodFacts(NATAL, '丁', '未', 'en', { relations: 'same as above' })).toBe(
      'Fire burdening/Earth helper · same as above · home: joined, plans: opposed · partner star'
    )
  })
  it('birth time unknown: no hour relation, and the absent branch is not claimed', () => {
    expect(formatPeriodFacts(NATAL, '癸', '卯', 'en')).toContain('卯未 half-trine hour')
    const row = formatPeriodFacts(NO_HOUR, '癸', '卯', 'en')
    expect(row).not.toMatch(/hour|未/)
    expect(formatPeriodFacts(NO_HOUR, '壬', '子', 'en')).toContain(
      '子辰 half-trine day (申 not in year/month/day)'
    )
    expect(natalPillarsLabel(false, 'en')).toBe('year/month/day')
    expect(natalPillarsLabel(true, 'ko')).toBe('년/월/일/시')
  })
})

describe('lifeAreaWords — what a row does to each part of life, so nobody has to work it out from the letters', () => {
  const words = (n: PeriodNatal, stem: string, branch: string, l: 'en' | 'ko' = 'en') =>
    lifeAreaWords(periodRelations(n, stem, branch), l)
  const natal = (year: string, month: string, day: string): PeriodNatal => {
    const p = (x: string) => ({ stem: x[0], branch: x[1] })
    return {
      ...NO_HOUR,
      dayStem: day[0],
      dayBranch: day[1],
      pillars: { year: p(year), month: p(month), day: p(day), time: null },
      voidBranches: [],
    }
  }

  it('a work pillar joined twice is never called hit; opposed twice says so', () => {
    // 답이 '직장에서 부딪힌다'고 잘못 읽었던 두 줄 — 월주에는 합만 있다.
    const a = natal('甲戌', '庚午', '乙丑')
    expect(words(a, '乙', '未')).toBe('home: lightly opposed, work: joined x2, close ties: opposed')
    const b = natal('丙寅', '己亥', '癸未')
    expect(words(b, '甲', '寅')).toBe('work: joined x2 + lightly opposed')
    expect(words(b, '甲', '寅', 'ko')).toBe('하는 일: 이어짐 x2 + 약한 부딪힘')
    // 월주의 두 글자가 다 충 — 답이 빠뜨렸던 가장 힘든 달.
    const c = natal('壬申', '庚戌', '丙子')
    expect(words(c, '甲', '辰')).toContain('work: opposed x2')
    expect(words(c, '甲', '辰', 'ko')).toContain('하는 일: 맞부딪침 x2')
  })

  it('the day stem is the person, the day branch the people close to them; nothing touched, nothing said', () => {
    expect(words(NATAL, '甲', '戌')).toBe(
      'home: lightly joined + opposed, work: lightly opposed, close ties: opposed, self: opposed, plans: lightly opposed'
    )
    expect(words(NATAL, '己', '巳')).toBe('')
    expect(formatPeriodFacts(NATAL, '己', '巳', 'en')).not.toMatch(/: /)
  })
})

describe('formatAreaIndex — the year and month rows again, by part of life', () => {
  const row = (r: Partial<AreaIndexRow> & Pick<AreaIndexRow, 'stem' | 'branch'>): AreaIndexRow => ({
    start: '2027-01-05',
    end: '2027-02-03',
    current: false,
    ...r,
  })
  const rows: AreaIndexRow[] = [
    row({ year: 2027, start: '2027-02-04', end: '2028-02-03', stem: '丁', branch: '未' }),
    row({ start: '2026-12-07', end: '2027-01-04', current: true, stem: '庚', branch: '子' }),
    row({ start: '2027-04-05', end: '2027-05-05', stem: '甲', branch: '辰' }),
    row({ start: '2027-06-06', end: '2027-07-06', stem: '丙', branch: '午' }),
    row({ start: '2027-07-07', end: '2027-08-07', stem: '己', branch: '亥' }),
  ]

  it('EN: every row that touches the part of life, dates A~B, the current one marked', () => {
    expect(formatAreaIndex(rows, NATAL, 'en')).toEqual([
      'love and people (day branch): year 2027 partner star · 2026-12-07~2027-01-04 (now) 子辰 half-trine · 2027-04-05~2027-05-05 辰辰 punishment · 2027-06-06~2027-07-06 partner star · 2027-07-07~2027-08-07 亥辰 resentment',
      'work (month pillar): 2027-06-06~2027-07-06 丙辛 combine · 2027-07-07~2027-08-07 亥巳 clash',
      'home and family (year pillar): year 2027 未午 union · 2026-12-07~2027-01-04 (now) 子午 clash · 2027-04-05~2027-05-05 甲庚 clash · 2027-06-06~2027-07-06 午午 punishment',
    ])
  })

  it('KO: the same rows, Korean words', () => {
    expect(formatAreaIndex(rows, NATAL, 'ko')[0]).toBe(
      '연애와 인간관계(일지): 2027년 전체 배우자 십성 · 2026-12-07~2027-01-04 (지금) 子辰 반합 · 2027-04-05~2027-05-05 辰辰 형 · 2027-06-06~2027-07-06 배우자 십성 · 2027-07-07~2027-08-07 亥辰 원진'
    )
  })

  it('a day-stem relation is their own pace, not love: it stays out of the love line', () => {
    // 甲庚 충은 연간과 일간에 닿는다 — 집 줄에만 오른다.
    const [people, , home] = formatAreaIndex([rows[2], rows[3], rows[1]], NATAL, 'en')
    expect(people).not.toContain('甲庚')
    expect(home).toContain('甲庚 clash')
  })

  it('a full trine keeps its other pillars and element; slow planets close the line', () => {
    const n: PeriodNatal = {
      ...NATAL,
      pillars: { ...NATAL.pillars, month: { stem: '甲', branch: '申' } },
    }
    const out = formatAreaIndex([rows[1]], n, 'en', {
      work: ['Saturn now~2027-04-05 ([square] MC 2027-02-24)'],
    })
    expect(out[0]).toBe(
      'love and people (day branch): 2026-12-07~2027-01-04 (now) 子申辰 trine month,day (Water)'
    )
    expect(out[1]).toBe(
      'work (month pillar): 2026-12-07~2027-01-04 (now) 庚甲 clash, 子申辰 trine month,day (Water) · planets Saturn now~2027-04-05 ([square] MC 2027-02-24)'
    )
  })

  it('a part of life nothing touches has no line; no verdict words anywhere', () => {
    expect(formatAreaIndex([rows[4]], NATAL, 'en').map((l) => l.split(':')[0])).toEqual([
      'love and people (day branch)',
      'work (month pillar)',
    ])
    expect(formatAreaIndex([], NATAL, 'en')).toEqual([])
    for (const l of ['en', 'ko'] as const)
      expect(formatAreaIndex(rows, NATAL, l).join('\n')).not.toMatch(
        /supportive|pressing|mixed|steady|warmth|friction|help|순함|버거움|섞임|잔잔|온기|마찰|도움/
      )
  })
})
