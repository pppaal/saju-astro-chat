/**
 * '계산이 고른 때'(couplePickedTimes) — 순수 부분: 손으로 만든 두 사람(두 일지 辰·酉)과 손으로 얹은 신호로
 * 고르는 규칙과 말을 하나씩 본다. 200쌍을 다시 세는 일은 couplePickedTimes.real.node.test.ts.
 */
import { describe, expect, it } from 'vitest'
import type { CoupleMonth, CoupleYear, CoupleYears } from '@/lib/compatibility/coupleTimeline'
import {
  bestMonths,
  formatCouplePickedTimes,
  hardMonths,
  pickCoupleTimes,
  saturdaysText,
  scoreCoupleMonths,
  withCoupleNames,
} from '@/lib/compatibility/couplePickedTimes'
import type { LifeMap, LifeYear } from '@/lib/destiny/lifeMap'
import type { LoveSign, PeriodNatal } from '@/lib/destiny/periodFacts'
import { BRANCHES, STEMS } from '@/lib/saju/constants'

// 庚午 辛巳 庚辰 癸未, 여자 — 용신 수 · 희신 토 · 기신 화 · 구신 목. 공망 申酉.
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
// 戊辰 壬戌 辛酉 壬辰, 남자 — 용신 목 · 희신 수 · 기신 토 · 구신 금. 공망 子丑.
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
const TODAY = '2026-12-24'
const TZ = 'America/New_York'

/** 두 사람의 해 — signs 로 그해의 신호를 정한다(없으면 신호 없음). */
function table(
  signs: Record<number, { a?: LoveSign[]; b?: LoveSign[] }>,
  o: { a?: PeriodNatal; b?: PeriodNatal } = {}
): CoupleYears {
  const natal = { a: o.a ?? ANN, b: o.b ?? BEN }
  const years = Array.from({ length: 8 }, (_, i) => 2026 + i)
  const rowOf = (who: 'a' | 'b', born: number) =>
    years.map(
      (y): LifeYear => ({
        year: y,
        age: y - born,
        from: `${y}-02-04`,
        through: `${y + 1}-02-03`,
        stem: STEMS[(y - 4) % 10].name,
        branch: BRANCHES[(y - 4) % 12].name,
        love: signs[y]?.[who] ?? [],
      })
    )
  const a = rowOf('a', 1990)
  const b = rowOf('b', 1988)
  const map = (period: PeriodNatal, rows: LifeYear[]): LifeMap => ({
    sources: { saju: true, astro: false },
    period,
    cycles: [],
    milestones: [],
    years: rows,
    houses: 'off',
  })
  return {
    a: map(natal.a, a),
    b: map(natal.b, b),
    rows: years.map(
      (year, i): CoupleYear => ({ year, stem: a[i].stem, branch: a[i].branch, a: a[i], b: b[i] })
    ),
  }
}
const lines = (t: CoupleYears, lang: 'en' | 'ko' = 'en') =>
  formatCouplePickedTimes(t, TODAY, TZ, lang).split('\n')
const row = (t: CoupleYears, start: string, lang: 'en' | 'ko' = 'en') =>
  lines(t, lang).find((l) => l.startsWith(start)) ?? ''
const month = (from: string, stem: string, branch: string): CoupleMonth => ({
  from,
  through: from,
  stem,
  branch,
})

