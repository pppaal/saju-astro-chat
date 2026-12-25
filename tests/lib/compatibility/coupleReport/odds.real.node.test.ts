/**
 * Every printed number, counted again. The exact ones over all 60 x 60 pairs of saju days, the others
 * on 700 made-up people the table has never seen.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
/** Two hundred thousand pairs take a busy machine more than the usual half minute. */
vi.setConfig({ testTimeout: 300_000 })
import { readPerson, type PersonFacts } from '@/lib/compatibility/coupleReport/facts/person'
import { rareFacts, type RareId } from '@/lib/compatibility/coupleReport/facts/rare'
import { isRare, oddsOf, percentOf } from '@/lib/compatibility/coupleReport/odds'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { CITIES, dice, OPTIONS, person, placeOf } from './people'

const DAY = 86_400_000
const COUNTED: readonly RareId[] = [
  ...(['Mars-Mars', 'Mercury-Mercury', 'Venus-Venus', 'Moon-Moon'] as const).flatMap(
    (pair) => [`${pair}.same`, `${pair}.easy`] as const
  ),
  ...(['Sun-Moon.same', 'Sun-Venus.same', 'Moon-Venus.same', 'Sun-Jupiter.same'] as const),
  ...(['both-full-moon', 'three-signs', 'four-warm', 'sun-venus-signs'] as const),
]
const iso = (time: number) => new Date(time).toISOString().slice(0, 10)

/** Every pair once: how many have the fact. */
function count(groups: [PersonFacts[], PersonFacts[]]) {
  const hits = new Map<RareId, number>()
  let pairs = 0
  const [first, second] = groups
  first.forEach((a, i) =>
    second.slice(first === second ? i + 1 : 0).forEach((b) => {
      pairs += 1
      for (const id of new Set(rareFacts(a, b).map((fact) => fact.id))) {
        hits.set(id, (hits.get(id) ?? 0) + 1)
      }
    })
  )
  return { pairs, hits }
}

describeRealEphemeris('numbers that follow from the calendar', () => {
  // Sixty days in a row are all sixty saju days.
  const sixty = (from: string) =>
    Array.from({ length: 60 }, (_, i) =>
      readPerson(person(null, iso(Date.parse(from) + i * DAY)), OPTIONS)
    )

  it('are exact', () => {
    const { pairs, hits } = count([sixty('1971-03-01'), sixty('1994-09-10')])
    expect(pairs).toBe(3_600)
    const oneIn = (id: RareId) => pairs / hits.get(id)!
    expect(oneIn('same-day-sign')).toBe(60)
    expect(oneIn('double-match')).toBe(60)
    expect(oneIn('push-and-pull')).toBe(56.25)
    expect(oneIn('in-each-seat')).toBe(90)
    expect(oneIn('match-each-seat')).toBe(90)
    for (const id of [
      'same-day-sign',
      'double-match',
      'in-each-seat',
      'match-each-seat',
    ] as const) {
      expect(oddsOf(id)).toMatchObject({ how: 'exact', oneIn: oneIn(id) })
    }
    expect(oddsOf('push-and-pull')).toMatchObject({ how: 'exact', oneIn: 56 })
  })
})

describeRealEphemeris('numbers that were counted', () => {
  it('come out again with other people', () => {
    const next = dice(4711)
    const cities = CITIES.map(([name]) => name).filter((_, i) => i < 10)
    const from = Date.UTC(1950, 0, 1)
    const days = (Date.UTC(2009, 0, 1) - from) / DAY
    const crowd = Array.from({ length: 700 }, () => {
      const minute = Math.floor(next() * 1440)
      const two = (part: number) => String(part).padStart(2, '0')
      return readPerson(
        {
          birthDate: iso(from + Math.floor(next() * days) * DAY),
          birthTime: `${two(Math.floor(minute / 60))}:${two(minute % 60)}`,
          place: placeOf(cities[Math.floor(next() * cities.length)]),
        },
        OPTIONS
      )
    })
    const { pairs, hits } = count([crowd, crowd])
    expect(pairs).toBe(244_650)
    expect(hits.size).toBe(51)
    // Born on the very same date: a dozen pairs, too few to compare.
    hits.delete('same-date')
    const far = [...hits]
      .map(([id, found]) => ({ id, times: (100 * found) / pairs / percentOf(id) }))
      .filter(({ times }) => times < 0.8 || times > 1.2)
    expect(far).toEqual([])
  })

  it('are the nearest round number, not one that makes the fact look more common', () => {
    const said = COUNTED.map((id) => ({
      id,
      really: 100 / percentOf(id),
      oneIn: oddsOf(id)?.oneIn,
    }))
    for (const { id, really, oneIn } of said) {
      if (!oneIn) continue
      const step = really < 100 ? 5 : really < 1000 ? 10 : 100
      expect(Math.abs(oneIn - really), id).toBeLessThanOrEqual(step / 2)
    }
    // 2.22 of 100 pairs, so one in 45.
    expect(oddsOf('Mars-Mars.easy')).toMatchObject({ how: 'counted', oneIn: 45 })
  })

  it('are never printed when the fact is ordinary, or depends on how old the two may be', () => {
    expect(oddsOf('Sun-Venus.easy')).toBeUndefined()
    expect(isRare('Sun-Venus.easy')).toBe(false)
    expect(oddsOf('same-date')).toBeUndefined()
    expect(isRare('same-date')).toBe(true)
  })
})
