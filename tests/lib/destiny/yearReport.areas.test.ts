/**
 * 신년 리포트 v2 — 다섯 영역 표 고정. 이 표는 엔진·모델 브리프·화면 범례가 함께 읽는 제품 규약이라
 * 바뀌면 여기서 먼저 보여야 한다.
 */
import { describe, it, expect } from 'vitest'
import {
  AREAS,
  AREA_TABLE,
  TEN_GOD_KEY,
  areaOfHouse,
  areaOfPoint,
  areaOfRelation,
  areaOfTenGod,
  palaceOf,
  type TenGodKey,
} from '@/lib/destiny/yearReport/areas'

describe('year report areas — the documented mapping', () => {
  it('pins the five areas, their labels and anchors', () => {
    expect(AREAS).toEqual(['you', 'people', 'work', 'home', 'making'])
    expect(AREA_TABLE).toEqual({
      you: {
        ko: '나',
        en: 'You',
        palace: 'dayStem',
        tenGods: ['companion', 'robWealth'],
        skyPoints: ['Sun', 'Ascendant', 'Mars'],
        houses: [1],
      },
      people: {
        ko: '사랑과 사람',
        en: 'Love & people',
        palace: 'dayBranch',
        tenGods: [],
        skyPoints: ['Venus'],
        houses: [7, 11],
      },
      work: {
        ko: '일과 돈',
        en: 'Work & money',
        palace: 'month',
        tenGods: ['indirectWealth', 'directWealth', 'sevenKillings', 'directOfficer'],
        skyPoints: ['MC', 'Saturn'],
        houses: [2, 6, 10],
      },
      home: {
        ko: '집과 뿌리',
        en: 'Home & roots',
        palace: 'year',
        tenGods: ['indirectResource', 'directResource'],
        skyPoints: ['Moon'],
        houses: [4, 8, 12],
      },
      making: {
        ko: '생각과 만들기',
        en: 'Ideas & creative work',
        palace: 'hour',
        tenGods: ['eatingGod', 'hurtingOfficer'],
        skyPoints: ['Mercury', 'Jupiter'],
        houses: [3, 5, 9],
      },
    })
  })

  it('covers every house exactly once and every ten god exactly once', () => {
    const houses = AREAS.flatMap((a) => AREA_TABLE[a].houses).sort((x, y) => x - y)
    expect(houses).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    const gods = AREAS.flatMap((a) => AREA_TABLE[a].tenGods)
    expect(new Set(gods).size).toBe(10)
    expect(Object.values(TEN_GOD_KEY).sort()).toEqual([...gods].sort())
    for (const k of Object.values(TEN_GOD_KEY)) expect(areaOfTenGod(k as TenGodKey)).toBeTruthy()
    for (let h = 1; h <= 12; h++) expect(AREAS).toContain(areaOfHouse(h))
    expect(() => areaOfHouse(13)).toThrow()
  })

  it('saju palaces: day stem relations go to You, day branch relations to Love & people', () => {
    expect(palaceOf({ kind: '천간합', natalPillar: 'day' })).toBe('dayStem')
    expect(areaOfRelation({ kind: '천간합', natalPillar: 'day' })).toBe('you')
    expect(areaOfRelation({ kind: '천간충', natalPillar: 'day' })).toBe('you')
    expect(areaOfRelation({ kind: '지지육합', natalPillar: 'day' })).toBe('people')
    expect(areaOfRelation({ kind: '원진', natalPillar: 'day' })).toBe('people')
    expect(areaOfRelation({ kind: '지지충', natalPillar: 'month' })).toBe('work')
    expect(areaOfRelation({ kind: '지지형', natalPillar: 'year' })).toBe('home')
    expect(areaOfRelation({ kind: '반합', natalPillar: 'time' })).toBe('making')
  })

  it('sky points: the Descendant and IC rules use the opposition to ASC and MC', () => {
    expect(areaOfPoint('Ascendant', 'trine')).toBe('you')
    expect(areaOfPoint('Ascendant', 'opposition')).toBe('people')
    expect(areaOfPoint('MC', 'square')).toBe('work')
    expect(areaOfPoint('MC', 'opposition')).toBe('home')
    expect(areaOfPoint('Venus', 'conjunction')).toBe('people')
    expect(areaOfPoint('Saturn', 'trine')).toBe('work')
    expect(areaOfPoint('Moon', 'opposition')).toBe('home')
    expect(areaOfPoint('Jupiter', 'sextile')).toBe('making')
    expect(areaOfPoint('Pluto', 'square')).toBeNull()
  })
})
