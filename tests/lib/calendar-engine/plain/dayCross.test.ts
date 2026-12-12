/**
 * day cross v2 규칙(cal3 cross-v2-spec §3) — 손으로 만든 그날 사실로 각 경우를 고정한다.
 * 실제 사람·실제 천체력 골든은 tests/golden/dayCross.golden.test.ts.
 */
import { describe, it, expect } from 'vitest'
import {
  AREAS,
  ASPECT_SYMBOL,
  buildDayCross,
  dayAreaEvidence,
  type DayCrossNatal,
} from '@/lib/calendar-engine/plain/dayCross'
import type { DayFacts } from '@/lib/calendar-engine/dayFacts'
import type { ExactContact } from '@/lib/calendar-engine/exactContacts'
import type { LuckRelation } from '@/lib/saju/currentUnse'
import type { DayContributor } from '@/lib/calendar-engine/derivers/layeredScore'

/** 辛 금 일간, 용신 토, 기신 화·목 — 집 홀사인 하우스를 안다. */
const NATAL: DayCrossNatal = {
  dayMasterStem: '辛',
  dayMasterElement: '금',
  yongsin: { primary: '토', avoid: ['화', '목'] },
  housesKnown: true,
}

function facts(over: Partial<DayFacts> = {}): DayFacts {
  return {
    pillar: { stem: '戊', branch: '申' },
    relations: [],
    tenGod: '정인',
    tenGodPolarity: 0,
    contacts: [],
    ...over,
  }
}
const rel = (
  kind: LuckRelation['kind'],
  natalPillar: LuckRelation['natalPillar'],
  luckChar: string,
  natalChar: string,
  extra?: LuckRelation['extra']
): LuckRelation => ({ kind, natalPillar, luckChar, natalChar, ...(extra ? { extra } : {}) })
const contact = (
  target: string,
  aspect: ExactContact['aspect'],
  polarity: number,
  over: Partial<ExactContact> = {}
): ExactContact => ({
  body: 'Moon',
  target,
  aspect,
  at: '2026-12-12T01:38Z',
  date: '2026-12-12',
  time: '10:38',
  house: 5,
  polarity: polarity as ExactContact['polarity'],
  ...over,
})
/** 그 접촉이 그날 점수 상위 8 에 든 것처럼 — 'both' 는 점성 쪽이 점수에 들었을 때만(cal4 plan §3). */
const driverOf = (c: ExactContact, importance = 2): DayContributor => ({
  id: `astro.transit.${c.body}.${c.aspect}.${c.target}`,
  name: `${c.body} ${ASPECT_SYMBOL[c.aspect]} ${c.target}`,
  kind: 'transit',
  source: 'astro',
  polarity: c.polarity,
  importance,
})
const run = (
  f: DayFacts,
  tone: 'positive' | 'mixed' | 'caution',
  score = tone === 'positive' ? 65 : tone === 'caution' ? 35 : 50,
  drivers: DayContributor[] = [],
  natal = NATAL
) => buildDayCross({ facts: f, natal, tone, score, drivers })

