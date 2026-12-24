import { describe, expect, it } from 'vitest'
import { lifeFacts, sharedLife } from '@/lib/report/facts/lifeFacts'
import { aLife, aUser } from '../../app/destiny/aLife'

const KOREAN = /[가-힣]/
const en = (life = aLife(), user = aUser()) => lifeFacts(user, life, 'en')

describe('lifeFacts', () => {
  it('calls ten years high or low against the middle of the same life', () => {
    const { ahead, behind } = en().decades
    const levels = [...behind, ...ahead].map(({ level }) => level)
    // The fifties lie highest, the thirties lowest, the rest around the middle.
    expect(levels).toEqual([3, 3, 4, 1, 3, 5, 3, 2, 3, 3])
  })

  it('goes by the pattern where there is no curve', () => {
    const { decades, curve } = en(aLife({ lifeCurve: undefined }))
    expect(curve).toBeNull()
    expect(decades.ahead.map(({ level }) => level)).toEqual([1, 3, 5, 3, 3, 3, 3])
  })

  it('puts the ten years of today first and the ones behind apart', () => {
    const { ahead, behind } = en().decades
    expect(ahead[0]).toEqual({
      from: 31,
      to: 40,
      years: [2021, 2030],
      area: 'Challenge and pressure',
      name: 'Gyeongja',
      level: 1,
      now: true,
    })
    expect(behind.map(({ from }) => from)).toEqual([1, 11, 21])
  })

  it('says what comes first, the low or the high', () => {
    expect(en().curve?.next).toEqual([
      { age: 38, year: 2028, kind: 'low' },
      { age: 55, year: 2045, kind: 'high' },
    ])
  })

  it('takes neither end of the line for a turn', () => {
    const life = aLife()
    const now = { slope: 'falling' as const, nextPeak: life.lifeCurve?.peaks[3] }
    const curve = en(aLife({ lifeCurve: { ...life.lifeCurve!, now } })).curve
    expect(curve?.highs.map(({ age }) => age)).toEqual([25, 55])
    expect(curve?.next).toEqual([])
  })

  it('sorts the turns and says in plain words what they are', () => {
    const { ahead, behind } = en().turns
    expect(behind).toEqual([
      {
        age: 29,
        year: 2019,
        name: 'First Saturn return',
        text: 'The rite of becoming an adult at work.',
        now: false,
      },
    ])
    expect(ahead.map(({ name, text }) => [name, text])).toEqual([
      // Without a meaning, the second half of the label says it.
      ['Uranus opposition', 'Waking up at midlife.'],
      ['New ten-year cycle: Jeongyu', 'A decade of standout talent.'],
    ])
    expect(en().now).toEqual({
      age: 36,
      stage: 'Young adulthood',
      turn: { age: 43, year: 2033 },
    })
  })

  it('names every talent that is strongest, and puts the strong ones first', () => {
    const { strengths, strongest } = en()
    expect(strengths.map(({ name }) => name)).toEqual(['Creativity', 'Drive', 'Wealth'])
    expect(strongest).toEqual(['Creativity', 'Drive'])
    expect(en(aLife({ sibsinRadar: undefined })).strongest).toEqual([])
  })

  it('has no Korean letter in English, and keeps the Korean words in Korean', () => {
    // Everything but the keys, which nobody sees.
    const shown = JSON.stringify(en(), (key, value) => (key === 'key' ? undefined : value))
    expect(shown).not.toMatch(KOREAN)
    const { structure, chart, help } = en()
    expect(structure?.holds).toBe('Half steady, half shaky — back what already works.')
    expect(chart).toMatchObject({ strength: 'weak', needs: 'Water' })
    expect(chart.most.map(({ name }) => name)).toEqual(['Wood', 'Fire'])
    expect(help).toMatchObject({ colors: ['Red', 'Orange'], direction: 'South', animals: ['Ox'] })

    const ko = lifeFacts(aUser(), aLife(), 'ko')
    expect(ko.structure?.holds).toBe('편관격 · 반성반파 (+편관 존재 / -비겁 과다)')
    expect(ko.turns.ahead[1]).toMatchObject({ name: '정유 대운' })
    expect(ko.help.colors).toEqual(['빨강', '주황'])
  })

  it('calls the year of 2027 the year of the Goat, as every other page does', () => {
    const { lifeStrategy } = aLife()
    const guin = { animals: ['소띠', '양띠'], animalsEn: ['Ox', 'Sheep'] }
    const people = aLife({ lifeStrategy: { ...lifeStrategy, guin } })
    expect(en(people).help.animals).toEqual(['Ox', 'Goat'])
    expect(lifeFacts(aUser(), people, 'ko').help.animals).toEqual(['소띠', '양띠'])
  })

  it('knows a child', () => {
    expect(en().day?.young).toBe(false)
    expect(en(aLife({ nowAge: 13 })).day?.young).toBe(true)
  })
})

describe('sharedLife', () => {
  it('sends ages and never a year', () => {
    const shared = sharedLife(aLife(), 'en')
    expect(shared).toMatchObject({
      isKo: false,
      typeName: 'Late bloomer',
      axisLabels: ['0', '30', '60', '90'],
      markerIndex: 36,
    })
    expect(shared?.curve).toHaveLength(91)
    expect(shared?.curve[55]).toBe(90)
    expect(shared?.peakIndex).toBe(51)
    expect(JSON.stringify({ ...shared, curve: [] })).not.toContain('1990')
  })

  it('has nothing to share without a curve', () => {
    expect(sharedLife(aLife({ lifeCurve: undefined }), 'en')).toBeNull()
  })
})
