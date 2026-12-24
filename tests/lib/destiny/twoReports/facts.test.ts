/** The parts of the facts that need no sky: what holds two pillars together, angles in words, closed days. */
import { describe, expect, it } from 'vitest'
import { periodRelations, type PeriodNatal } from '@/lib/destiny/periodFacts'
import type { ReportContext } from '@/lib/destiny/twoReports/facts/context'
import { isBusinessDay, isTakenDay, workDays } from '@/lib/destiny/twoReports/facts/dates'
import { anglePlace, eclipsesOf } from '@/lib/destiny/twoReports/facts/eclipses'
import { tieOf } from '@/lib/destiny/twoReports/facts/work'
import { b } from '@/lib/destiny/twoReports/words'

describe('what pairs 2027 with a birth month', () => {
  /** 2027 is 丁未: the upper letter pairs with 壬, the Goat with the Horse, the Pig and the Rabbit. */
  const tie = (stem: string, branch: string) => {
    const other = { stem: '甲', branch: '子' }
    const natal: PeriodNatal = {
      dayStem: '甲',
      dayBranch: '子',
      gender: 'female',
      pillars: { year: other, month: { stem, branch }, day: other, time: null },
      includeHour: false,
      voidBranches: [],
      roles: null,
    }
    return tieOf(
      periodRelations(natal, '丁', '未').flatMap((r) => (r.natalPillar === 'month' ? [r.kind] : []))
    )
  }

  it.each([
    ['Monkey', '壬', '申'],
    ['Dog', '壬', '戌'],
  ])('the %s: only the upper letters, the two animals are no friends', (_, stem, branch) => {
    expect(tie(stem, branch)).toEqual({ upper: true, animals: null })
  })

  it.each([
    ['Horse', '丙', '午', { upper: false, animals: 'pair' }],
    ['Horse with a pair above', '壬', '午', { upper: true, animals: 'pair' }],
    ['Rabbit', '癸', '卯', { upper: false, animals: 'friends' }],
  ])('the %s: the animals do', (_, stem, branch, expected) => {
    expect(tie(stem, branch)).toEqual(expected)
  })

  it.each([
    ['Ox', '丁', '丑'],
    ['Monkey', '戊', '申'],
    // The first and the last of three friends: without the Rabbit between them the engine counts no tie.
    ['Pig', '乙', '亥'],
  ])('the %s: nothing', (_, stem, branch) => {
    expect(tie(stem, branch)).toBeNull()
  })
})

describe('an eclipse and a point of the chart', () => {
  const saturn = b('your Saturn', '태어날 때의 토성')

  it('has another word for every angle, and none of them is "close to"', () => {
    expect(anglePlace('conjunction', saturn)).toEqual({
      en: 'exactly on your Saturn',
      ko: '태어날 때의 토성과 겹치는 자리',
    })
    expect(anglePlace('square', saturn)).toEqual({
      en: 'at a hard angle to your Saturn',
      ko: '태어날 때의 토성과 부딪히는 각도',
    })
    expect(anglePlace('opposition', saturn)).toEqual({
      en: 'directly opposite your Saturn',
      ko: '태어날 때의 토성의 정반대 자리',
    })
    expect(anglePlace('square', b('your Mercury', '태어날 때의 수성')).ko).toContain('수성과 ')
  })

  it('keeps the angle beside the point, the nearest first, and leaves out the rest', () => {
    const at = (point: string, aspect: string, orb: number) => ({
      point,
      aspect,
      orb,
      varies: false,
    })
    const eclipse = (date: string, contacts: ReturnType<typeof at>[]) => ({
      date,
      type: 'solar',
      wsHouse: 7,
      contacts,
    })
    const c = {
      span: { from: '2027-01-01', to: '2027-12-31' },
      astro: {
        eclipses: [
          eclipse('2026-08-12', [at('Sun', 'conjunction', 0.1)]),
          eclipse('2027-02-06', [
            at('Saturn', 'square', 1.4),
            at('Venus', 'conjunction', 0.6),
            at('Sun', 'trine', 0.1),
            at('Mars', 'opposition', 2.7),
            at('Chiron', 'square', 0.2),
          ]),
          eclipse('2027-08-02', []),
        ],
      },
    } as unknown as ReportContext
    expect(eclipsesOf(c)).toEqual([
      {
        date: '2027-02-06',
        type: 'solar',
        house: 7,
        touches: [
          { point: 'Venus', angle: 'conjunction', orb: 0.6, varies: false },
          { point: 'Saturn', angle: 'square', orb: 1.4, varies: false },
        ],
      },
      { date: '2027-08-02', type: 'solar', house: 7, touches: [] },
    ])
  })
})

describe('days that are no days for a request', () => {
  it('the day after Thanksgiving is one, and so are the bank holidays', () => {
    const closed = [
      ['2027-11-25', 'Thanksgiving'],
      ['2027-11-26', 'the day after'],
      ['2027-01-18', 'Martin Luther King Day'],
      ['2027-07-05', 'the Fourth of July, a Sunday, kept on Monday'],
      ['2027-10-11', 'Columbus Day'],
      ['2027-11-27', 'a Saturday'],
    ]
    expect(closed.filter(([d]) => isBusinessDay(d))).toEqual([])
    expect(['2027-11-22', '2027-11-30', '2027-02-10'].every(isBusinessDay)).toBe(true)
    expect(isTakenDay('2027-11-26')).toBe(true)
    expect(isTakenDay('2027-11-24')).toBe(true)
    expect(isTakenDay('2027-11-30')).toBe(false)
  })

  it('is not counted as a day at the office', () => {
    expect(workDays({ from: '2027-11-25', to: '2027-11-28' })).toBe(0)
  })
})