describe('counting a month for two', () => {
  const one = (stem: string, branch: string) =>
    scoreCoupleMonths([month('2027-01-01', stem, branch)], ANN, BEN)[0]

  it('adds love signs and helping elements, takes off clashes on seats and day stems', () => {
    // 癸卯: Ann 약한 부딪힘(卯辰 해) −0.5, 수 용신 +0.5, 목 구신 −0.5 / Ben 배우자 십성 +3, 일지 충 −3,
    // 수 희신 +0.5, 목 용신 +0.5.
    const m = one('癸', '卯')
    expect(m.a).toMatchObject({ love: [], seat: 'light', self: false, score: -0.5 })
    expect(m.b).toMatchObject({ love: ['partner', 'shake'], seat: 'clash', self: false, score: 1 })
    expect(m.score).toBe(0.5)
    // 甲辰: 甲庚 충은 Ann 의 일간을 친다(−1), 辰辰 형은 약한 부딪힘(−0.5), 목 −0.5 토 +0.5.
    expect(one('甲', '辰').a).toMatchObject({ seat: 'light', self: true, score: -1.5 })
  })

  it('a branch that makes a trine with both seats counts three more', () => {
    // 子는 辰·申과 한 삼합 — 일지가 辰과 申인 두 사람.
    const cy = {
      ...BEN,
      dayBranch: '申',
      pillars: { ...BEN.pillars, day: { stem: '辛', branch: '申' } },
    }
    const [m] = scoreCoupleMonths([month('2027-01-01', '戊', '子')], ANN, cy)
    expect(m.trine).toBe(true)
    expect(m.score).toBe(m.a.score + m.b.score + 3)
  })

  it('a hard month looks at both seats: light friction on both beats nobody being named', () => {
    const half = (seat: 'clash' | 'light' | null, score: number) => ({
      love: [],
      seat,
      self: false,
      isVoid: false,
      score,
    })
    const m = (from: string, a: ReturnType<typeof half>, b: ReturnType<typeof half>) => ({
      ...month(from, '辛', '丑'),
      a,
      b,
      trine: false,
      score: a.score + b.score,
    })
    const both = m('2027-01-05', half('light', -1.5), half('light', -1))
    const oneClash = m('2027-04-05', half('clash', -3), half(null, 1.5))
    const mild = m('2027-10-08', half('clash', -3), half(null, 3))
    const oneLight = m('2027-03-06', half('light', -4), half(null, 0))
    expect(hardMonths([mild, oneClash, both, oneLight]).map((x) => x.from)).toEqual([
      '2027-01-05',
      '2027-04-05',
    ])
    // 두 번째와 점수가 같은 달은 자르지 않는다. 같은 점수면 가까운 달부터.
    const tied = m('2027-02-04', half('clash', -3), half(null, 1.5))
    expect(hardMonths([oneClash, both, tied]).map((x) => x.from)).toEqual([
      '2027-01-05',
      '2027-02-04',
      '2027-04-05',
    ])
    // 배우자 자리가 충인 달은 점수가 높아도 가장 좋은 달이 아니다.
    expect(bestMonths([m('2027-05-06', half('clash', 4), half(null, 2))])).toEqual([])
  })
})

