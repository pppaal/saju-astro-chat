/**
 * '계산이 고른 때'(couplePickedTimes) — 순수 부분: 손으로 만든 두 사람(두 일지 辰·酉)과 손으로 얹은 신호로
 * 고르는 규칙과 말을 하나씩 본다. 200쌍을 다시 세는 일은 couplePickedTimes.real.node.test.ts.
 */
import { describe, expect, it } from 'vitest'
import type { CoupleMonth, CoupleYear, CoupleYears } from '@/lib/compatibility/coupleTimeline'
import {
  pickBestMonths,
  formatCouplePickedTimes,
  formatCoupleYearGlance,
  hardMonths,
  pickCoupleTimes,
  saturdaysText,
  scoreCoupleMonths,
  withCoupleNames,
} from '@/lib/compatibility/couplePickedTimes'
import { GLANCE_USE } from '@/lib/destiny/yearGlance'
import type { LifeMap, LifeYear } from '@/lib/destiny/lifeMap'
import type { LoveSign, PeriodNatal } from '@/lib/destiny/periodFacts'
import { BRANCHES, STEMS } from '@/lib/saju/constants'
import { poeticHit } from '../../helpers/poeticWords'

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
      love: [] as LoveSign[],
      seat,
      self: false,
      home: false,
      plans: false,
      heavy: false,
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
    const lessBoth = m('2027-08-08', half('light', -0.5), half('light', -0.5))
    // 한 자리에만 약하게 닿는 달과, 둘 다 약하지만 덜한 달은 뺀다. 가까운 때부터.
    expect(hardMonths([mild, oneClash, both, oneLight, lessBoth]).map((x) => x.from)).toEqual([
      '2027-01-05',
      '2027-04-05',
      '2027-10-08',
    ])
    // 배우자 십성이 함께 든 달이라도 충은 지워지지 않는다 — 점수는 가장 높아도 힘든 달이다.
    const loved = {
      ...m('2027-05-06', { ...half('clash', 1), love: ['partner', 'shake'] }, half(null, 2)),
    }
    expect(hardMonths([both, loved]).map((x) => x.from)).toEqual(['2027-01-05', '2027-05-06'])
    // 둘 다 약한 달끼리 똑같으면 자르지 않는다.
    const tied = m('2027-02-04', half('light', -1), half('light', -1.5))
    expect(hardMonths([both, tied, lessBoth]).map((x) => x.from)).toEqual([
      '2027-01-05',
      '2027-02-04',
    ])
    // 배우자 자리가 충인 달은 점수가 높아도 가장 좋은 달이 아니다.
    expect(pickBestMonths([m('2027-05-06', half('clash', 4), half(null, 2))]).best).toEqual([])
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
    // 가까운 때부터: 열두 달, 가장 좋은 해보다 먼저 오는 해와 그 결혼식, 가장 좋은 해와 그 결혼식, 나머지.
    expect(heads.filter((h) => /^(next|marriage|\d{4},)/.test(h))).toEqual([
      'next 12 months, best weeks for the two of them',
      'next 12 months, weeks for the two of them to take with care (2 in all, nearest first)',
      'marriage, a good year that comes sooner',
      '2028, best weeks for a wedding',
      '2028, weeks to avoid for a wedding (2 in all, nearest first)',
      'marriage, the year with the most good signs',
      '2030, best weeks for a wedding',
      '2030, weeks to avoid for a wedding (2 in all, nearest first)',
      'marriage, the other years',
    ])
    const strongest = row(t, 'marriage, the year with the most good signs')
    expect(strongest).toMatch(
      /^marriage, the year with the most good signs: 2030 \(2030-02-0\d~2031-02-0\d\) · \{A\} turns 40, \{B\} turns 42 · \{A\}: a very good year, marriage is more likely to feel right \(good for talking about becoming a family, dates and flirting\) · \{B\}: a very good year, marriage is more likely to feel right \(good for spending whole days together\) · but /
    )
    expect(strongest).toMatch(
      /\[庚戌: \{A\} partner star, peach blossom[^;]*; \{B\} seat union[^\]]*\] · why: the only year looked at that is very good for both · it is far off, and that does not mean waiting for it$/
    )
    expect(row(t, 'marriage, a good year that comes sooner')).toMatch(
      /marrying earlier is fine too: a year not listed here is not forbidden, only less clear, and the choice is theirs$/
    )
    // 나머지 해의 까닭은 그 사람이 어떨지로 — '표시 없음' 같은 안쪽 말이 답으로 나갔다.
    expect(row(t, 'marriage, the other years')).toBe(
      'marriage, the other years: 2027 ({A}: a very good year, marriage is more likely to feel right; {B}: marriage is less likely to come up on its own) / 2029 (both: marriage is less likely to come up on its own; {A}: for preparing and finishing, not for starting) / 2031 (both: marriage is less likely to come up on its own) / 2032 (both: marriage is less likely to come up on its own; {B}: for preparing and finishing, not for starting)'
    )
    expect(row(t, '결혼, 가장 좋은 해:', 'ko')).toMatch(
      /그해 생일에 \{A\} 만 40세, \{B\} 만 42세가 됨 .* · 이유: 살펴본 해 가운데 두 사람 모두에게 아주 좋은 해는 이 해뿐 · 먼 해라 그때까지 기다리라는 뜻은 아님$/
    )
  })

  it('a picked time names what is in the way, for both people alike', () => {
    // 甲戌: 戌은 {A}의 배우자 자리 辰을, 甲은 {A}의 일간 庚을 친다.
    const [m] = scoreCoupleMonths([month('2027-01-01', '甲', '戌')], ANN, BEN)
    expect(m.a).toMatchObject({ seat: 'clash', self: true })
    const t = table({ 2030: { a: ['partner'], b: ['tie'] } })
    // 일간의 충은 그 사람의 마음, 시주의 충이 계획, 연주의 충이 집안이다.
    for (const l of lines(t))
      for (const [, body] of l.matchAll(/\[([^\]]+)\]/g)) {
        const said = l
          .slice(0, l.indexOf(`[${body}]`))
          .split(' / ')
          .at(-1)!
        for (const who of ['A', 'B']) {
          const own = body.split('; ').find((x) => x.includes(`{${who}} `)) ?? ''
          const words = said
            .split(' · ')
            .filter((x) => x.includes(`{${who}}: `) || x.includes('both: '))
            .join(' ')
          if (/second thoughts/.test(words)) expect(own, l).toContain('day stem clash')
          if (/family matters/.test(words)) expect(own, l).toContain('year pillar clash')
          if (/plans made earlier/.test(words)) expect(own, l).toContain('hour pillar clash')
          if (/seat lightly opposed/.test(own)) expect(words, l).toContain('small things')
        }
      }
  })

  it('the heading says how the best and the hard times were chosen, and only what was used', () => {
    const t = table({ 2028: { a: ['charm'], b: ['charm'] }, 2030: { a: ['partner'], b: ['tie'] } })
    const [en, ko] = (['en', 'ko'] as const).map(
      (l) => formatCouplePickedTimes(t, TODAY, TZ, l).split('\n')[1]
    )
    expect(en).toContain(
      'best = no clash on either partner seat, take with care = a clash on one of them or a light one on both'
    )
    expect(ko).toContain('조심할 때는 한 자리에라도 충이 있거나 두 자리 모두 약하게 부딪히는 달')
    expect(en).toContain('likelier times, not fixed events')
    // 한 덩어리로 길면 읽히지 않는다.
    expect(en.length).toBeLessThanOrEqual(560)
    // 왜 그 달인지는 그 줄에.
    for (const l of lines(t).filter((x) => /best weeks/.test(x)))
      expect(l).toMatch(
        / · why: (?:the only weeks|the clearest (?:of the weeks|once)|no weeks have a good sign)/
      )
  })

  it('ties are named, the nearer first; from the third on only in short', () => {
    const both = { a: ['tie'] as LoveSign[], b: ['tie'] as LoveSign[] }
    const two = row(
      table({ 2029: both, 2031: both }),
      'marriage, the year with the most good signs'
    )
    expect(two).toMatch(/: 2029 \(.* \/ tied: 2031 \(/)
    expect(two.match(/turns \d+, \{B\}/g)).toHaveLength(2)
    const three = row(
      table({ 2028: both, 2029: both, 2031: both }),
      'marriage, the year with the most good signs'
    )
    expect(three).toContain(
      ' / tied: 2031 (both: a very good year, marriage is more likely to feel right)'
    )
    expect(three.match(/turns \d+, \{B\}/g)).toHaveLength(2)
    expect(row(table({ 2029: both, 2031: both }), '결혼, 가장 좋은 해:', 'ko')).toContain(
      ' / 동점: 2031년 ('
    )
  })

  it('void for one of them: still offered, and it says so for that person only', () => {
    // 2029 己酉 — 酉는 Ann 의 공망.
    const t = table({
      2029: { a: ['charm'], b: ['charm'] },
      2031: { a: ['partner'], b: ['partner'] },
    })
    const line = row(t, 'marriage, a good year that comes sooner')
    expect(line).toMatch(/: 2029 \(/)
    expect(line).toContain('{A}: for preparing and finishing, not for starting')
    expect(line).not.toContain('{B}: for preparing')
    expect(line).toMatch(
      /\[己酉: \{A\} peach blossom[^;]*, void; \{B\} peach blossom(?!.*void)[^\]]*\]/
    )
  })

  it('void for both: not the year offered before the strongest — the next one is', () => {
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
    expect(row(t, 'marriage, the year with the most good signs')).toContain(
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
    // 까닭도 그렇게 적는다 — '이때뿐'은 빼놓은 달이 있으면 참이 아니다.
    expect([free.why === 'noVoid', w.why]).toEqual([false, 'noVoid'])
  })

  it('no year with enough signs: no marriage rows, the months stay', () => {
    const t = table({ 2029: { a: ['charm'] } })
    expect(lines(t).join('\n')).not.toMatch(/^marriage|wedding/m)
    expect(lines(t).filter((l) => l.startsWith('next 12 months')).length).toBeGreaterThan(0)
  })

  it('already married: no wedding years or weeks, the months stay', () => {
    const t = table({ 2030: { a: ['tie'], b: ['partner'] } })
    const text = formatCouplePickedTimes(t, TODAY, TZ, 'en', { married: true })
    expect(text).not.toMatch(/marriage|wedding/)
    expect(text).toContain('next 12 months')
    expect(formatCouplePickedTimes(t, TODAY, TZ, 'en')).toContain('marriage, ')
  })

  it('a sex that was not given: no partner star for that person, and the heading says why', () => {
    const t = table({ 2030: { a: ['tie'], b: ['partner'] }, 2031: { b: ['partner', 'charm'] } })
    const text = formatCouplePickedTimes(t, TODAY, TZ, 'en', { sexUnknown: { B: true } })
    expect(text).toContain('{B}: sex not given, so the partner star is not counted')
    expect(text).not.toMatch(/\{B\} [^;\]]*partner star/)
    expect(pickCoupleTimes(t, TODAY, TZ).strongest.map((y) => y.row.year)).toEqual([2030])
    expect(text).toMatch(/2030 \(\{A\}: |the most good signs: 2030 /)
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
  it('Saturdays of the year-end holidays stand apart: nobody offers Christmas weekend for a wedding', () => {
    expect(saturdaysText('2028-12-06', '2029-01-03', 'en')).toBe(
      'Saturdays December 9, 16; December 23, 30 are holiday weekends'
    )
    expect(saturdaysText('2032-12-06', '2033-01-08', 'ko')).toBe(
      '토요일 12월 11·18일, 1월 8일; 12월 25일, 1월 1일은 연말 휴일'
    )
  })

  it('names: 님 in Korean, bare in English, A and B when a name cannot stand', () => {
    const t = '{A}: x · {B}: y'
    // 라우트의 호출자 줄('하은 님')과 같은 띄어쓰기 — 다르면 한 답 안에 두 가지가 섞인다.
    expect(withCoupleNames(t, ['하은', '준호'], 'ko')).toBe('하은 님: x · 준호 님: y')
    expect(withCoupleNames(t, ['하은님', '준호 님'], 'ko')).toBe('하은님: x · 준호 님: y')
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

describe('the year at a glance for two', () => {
  const months = [
    month('2027-01-05', '辛', '丑'),
    month('2027-02-04', '壬', '寅'),
    month('2027-03-06', '癸', '卯'),
    month('2027-04-05', '甲', '辰'),
    month('2027-05-06', '乙', '巳'),
    month('2027-06-06', '丙', '午'),
  ]
  it('one row for every month; take care only where the seats are hit, best only where nothing is', () => {
    const scored = scoreCoupleMonths(months, ANN, BEN)
    const hard = hardMonths(scored)
    const [head, use, ...rows] = formatCoupleYearGlance(2027, months, ANN, BEN, 'en').split('\n')
    expect(use).toBe(GLANCE_USE.en)
    expect(head).toMatch(/THE YEAR AT A GLANCE \(2027, the two of them, one row per month\./)
    expect(rows).toHaveLength(months.length)
    rows.forEach((r, i) => {
      expect(r.startsWith(`- ${months[i].from}~`)).toBe(true)
      expect(/: take care/.test(r), r).toBe(hard.includes(scored[i]))
      expect(r).not.toMatch(/in between|: $|: \./)
    })
    const best = pickBestMonths(scored).best.map((m) => m.from)
    for (const r of rows.filter((x) => x.includes('(the best)')))
      expect(best).toContain(r.slice(2, 12))
    const ko = formatCoupleYearGlance(2027, months, ANN, BEN, 'ko')
    expect(ko).toMatch(/^## 계산이 고른 때: 한 해 한눈에 \(2027년, 둘 사이를 달마다 한 줄/)
    expect(poeticHit(ko, 'ko')).toBeNull()
    expect(formatCoupleYearGlance(2027, [], ANN, BEN, 'ko')).toBe('')
  })
})
