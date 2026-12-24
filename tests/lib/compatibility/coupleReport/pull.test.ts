import { describe, expect, it } from 'vitest'
import { sidesOf, toneOf } from '@/lib/compatibility/coupleReport/dates/pull'
import type { LuckRelation } from '@/lib/saju/currentUnse'

type Pair = [kind: LuckRelation['kind'], pillar: LuckRelation['natalPillar']]
const rels = (...pairs: Pair[]): LuckRelation[] =>
  pairs.map(([kind, natalPillar]) => ({ kind, natalPillar, luckChar: '子', natalChar: '午' }))

describe('what the letters of a month do to a person', () => {
  it.each<[string, Pair[]]>([
    ['steady', []],
    ['steady', [['공망', 'day']]],
    ['supportive', [['지지육합', 'day']]],
    [
      'supportive',
      [
        ['지지삼합', 'month'],
        ['지지육합', 'day'],
        ['지지해', 'year'],
      ],
    ],
    [
      'mixed',
      [
        ['지지육합', 'day'],
        ['지지해', 'year'],
      ],
    ],
    ['pressing', [['지지충', 'year']]],
    // The birth day itself is pushed: no pull makes up for that.
    [
      'pressing',
      [
        ['지지충', 'day'],
        ['지지삼합', 'day'],
        ['지지육합', 'month'],
      ],
    ],
  ])('%s: %j', (tone, pairs) => {
    expect(toneOf(rels(...pairs))).toBe(tone)
  })

  it('counts a team of three animals once', () => {
    const team: Pair[] = [
      ['지지삼합', 'day'],
      ['지지삼합', 'month'],
    ]
    expect(toneOf(rels(...team, ['지지해', 'year']))).toBe('mixed')
    expect(sidesOf(rels(...team))).toEqual({ people: 'warm', work: 'warm' })
  })

  it('names the part of life, and none where both sides are close', () => {
    expect(sidesOf(rels(['천간합', 'day'], ['지지충', 'day']))).toEqual({
      you: 'warm',
      people: 'rubs',
    })
    expect(sidesOf(rels(['지지육합', 'day'], ['지지해', 'day'], ['지지형', 'time']))).toEqual({
      making: 'rubs',
    })
  })
})
