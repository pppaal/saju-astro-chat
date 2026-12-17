/**
 * 운 × 본명 관계의 결정적 판정(V2) — 해·달 줄마다 supportive/mixed/pressing/steady + 가장 센 이유 1~2개.
 * 엔진이 판정하고 상담 모델은 그 판정을 말로 옮긴다(날것 한자 관계를 저울질하지 않게).
 * A/B: 일주를 충하는 해에 '관계가 풀린다'고 답했다 → 일주 충·파는 다른 합이 있어도 버거움.
 */
import { describe, it, expect } from 'vitest'
import {
  areaTouches,
  formatAtAGlance,
  formatLuckJudgment,
  isPartnerSign,
  judgeLuckRelations,
  type GlanceRow,
} from '@/lib/destiny/monthJudgment'
import type { LuckRelation } from '@/lib/saju/currentUnse'

type Kind = LuckRelation['kind']
type Pillar = LuckRelation['natalPillar']
const rel = (kind: Kind, natalPillar: Pillar): LuckRelation => ({
  kind,
  natalPillar,
  luckChar: '子',
  natalChar: '午',
})
const tail = (rels: LuckRelation[], locale: 'en' | 'ko' = 'en') =>
  formatLuckJudgment(judgeLuckRelations(rels, locale), locale)

describe('judgeLuckRelations — tone', () => {
  it('no relation is steady; a void alone only adds the weak-start note', () => {
    expect(tail([])).toBe('[steady]')
    expect(tail([], 'ko')).toBe('[잔잔함]')
    expect(tail([rel('공망', 'day')])).toBe('[steady: weak for new starts]')
    expect(tail([rel('공망', 'day')], 'ko')).toBe('[잔잔함: 새로 시작하기엔 약함]')
  })

  it('pull without friction is supportive', () => {
    expect(tail([rel('지지육합', 'day')])).toBe('[supportive: warmth in love and people]')
    expect(tail([rel('지지육합', 'day')], 'ko')).toBe('[순함: 사랑과 사람에 온기]')
  })

  it('a clash or break on the day pillar is pressing even with unions elsewhere', () => {
    const rels = [rel('지지충', 'day'), rel('천간합', 'month'), rel('지지육합', 'year')]
    const j = judgeLuckRelations(rels, 'en')
    expect(j.tone).toBe('pressing')
    expect(j.reasons[0]).toBe('a jolt in love and people')
    expect(tail([rel('지지파', 'day'), rel('지지삼합', 'year')])).toMatch(
      /^\[pressing: strain in love and people/
    )
    // 일간을 치는 천간충은 '나'에 닿는다.
    expect(tail([rel('천간충', 'day')])).toBe('[pressing: a jolt in your own pace]')
    expect(tail([rel('천간충', 'day')], 'ko')).toBe('[버거움: 나에 흔들림]')
  })

  it('friction well above pull is pressing; well below is supportive; close is mixed', () => {
    expect(judgeLuckRelations([rel('지지충', 'year')], 'en').tone).toBe('pressing')
    expect(
      judgeLuckRelations(
        [rel('원진', 'year'), rel('지지삼합', 'month'), rel('천간합', 'hour')],
        'en'
      ).tone
    ).toBe('supportive')
    expect(judgeLuckRelations([rel('지지형', 'year'), rel('천간합', 'month')], 'en').tone).toBe(
      'mixed'
    )
  })

  it('a completed trine counts once', () => {
    // 삼합 3 (두 줄이어도 한 번) vs 형 2 → 섞임. 두 번 세면 6 ≥ 2+3 → 순함이 된다.
    const rels = [rel('지지삼합', 'year'), rel('지지삼합', 'month'), rel('지지형', 'hour')]
    expect(judgeLuckRelations(rels, 'en').tone).toBe('mixed')
  })
})

describe('judgeLuckRelations — reasons', () => {
  it('harm outranks other friction; the second reason adds a new area', () => {
    expect(tail([rel('지지충', 'year'), rel('지지해', 'month')])).toBe(
      '[pressing: quiet friction in work; a jolt in home and family]'
    )
  })

  it('a mixed row names the friction first on a tie, then the pull', () => {
    expect(tail([rel('천간합', 'month'), rel('지지형', 'year')])).toBe(
      '[mixed: pressure in home and family; warmth in work]'
    )
    expect(tail([rel('천간합', 'month'), rel('지지형', 'year')], 'ko')).toBe(
      '[섞임: 집과 가족에 압박; 일에 온기]'
    )
  })

  it('two reasons on the same areas merge into one', () => {
    expect(tail([rel('천간합', 'month'), rel('지지형', 'month')])).toBe(
      '[mixed: pressure and warmth in work]'
    )
    expect(tail([rel('천간합', 'month'), rel('지지형', 'month')], 'ko')).toBe(
      '[섞임: 일에 압박과 온기]'
    )
    // 받침 없는 첫 말 뒤엔 '와'.
    expect(tail([rel('천간합', 'month'), rel('원진', 'month')], 'ko')).toBe(
      '[섞임: 일에 온기와 잔잔한 마찰]'
    )
  })

  it('several areas of one kind read cleanly even though area words contain "and"', () => {
    expect(tail([rel('지지충', 'year'), rel('지지충', 'hour')])).toBe(
      '[pressing: a jolt in home and family, and in ideas and making]'
    )
    expect(tail([rel('지지충', 'year'), rel('지지충', 'hour')], 'ko')).toBe(
      '[버거움: 집과 가족·생각과 만들기에 흔들림]'
    )
  })

  it('never more than two reasons, plus the void note', () => {
    const j = judgeLuckRelations(
      [
        rel('지지충', 'year'),
        rel('지지해', 'month'),
        rel('지지형', 'hour'),
        rel('원진', 'day'),
        rel('공망', 'day'),
      ],
      'en'
    )
    expect(j.reasons).toHaveLength(2)
    expect(j.voidHit).toBe(true)
    expect(formatLuckJudgment(j, 'en')).toMatch(/; weak for new starts\]$/)
  })

  it('carries no good/bad or score vocabulary', () => {
    const all = [
      [rel('지지충', 'day')],
      [rel('지지육합', 'day')],
      [rel('지지형', 'year'), rel('천간합', 'month')],
      [],
    ].map((r) => tail(r))
    for (const t of all)
      expect(t).not.toMatch(/\b(good|bad|lucky|unlucky|favou?rable|score|grade|auspicious)\b/i)
  })
})

