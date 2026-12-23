/**
 * 운 × 본명 관계의 결정적 판정(V2) — 해·달 줄마다 supportive/mixed/pressing/steady + 가장 센 이유 1~2개.
 * 평생 지도의 기본 꼴과 궁합이 쓴다. 운명 상담사는 이 판정 대신 계산된 사실을 받는다(periodFacts.test).
 * A/B: 일주를 충하는 해에 '관계가 풀린다'고 답했다 → 일주 충·파는 다른 합이 있어도 버거움.
 */
import { describe, it, expect } from 'vitest'
import {
  areaTouches,
  formatLuckJudgment,
  isPartnerSign,
  judgeLuckRelations,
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
    expect(tail([rel('지지육합', 'day')], 'ko')).toBe('[순함: 연애와 인간관계에 온기]')
  })

  it('a clash or break on the day pillar is pressing even with unions elsewhere', () => {
    const rels = [rel('지지충', 'day'), rel('천간합', 'month'), rel('지지육합', 'year')]
    const j = judgeLuckRelations(rels, 'en')
    expect(j.tone).toBe('pressing')
    expect(j.reasons[0]).toBe('a jolt in love and people')
    expect(tail([rel('지지파', 'day'), rel('지지삼합', 'year')])).toMatch(
      /^\[pressing: strain in love and people/
    )
    // 일간을 치는 천간충은 '나 자신'에 닿는다(KO 는 답에 옮겨도 자연스러운 말 — 3차 r3).
    expect(tail([rel('천간충', 'day')])).toBe('[pressing: a jolt in your own pace]')
    expect(tail([rel('천간충', 'day')], 'ko')).toBe('[버거움: 나 자신에 흔들림]')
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
      '[pressing: a jolt in home and family, and in ideas and creative work]'
    )
    expect(tail([rel('지지충', 'year'), rel('지지충', 'hour')], 'ko')).toBe(
      '[버거움: 집과 가족·계획과 창작에 흔들림]'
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