describe('buildDayCross', () => {
  it('BOTH: a saju relation and an exact sky contact land on the same area', () => {
    const mc = contact('MC', 'square', -2)
    const x = run(
      facts({
        relations: [rel('지지충', 'month', '申', '寅')],
        contacts: [mc],
      }),
      'caution',
      35,
      [driverOf(mc)]
    )
    expect(x.case).toBe('both')
    expect(x.area).toBe('work')
    expect(x.texture).toBe('-')
    expect(x.saju?.relation?.kind).toBe('지지충')
    expect(x.sky?.contact.target).toBe('MC')
    expect(x.sky?.driverRank).toBe(0)
  })

  it('says both only when the astrology side counted; otherwise saju leads and keeps the overlap', () => {
    const mc = contact('MC', 'square', -2)
    const x = run(
      facts({ relations: [rel('지지충', 'month', '申', '寅')], contacts: [mc] }),
      'caution'
    )
    expect(x.case).toBe('splitSaju')
    expect(x.area).toBe('work')
    expect(x.saju?.relation?.kind).toBe('지지충')
    expect(x.sky).toBeUndefined()
    // 같은 영역의 점수 밖 접촉은 접힘의 'Do they agree?' 가 쓴다.
    expect(x.other?.side).toBe('sky')
    expect(x.other?.area).toBe('work')
    expect(x.other?.side === 'sky' && x.other.driverRank).toBeNull()
  })

  it('never points against the grade: a positive day with only friction is quiet', () => {
    const x = run(
      facts({
        relations: [rel('지지충', 'day', '寅', '申')],
        tenGodPolarity: -2,
        contacts: [contact('Venus', 'square', -2)],
      }),
      'positive'
    )
    expect(x.case).toBe('quiet')
    expect(x.area).toBeNull()
    expect(x.theme?.tenGod).toBe('정인')
  })

  it('a combination that forms an avoided element counts as friction (element gate)', () => {
    // 寅午 반합 → 화(기신). caution 날에 '−' 사주 쪽으로 쓰인다.
    const f = facts({
      relations: [rel('반합', 'year', '寅', '午', { element: '화', trio: ['寅', '午', '戌'] })],
    })
    const x = run(f, 'caution')
    expect(x.saju?.relation?.kind).toBe('반합')
    expect(x.saju?.sign).toBe(-1)
    expect(x.saju?.elementRole).toBe('avoid')
    expect(x.texture).toBe('-')
    // 같은 합이 positive 날에는 보이지 않는다.
    expect(run(f, 'positive').saju?.relation).toBeUndefined()
  })

  it('a combination that forms a useful element counts as support', () => {
    const x = run(
      facts({ relations: [rel('지지육합', 'day', '午', '未')] }), // 午未 → 토(용신)
      'positive'
    )
    expect(x.saju?.sign).toBe(1)
    expect(x.saju?.formedElement).toBe('토')
    expect(x.saju?.elementRole).toBe('useful')
    expect(x.area).toBe('people')
  })

  it('a planet without an area row reaches an area through its house only when houses are known', () => {
    const f = facts({
      tenGod: '식신',
      tenGodPolarity: 0,
      relations: [rel('지지충', 'time', '申', '寅')], // 시주 → making
      contacts: [contact('Uranus', 'conjunction', -1, { house: 3 })], // 3하우스 → making
    })
    const known = run(f, 'caution', 35, [driverOf(f.contacts[0])])
    expect(known.case).toBe('both')
    expect(known.sky?.kind).toBe('house')
    const unknown = run(f, 'caution', 35, [driverOf(f.contacts[0])], {
      ...NATAL,
      housesKnown: false,
    })
    expect(unknown.case).toBe('sajuOnly')
    expect(unknown.sky).toBeUndefined()
  })

  it('the day ten god never meets a house contact', () => {
    const x = run(
      facts({
        tenGod: '식신', // making
        tenGodPolarity: 3,
        contacts: [contact('Neptune', 'trine', 2, { house: 5 })], // 5하우스 → making
      }),
      'positive'
    )
    expect(x.case).not.toBe('both')
    expect(x.saju?.kind).toBe('theme')
    expect(x.area).toBe('making')
  })

  it('a point contact does meet the day ten god', () => {
    const jup = contact('Jupiter', 'sextile', 2)
    const x = run(
      facts({
        tenGod: '식신',
        tenGodPolarity: 3,
        contacts: [jup],
      }),
      'positive',
      65,
      [driverOf(jup)]
    )
    expect(x.case).toBe('both')
    expect(x.area).toBe('making')
    expect(x.texture).toBe('+')
  })

  it('mixed days follow the lean and never state the opposite direction', () => {
    const sat = contact('Saturn', 'trine', 2)
    const x = run(
      facts({
        relations: [rel('지지충', 'month', '申', '寅')],
        contacts: [sat],
      }),
      'mixed',
      40,
      [driverOf(sat)]
    )
    expect(x.want).toBe('lean-')
    expect(x.case).toBe('both')
    expect(x.texture).toBe('mix')
  })

  it('sky only: no saju relation and a neutral ten god', () => {
    const x = run(
      facts({ tenGodPolarity: 0, contacts: [contact('Jupiter', 'square', -1)] }),
      'mixed',
      45
    )
    expect(x.case).toBe('skyOnly')
    expect(x.area).toBe('making')
    expect(x.texture).toBe('-')
  })

  it('split: the other system names its own area', () => {
    const x = run(
      facts({
        relations: [rel('지지충', 'day', '丑', '未')],
        contacts: [contact('Saturn', 'opposition', -2)],
      }),
      'caution'
    )
    expect(x.case).toBe('splitSaju')
    expect(x.area).toBe('people')
    expect(x.other?.side).toBe('sky')
    expect(x.other?.area).toBe('work')
  })

  it('prefers the relation the engine counted in the top 8', () => {
    const f = facts({
      relations: [rel('지지충', 'month', '申', '寅'), rel('지지형', 'day', '申', '寅')],
    })
    const drivers: DayContributor[] = [
      {
        id: 'x',
        name: '지지형 申-寅 (일주)',
        kind: 'hyeongchung',
        source: 'saju',
        polarity: -2,
        importance: 1.2,
      },
    ]
    expect(run(f, 'caution').saju?.relation?.kind).toBe('지지충') // 기본 가중치(충 3 × 월 0.9)
    const x = run(f, 'caution', 35, drivers)
    expect(x.saju?.relation?.kind).toBe('지지형')
    expect(x.saju?.driverRank).toBe(0)
  })

  it('is deterministic', () => {
    const f = facts({
      relations: [
        rel('지지충', 'month', '申', '寅'),
        rel('천간합', 'day', '戊', '癸', { element: '화' }),
      ],
      contacts: [
        contact('MC', 'square', -2),
        contact('Moon', 'opposition', -2, { target: 'Moon' }),
      ],
    })
    expect(run(f, 'caution')).toEqual(run(f, 'caution'))
  })
})