// chat10 2차 블라인드: 모델이 달 판정을 스스로 묶다 틀렸다(판정이 다른 달을 한 구간으로, 공망 달에 새
// 출발, 배우자 별 달 누락). 엔진이 같은 판정을 구간·영역·배우자 별로 미리 묶는다(## AT A GLANCE).
describe('areaTouches — each part of life, all relations (no two-reason cap)', () => {
  it('weighs friction against pull per area; a trine counts once per area; light = one weight-1 tie', () => {
    const t = areaTouches([
      rel('지지충', 'day'),
      rel('지지육합', 'day'),
      rel('지지해', 'month'),
      rel('지지삼합', 'month'),
      rel('지지삼합', 'month'),
      rel('반합', 'year'),
      rel('원진', 'hour'),
      rel('공망', 'day'),
    ])
    expect(t).toEqual({
      people: { mark: 'mixed', light: false },
      work: { mark: 'mixed', light: false },
      home: { mark: 'warmth', light: true },
      making: { mark: 'friction', light: true },
    })
    // 한쪽이 2 이상 앞서면 그쪽; 천간 관계의 일주는 '나'
    expect(areaTouches([rel('지지충', 'month'), rel('반합', 'month')]).work).toEqual({
      mark: 'friction',
      light: false,
    })
    expect(areaTouches([rel('천간합', 'day')])).toEqual({ you: { mark: 'warmth', light: false } })
    expect(areaTouches([rel('공망', 'day')])).toEqual({})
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

describe('formatAtAGlance — runs of months, each part of life, partner signs', () => {
  const rows: GlanceRow[] = [
    { kind: 'year', year: 2027, rels: [rel('지지육합', 'day'), rel('공망', 'day')], partner: true },
    {
      kind: 'month',
      start: '2026-12-07',
      current: true,
      rels: [rel('지지충', 'day'), rel('천간합', 'month')],
      partner: false,
    },
    {
      kind: 'month',
      start: '2027-01-05',
      current: false,
      rels: [rel('지지파', 'day')],
      partner: false,
    },
    {
      kind: 'month',
      start: '2027-02-04',
      current: false,
      rels: [rel('지지육합', 'month'), rel('원진', 'year')],
      partner: true,
    },
    {
      kind: 'month',
      start: '2027-03-06',
      current: false,
      rels: [rel('반합', 'day'), rel('공망', 'day')],
      partner: true,
    },
    { kind: 'month', start: '2027-04-05', current: false, rels: [], partner: false },
  ]

  it('EN: a run joins only months of one verdict; the void tail sits on warmth and partner items', () => {
    expect(formatAtAGlance(rows, 'en')).toEqual([
      'month by month (each from its date to the next): pressing 2026-12-07 (now) · mixed 2027-02-04 · supportive 2027-03-06 · steady 2027-04-05',
      'love and people: friction 2026-12-07, 2027-01-05 · warmth year 2027 (weak for new starts), 2027-03-06 (light; weak for new starts)',
      'work: warmth 2026-12-07, 2027-02-04',
      'home and family: friction 2027-02-04 (light)',
      'partner signs: year 2027 (weak for new starts), 2027-02-04, 2027-03-06 (weak for new starts)',
    ])
  })

  it('KO: the same lines under the KO words', () => {
    expect(formatAtAGlance(rows, 'ko')).toEqual([
      '달마다 (각 날짜부터 다음 날짜 전까지): 버거움 2026-12-07 (지금) · 섞임 2027-02-04 · 순함 2027-03-06 · 잔잔함 2027-04-05',
      '사랑과 사람: 마찰 2026-12-07, 2027-01-05 · 온기 2027년 전체 (새로 시작하기엔 약함), 2027-03-06 (약하게; 새로 시작하기엔 약함)',
      '일: 온기 2026-12-07, 2027-02-04',
      '집과 가족: 마찰 2027-02-04 (약하게)',
      '배우자 별: 2027년 전체 (새로 시작하기엔 약함), 2027-02-04, 2027-03-06 (새로 시작하기엔 약함)',
    ])
  })

  it('no months, no block; a friction item never carries the void tail', () => {
    expect(formatAtAGlance(rows.slice(0, 1), 'en')).toEqual([])
    const voidClash: GlanceRow = {
      kind: 'month',
      start: '2027-05-06',
      current: false,
      rels: [rel('지지충', 'day'), rel('공망', 'day')],
      partner: false,
    }
    expect(formatAtAGlance([voidClash], 'en')).toContain('love and people: friction 2027-05-06')
  })
})