describe('marriage years', () => {
  it('the strongest year, the nearer year in which both have a sign, and the rest in short', () => {
    const t = table({
      2027: { a: ['partner'] },
      2028: { a: ['charm'], b: ['charm'] },
      2030: { a: ['partner', 'charm'], b: ['tie'] },
    })
    const p = pickCoupleTimes(t, TODAY, TZ)
    expect(p.years.map((y) => y.row.year)).toEqual([2027, 2028, 2029, 2030, 2031, 2032])
    expect(p.strongest.map((y) => y.row.year)).toEqual([2030])
    expect(p.sooner?.row.year).toBe(2028)
    const heads = lines(t).map((l) => l.split(':')[0])
    // 가까운 때부터: 열두 달, 기다리지 않을 때의 해와 그 결혼식, 가장 좋은 해와 그 결혼식, 나머지.
    expect(heads.filter((h) => /^(next|marriage|\d{4},)/.test(h))).toEqual([
      'next 12 months, best weeks for the two of them',
      'next 12 months, hard weeks for the two of them',
      'marriage, the year if they do not want to wait',
      '2028, best weeks for a wedding',
      '2028, hard weeks for a wedding',
      'marriage, the strongest year',
      '2030, best weeks for a wedding',
      '2030, hard weeks for a wedding',
      'marriage, the other years',
    ])
    expect(row(t, 'marriage, the strongest year')).toMatch(
      /^marriage, the strongest year: 2030 \(2030-02-0\d~2031-02-0\d\) · \{A\} turns 40, \{B\} turns 42 · \{A\}: among the strongest \(good for talking about becoming a family, dates and flirting\) · \{B\}: among the strongest \(good for spending whole days together\) \[庚戌: \{A\} partner star, peach blossom; \{B\} seat union\] · why: the only year looked at that is among the strongest for both$/
    )
    expect(row(t, 'marriage, the year if')).toMatch(
      /a year not listed here is not forbidden, the choice is theirs$/
    )
    expect(row(t, 'marriage, the other years')).toBe(
      'marriage, the other years: 2027 ({A}: among the strongest; {B}: no sign for marriage) / 2029 (both: no sign for marriage; {A}: for preparing and finishing, not for starting) / 2031 (both: no sign for marriage) / 2032 (both: no sign for marriage; {B}: for preparing and finishing, not for starting)'
    )
    expect(row(t, '결혼, 가장 좋은 해', 'ko')).toMatch(
      /그해 생일에 \{A\} 만 40세, \{B\} 만 42세가 됨 .* · 이유: 살펴본 해 가운데 두 사람 모두에게 가장 좋은 쪽인 해는 이 해뿐$/
    )
  })

  it('the heading says how the best and the hard times were chosen, and only what was used', () => {
    const t = table({ 2028: { a: ['charm'], b: ['charm'] }, 2030: { a: ['partner'], b: ['tie'] } })
    const [en, ko] = (['en', 'ko'] as const).map(
      (l) => formatCouplePickedTimes(t, TODAY, TZ, l).split('\n')[1]
    )
    expect(en).toContain(
      'best = no clash on either partner seat, months with a sign for both first; hard = a clash on one seat or a light one on both'
    )
    expect(en).toContain('never one that is void for both')
    expect(ko).toContain('두 사람 모두에게 신호가 있는 달이 먼저')
    expect(ko).toContain('둘 다 공망인 해는 넘김')
    // 먼저 오는 해가 없으면 그 해를 고르는 법도 적지 않는다.
    const alone = table({ 2027: { a: ['partner'], b: ['tie'] } })
    expect(formatCouplePickedTimes(alone, TODAY, TZ, 'en').split('\n')[1]).not.toMatch(
      /do not want/
    )
  })

  it('ties are named, the nearer first; from the third on only in short', () => {
    const both = { a: ['tie'] as LoveSign[], b: ['tie'] as LoveSign[] }
    const two = row(table({ 2029: both, 2031: both }), 'marriage, the strongest year')
    expect(two).toMatch(/: 2029 \(.* \/ tied: 2031 \(/)
    expect(two.match(/turns \d+, \{B\}/g)).toHaveLength(2)
    const three = row(table({ 2028: both, 2029: both, 2031: both }), 'marriage, the strongest year')
    expect(three).toContain(' / tied: 2031 (both: among the strongest)')
    expect(three.match(/turns \d+, \{B\}/g)).toHaveLength(2)
    expect(row(table({ 2029: both, 2031: both }), '결혼, 가장 좋은 해', 'ko')).toContain(
      ' / 동점: 2031년 ('
    )
  })

  it('void for one of them: still offered, and it says so for that person only', () => {
    // 2029 己酉 — 酉는 Ann 의 공망.
    const t = table({
      2029: { a: ['charm'], b: ['charm'] },
      2031: { a: ['partner'], b: ['partner'] },
    })
    const line = row(t, 'marriage, the year if they do not want to wait')
    expect(line).toMatch(/: 2029 \(/)
    expect(line).toContain('{A}: for preparing and finishing, not for starting')
    expect(line).not.toContain('{B}: for preparing')
    expect(line).toMatch(/\[己酉: \{A\} peach blossom, void; \{B\} peach blossom\]/)
  })

  it('void for both: not the year if they do not want to wait — the next one is', () => {
    const sameVoid = { b: { ...BEN, voidBranches: ['申', '酉'] } }
    const signs = {
      2029: { a: ['charm', 'tie'], b: ['charm'] },
      2030: { a: ['charm'], b: ['charm'] },
      2031: { a: ['partner', 'tie'], b: ['partner'] },
    } satisfies Record<number, { a: LoveSign[]; b: LoveSign[] }>
    expect(pickCoupleTimes(table(signs), TODAY, TZ).sooner?.row.year).toBe(2029)
    const t = table(signs, sameVoid)
    expect(pickCoupleTimes(t, TODAY, TZ).sooner?.row.year).toBe(2030)
    // 세지 않은 것이 아니다 — 나머지 해에 그 말과 함께 남는다.
    expect(row(t, 'marriage, the other years')).toMatch(
      /2029 \(.*both: for preparing and finishing, not for starting\)/
    )
  })

  it('the strongest year itself void for both and nothing before it: the next best year for a start', () => {
    const t = table(
      {
        2028: { a: ['partner', 'tie'], b: ['partner'] },
        2030: { a: ['partner'], b: ['charm'] },
        2031: { a: ['charm'], b: ['charm'] },
      },
      { b: { ...BEN, voidBranches: ['申', '酉'] } }
    )
    const p = pickCoupleTimes(t, TODAY, TZ)
    expect(p.strongest.map((y) => y.row.year)).toEqual([2028])
    expect([p.sooner, p.instead?.row.year]).toEqual([null, 2030])
    expect(p.weddings.map((w) => w.year)).toEqual([2028, 2030])
    expect(row(t, 'marriage, the strongest year')).toContain(
      'both: for preparing and finishing, not for starting'
    )
    expect(row(t, 'marriage, the better year for a new start')).toMatch(/: 2030 \(/)
  })

  it('a wedding month that is void for both is passed over for the next best', () => {
    const both: LoveSign[] = ['tie']
    const signs = { 2028: { a: both, b: both } }
    const free = pickCoupleTimes(table(signs), TODAY, TZ).weddings[0]
    const branch = free.best[0].branch!
    const shut = { voidBranches: [branch] }
    const t = table(signs, { a: { ...ANN, ...shut }, b: { ...BEN, ...shut } })
    const [w] = pickCoupleTimes(t, TODAY, TZ).weddings
    expect(w.best.length).toBeGreaterThan(0)
    expect(w.best.map((m) => m.branch)).not.toContain(branch)
  })

  it('no year with enough signs: no marriage rows, the months stay', () => {
    const t = table({ 2029: { a: ['charm'] } })
    expect(lines(t).join('\n')).not.toMatch(/^marriage|wedding/m)
    expect(lines(t).filter((l) => l.startsWith('next 12 months')).length).toBeGreaterThan(0)
  })

  it('a sex that was not given: no partner star for that person, and the heading says why', () => {
    const t = table({ 2030: { a: ['tie'], b: ['partner'] }, 2031: { b: ['partner', 'charm'] } })
    const text = formatCouplePickedTimes(t, TODAY, TZ, 'en', { sexUnknown: { B: true } })
    expect(text).toContain('{B}: sex not given, so the partner star is not counted')
    expect(text).not.toMatch(/\{B\} [^;\]]*partner star/)
    expect(pickCoupleTimes(t, TODAY, TZ).strongest.map((y) => y.row.year)).toEqual([2030])
    expect(text).toMatch(/2030 \(\{A\}: |strongest year: 2030 /)
    // 표 자체는 건드리지 않는다.
    expect(t.rows.find((r) => r.year === 2030)!.b.love).toEqual(['partner'])
  })
})

describe('words', () => {
  it('Saturdays inside a span, first and last day included', () => {
    expect(saturdaysText('2032-03-05', '2032-04-03', 'en')).toBe(
      'Saturdays March 6, 13, 20, 27, April 3'
    )
    expect(saturdaysText('2032-03-05', '2032-04-03', 'ko')).toBe('토요일 3월 6·13·20·27일, 4월 3일')
    expect(saturdaysText('2032-03-07', '2032-03-12', 'en')).toBe('')
  })

  it('names: 님 in Korean, bare in English, A and B when a name cannot stand', () => {
    const t = '{A}: x · {B}: y'
    expect(withCoupleNames(t, ['하은', '준호'], 'ko')).toBe('하은님: x · 준호님: y')
    expect(withCoupleNames(t, ['하은님', '준호'], 'ko')).toBe('하은님: x · 준호님: y')
    expect(withCoupleNames(t, ['Nora', 'Sam'], 'en')).toBe('Nora: x · Sam: y')
    expect(withCoupleNames(t, ['', 'Sam'], 'en')).toBe('A: x · Sam: y')
    expect(withCoupleNames(t, ['Sam', 'Sam'], 'en')).toBe('A: x · B: y')
    expect(withCoupleNames(t, ['x'.repeat(41), 'Sam'], 'en')).toBe('A: x · Sam: y')
    // 이름이 치환 기호나 자리표처럼 생겨도, 줄바꿈을 품어도 한 줄로 그대로.
    expect(withCoupleNames(t, ['$&', '{A}\n== X =='], 'en')).toBe('$&: x · {A} == X ==: y')
  })

  it('nothing is promised: no "will", no wealth, no wedding that happens', () => {
    const t = table({
      2028: { a: ['charm'], b: ['charm'] },
      2030: { a: ['partner', 'charm'], b: ['tie'] },
    })
    expect(lines(t).join('\n')).not.toMatch(/\bwill\b|\bmust\b|\balways\b|money|rich|guarantee/i)
    expect(lines(t, 'ko').join('\n')).not.toMatch(/반드시|틀림없|확실|결혼하게|결혼함|돈/)
  })
})
