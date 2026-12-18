/**
 * 운 × 본명 관계의 결정적 판정(V2) — 해·달 줄마다 supportive/mixed/pressing/steady + 가장 센 이유 1~2개.
 * 엔진이 판정하고 상담 모델은 그 판정을 말로 옮긴다(날것 한자 관계를 저울질하지 않게).
 * A/B: 일주를 충하는 해에 '관계가 풀린다'고 답했다 → 일주 충·파는 다른 합이 있어도 버거움.
 */
import { describe, it, expect } from 'vitest'
import {
  areaTouches,
  formatAtAGlance,
  glanceSpan,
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

describe('formatAtAGlance — years, runs of months, hard stretches, each part of life, partner signs', () => {
  const rows: GlanceRow[] = [
    {
      kind: 'year',
      year: 2027,
      start: '2027-02-04',
      end: '2028-02-03',
      current: false,
      rels: [rel('지지육합', 'day'), rel('공망', 'day')],
      partner: true,
    },
    {
      kind: 'month',
      start: '2026-12-07',
      end: '2027-01-04',
      current: true,
      rels: [rel('지지충', 'day'), rel('천간합', 'month')],
      partner: false,
    },
    {
      kind: 'month',
      start: '2027-01-05',
      end: '2027-02-03',
      current: false,
      rels: [rel('지지파', 'day')],
      partner: false,
    },
    {
      kind: 'month',
      start: '2027-02-04',
      end: '2027-03-05',
      current: false,
      rels: [rel('지지육합', 'month'), rel('원진', 'year')],
      partner: true,
    },
    {
      kind: 'month',
      start: '2027-03-06',
      end: '2027-04-04',
      current: false,
      rels: [rel('반합', 'day'), rel('공망', 'day')],
      partner: true,
    },
    {
      kind: 'month',
      start: '2027-04-05',
      end: '2027-05-05',
      current: false,
      rels: [],
      partner: false,
    },
  ]

  it('EN: every date is an inclusive A~B range; like neighbours merge; void tails sit on warmth and partner items', () => {
    expect(formatAtAGlance(rows, 'en', { decadePartner: '丁丑' })).toEqual([
      'year by year: 2027 supportive 2027-02-04~2028-02-03 (warmth in love and people; weak for new starts)',
      'month by month: pressing 2026-12-07~2027-02-03 (now) · mixed 2027-02-04~2027-03-05 · supportive 2027-03-06~2027-04-04 · steady 2027-04-05~2027-05-05',
      'hard stretches (pressing months; one easier month between them stays inside the stretch): 2026-12-07~2027-02-03 (now)',
      'love and people: friction 2026-12-07~2027-02-03 (now) · warmth year 2027 (weak for new starts), 2027-03-06~2027-04-04 (light; weak for new starts) · act 2027-03-06~2027-04-04 (light; weak for new starts)',
      'work: warmth 2026-12-07~2027-01-04 (now; pressing month), 2027-02-04~2027-03-05 · act 2027-02-04~2027-03-05',
      'home and family: friction 2027-02-04~2027-03-05 (light) · no help 2026-12-07~2027-05-05 · act none',
      'partner signs: ten-year cycle 丁丑 (now), year 2027 (weak for new starts), 2027-02-04~2027-03-05, 2027-03-06~2027-04-04 (weak for new starts)',
    ])
  })

  it('KO: the same lines under the KO words', () => {
    expect(formatAtAGlance(rows, 'ko', { decadePartner: '丁丑' })).toEqual([
      '해마다: 2027 순함 2027-02-04~2028-02-03 (연애와 인간관계에 온기; 새로 시작하기엔 약함)',
      '달마다: 버거움 2026-12-07~2027-02-03 (지금) · 섞임 2027-02-04~2027-03-05 · 순함 2027-03-06~2027-04-04 · 잔잔함 2027-04-05~2027-05-05',
      '힘든 구간 (버거운 달; 사이에 낀 한 달도 구간 안): 2026-12-07~2027-02-03 (지금)',
      '연애와 인간관계: 마찰 2026-12-07~2027-02-03 (지금) · 온기 2027년 전체 (새로 시작하기엔 약함), 2027-03-06~2027-04-04 (약하게; 새로 시작하기엔 약함) · 움직일 때 2027-03-06~2027-04-04 (약하게; 새로 시작하기엔 약함)',
      '일: 온기 2026-12-07~2027-01-04 (지금; 버거운 달), 2027-02-04~2027-03-05 · 움직일 때 2027-02-04~2027-03-05',
      '집과 가족: 마찰 2027-02-04~2027-03-05 (약하게) · 도움 없음 2026-12-07~2027-05-05 · 움직일 때 없음',
      '배우자 별: 대운 丁丑 (지금), 2027년 전체 (새로 시작하기엔 약함), 2027-02-04~2027-03-05, 2027-03-06~2027-04-04 (새로 시작하기엔 약함)',
    ])
  })

  it('no decade partner, no decade item; the current year carries (now)', () => {
    const [year, ...months] = rows
    const lines = formatAtAGlance([{ ...year, current: true }, ...months], 'en')
    expect(lines[0]).toBe(
      'year by year: 2027 supportive 2027-02-04~2028-02-03 (now; warmth in love and people; weak for new starts)'
    )
    expect(lines.at(-1)).toBe(
      'partner signs: year 2027 (weak for new starts), 2027-02-04~2027-03-05, 2027-03-06~2027-04-04 (weak for new starts)'
    )
  })

  // 4차(r5): '잔잔한 해'를 빼고 '올해 이직 돼요'(일을 돕는 달 없음), 버거운 달의 가벼운 사랑 온기를 '따뜻하고
  // 쉬운 창', 일주 충 달에 '연락해요', 둘 다 모드에서 하늘과 사주를 섞어 '사주도 같다', 까칠한 날 목록에서
  // 일주 충 날 누락 — 엔진이 이유·꼬리·구간·하늘·14일 줄로 적는다.
  it('a year with no relation says so; warm items and partner signs in a pressing month carry it; sky and the next days', () => {
    const [year, ...months] = rows
    const lines = formatAtAGlance([{ ...year, rels: [] }, ...months], 'en', {
      sky: {
        people: [
          {
            text: 'Saturn now~2027-03-07 ([conjunction] ~Venus)',
            body: 'Saturn',
            start: null,
            end: '2027-03-07',
          },
        ],
      },
      days: [
        { ymd: '2026-12-17', tone: 'pressing', weak: false },
        { ymd: '2026-12-18', tone: 'steady', weak: false },
        { ymd: '2026-12-19', tone: 'supportive', weak: true },
        { ymd: '2026-12-20', tone: 'mixed', weak: false },
        { ymd: '2026-12-21', tone: 'pressing', weak: true },
      ],
    })
    expect(lines[0]).toBe(
      'year by year: 2027 steady 2027-02-04~2028-02-03 (nothing helps or pushes against it)'
    )
    // without the year's warmth, three months running give love no help (the lone 04-05 month is no span)
    expect(lines.find((l) => l.startsWith('love and people:'))).toBe(
      'love and people: friction 2026-12-07~2027-02-03 (now) · warmth 2027-03-06~2027-04-04 (light; weak for new starts) · no help 2026-12-07~2027-03-05 · act 2027-03-06~2027-04-04 (light; weak for new starts; sky Saturn) · sky Saturn now~2027-03-07 ([conjunction] ~Venus)'
    )
    // the head names the month the days fall in (style C check: "this week" moves sat in a pressing month)
    expect(lines.at(-1)).toBe(
      'next 5 days (pressing month through 2027-01-04): supportive 2026-12-19 (weak for new starts) · pressing 2026-12-17, 2026-12-21 (weak for new starts)'
    )
    // a pressing month on the partner line carries the tail; unlike tails never merge
    const pm = formatAtAGlance(
      [
        { ...months[0], partner: true },
        { ...months[1], partner: true },
        { ...months[2], partner: true },
      ],
      'ko'
    )
    expect(pm.at(-1)).toBe(
      '배우자 별: 2026-12-07~2027-02-03 (지금; 버거운 달), 2027-02-04~2027-03-05'
    )
  })

  // 3차(r3): '2월 3일이 진짜 전환'(그 뒤 3~7월 다시 버거움) — 사이에 낀 한 달은 힘든 구간을 끊지 않는다.
  it('a hard stretch joins pressing months across one easier month and names it; a lone pressing month is no stretch', () => {
    const m = (start: string, end: string, rels: ReturnType<typeof rel>[]): GlanceRow => ({
      kind: 'month',
      start,
      end,
      current: false,
      rels,
      partner: false,
    })
    const clash = [rel('지지충', 'day')]
    const lines = formatAtAGlance(
      [
        m('2027-02-03', '2027-03-04', clash),
        m('2027-03-05', '2027-04-03', []),
        m('2027-04-04', '2027-05-04', clash),
        m('2027-05-05', '2027-06-04', clash),
        m('2027-06-05', '2027-07-06', []),
        m('2027-07-07', '2027-08-06', []),
        m('2027-08-07', '2027-09-06', clash),
      ],
      'en'
    )
    expect(lines).toContain(
      'hard stretches (pressing months; one easier month between them stays inside the stretch): 2027-02-03~2027-06-04 (2027-03-05~2027-04-03 steady inside it)'
    )
    // style C check: a pressing run read as the hard stretch ("December 6 until February 2") — every
    // run inside a longer stretch carries that whole stretch
    expect(lines).toContain(
      'month by month: pressing 2027-02-03~2027-03-04 (hard stretch 2027-02-03~2027-06-04) · steady 2027-03-05~2027-04-03 (hard stretch 2027-02-03~2027-06-04) · pressing 2027-04-04~2027-06-04 (hard stretch 2027-02-03~2027-06-04) · steady 2027-06-05~2027-08-06 · pressing 2027-08-07~2027-09-06'
    )
    expect(lines.join('\n')).not.toContain('2027-08-07~2027-09-06 (')
  })

  it('no months, no block; a friction item never carries the void tail', () => {
    expect(formatAtAGlance(rows.slice(0, 1), 'en')).toEqual([])
    const voidClash: GlanceRow = {
      kind: 'month',
      start: '2027-05-06',
      end: '2027-06-05',
      current: false,
      rels: [rel('지지충', 'day'), rel('공망', 'day')],
      partner: false,
    }
    expect(formatAtAGlance([voidClash], 'en')).toContain(
      'love and people: friction 2027-05-06~2027-06-05 · act none'
    )
  })

  // 스타일 C 사실 점검: 끝맺는 할 일을 버거운 달·그 영역의 마찰 안에 두었다('5월에 첫 데이트' — 배우자 별
  // 달이 버거운 달, '6월 첫 주 면접' — 일 온기는 6/6부터, '이번 주 커피' — 지금 달이 버거움).
  it('act: warmth in a month that is not pressing, with no friction from the year; now, void and the sky over it', () => {
    const m = (
      start: string,
      end: string,
      rels: ReturnType<typeof rel>[],
      current = false
    ): GlanceRow => ({ kind: 'month', start, end, current, rels, partner: false })
    const months = [
      m('2026-12-07', '2027-01-04', [rel('지지육합', 'day')], true),
      // love warmth, but friction 5 vs pull 2 makes the month pressing
      m('2027-01-05', '2027-02-03', [
        rel('지지육합', 'day'),
        rel('지지충', 'year'),
        rel('지지파', 'month'),
      ]),
      m('2027-02-04', '2027-03-05', [rel('지지육합', 'day'), rel('공망', 'day')]),
    ]
    const sky = {
      people: [
        {
          text: 'Saturn now~2027-01-20 ([square] Venus 2027-01-02)',
          body: 'Saturn',
          start: null,
          end: '2027-01-20',
        },
      ],
    }
    const lines = formatAtAGlance(months, 'en', { sky })
    expect(lines.find((l) => l.startsWith('love and people:'))).toBe(
      'love and people: warmth 2026-12-07~2027-01-04 (now), 2027-01-05~2027-02-03 (pressing month), 2027-02-04~2027-03-05 (weak for new starts) · act 2026-12-07~2027-01-04 (now; sky Saturn), 2027-02-04~2027-03-05 (weak for new starts) · sky Saturn now~2027-01-20 ([square] Venus 2027-01-02)'
    )
    expect(
      formatAtAGlance(months, 'ko', { sky: { people: [{ ...sky.people[0], body: '토성' }] } })
    ).toContain(
      '연애와 인간관계: 온기 2026-12-07~2027-01-04 (지금), 2027-01-05~2027-02-03 (버거운 달), 2027-02-04~2027-03-05 (새로 시작하기엔 약함) · 움직일 때 2026-12-07~2027-01-04 (지금; 하늘 토성), 2027-02-04~2027-03-05 (새로 시작하기엔 약함) · 하늘 Saturn now~2027-01-20 ([square] Venus 2027-01-02)'
    )
    // a year with friction on that part of life takes its months out of act
    const year: GlanceRow = {
      kind: 'year',
      year: 2027,
      start: '2027-02-04',
      end: '2028-02-03',
      current: false,
      rels: [rel('지지충', 'day')],
      partner: false,
    }
    expect(
      formatAtAGlance([year, months[2]], 'en').find((l) => l.startsWith('love and people:'))
    ).toBe(
      'love and people: friction year 2027 · warmth 2027-02-04~2027-03-05 (weak for new starts) · act none'
    )
    // next days across two months name both
    const two = formatAtAGlance(months, 'en', {
      days: [
        { ymd: '2027-01-03', tone: 'supportive', weak: false },
        { ymd: '2027-01-05', tone: 'pressing', weak: false },
      ],
    })
    expect(two.at(-1)).toBe(
      'next 2 days (supportive month through 2027-01-04, then pressing month): supportive 2027-01-03 · pressing 2027-01-05'
    )
    expect(
      formatAtAGlance(months, 'ko', {
        days: [
          { ymd: '2027-01-03', tone: 'supportive', weak: false },
          { ymd: '2027-01-05', tone: 'pressing', weak: false },
        ],
      }).at(-1)
    ).toBe(
      '앞으로 2일 (2027-01-04까지 순한 달, 그다음 버거운 달): 순함 2027-01-03 · 버거움 2027-01-05'
    )
  })

  // LEAN+: 연도 없는 MM-DD 는 모델이 해를 잘못 읽었다 — 같은 해 안의 끝도 연도를 붙인다.
  it('a range always prints both ends as full dates', () => {
    expect(glanceSpan('2026-12-07', '2027-01-04')).toBe('2026-12-07~2027-01-04')
    expect(glanceSpan('2027-02-04', '2027-03-05')).toBe('2027-02-04~2027-03-05')
  })
})