describe('dayAreaEvidence — day-scale five-area evidence (v21)', () => {
  it('sums the day facts per area, saju and sky apart, in the five-area order', () => {
    const f = facts({
      relations: [rel('지지충', 'month', '申', '寅')],
      tenGodPolarity: 2,
      contacts: [contact('MC', 'square', -2)],
    })
    const rows = dayAreaEvidence({ facts: f, natal: NATAL })
    const work = rows.find((r) => r.area === 'work')!
    expect(work.saju).toBeLessThan(0)
    expect(work.sky).toBeLessThan(0)
    expect(work.net).toBe(-1)
    // 정인 day (+2) adds positive saju evidence to the ten god's area.
    expect(rows.some((r) => r.area !== 'work' && r.saju > 0)).toBe(true)
    const order = rows.map((r) => AREAS.indexOf(r.area))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(rows.every((r) => AREAS.includes(r.area))).toBe(true)
  })

  it('rides on the day cross, and is left out when the day has no evidence', () => {
    const x = run(
      facts({
        relations: [rel('지지충', 'month', '申', '寅')],
        contacts: [contact('MC', 'square', -2)],
      }),
      'caution'
    )
    expect(x.areas?.find((r) => r.area === 'work')?.net).toBe(-1)
    expect(run(facts(), 'mixed').areas).toBeUndefined()
  })

  it('does not depend on the grade (tone and score are not inputs)', () => {
    const f = facts({ relations: [rel('지지충', 'day', '寅', '申')], tenGodPolarity: -2 })
    expect(run(f, 'positive').areas).toEqual(run(f, 'caution').areas)
  })
})
