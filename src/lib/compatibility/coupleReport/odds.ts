/**
 * How often each rare fact turns up. Counted with this very code on 2,500 made-up people, born from
 * 1950 to 2008 at any time of day in ten American cities, everybody with everybody else.
 * odds.real.node.test.ts counts again on fewer people.
 */
import type { RareId } from './facts/rare'
import { ODDS } from './text/fixed'
import { fill } from './text/fill'
import type { Odds } from './types'

const PAIRS = 3_123_750

const HITS: Readonly<Record<RareId, number>> = {
  'same-date': 146,
  'same-birthday': 8_399,
  'four-warm': 9_211,
  'both-full-moon': 10_731,
  'Moon-Moon.same': 17_221,
  'Mercury-Mercury.same': 17_454,
  'Mars-Mars.same': 17_752,
  'Venus-Venus.same': 18_100,
  'sun-moon-signs': 21_627,
  'moon-venus-signs': 22_024,
  'venus-mars-signs': 25_845,
  'full-and-new-moon': 25_872,
  'Sun-Venus.same': 34_200,
  'Sun-Mercury.same': 34_296,
  'Sun-Mars.same': 34_427,
  'Venus-Mars.same': 34_435,
  'Mercury-Venus.same': 34_440,
  'Moon-Mercury.same': 34_454,
  'Moon-Venus.same': 34_490,
  'Sun-Moon.same': 34_602,
  'Venus-Jupiter.same': 34_743,
  'Sun-Jupiter.same': 34_754,
  'in-each-seat': 34_779,
  'Moon-Jupiter.same': 35_151,
  'match-each-seat': 36_160,
  'double-match': 51_757,
  'same-day-sign': 52_361,
  'three-signs': 54_648,
  'push-and-pull': 57_119,
  'sun-venus-signs': 62_929,
  'Moon-Moon.easy': 69_060,
  'Venus-Venus.easy': 69_423,
  'Mars-Mars.easy': 69_487,
  'Mercury-Mercury.easy': 69_555,
  'three-warm': 82_223,
  'most-helpful-each': 112_911,
  'helper-each': 119_542,
  'Sun-Venus.easy': 136_375,
  'Sun-Mercury.easy': 136_556,
  'Moon-Mercury.easy': 137_010,
  'Venus-Mars.easy': 137_057,
  'Moon-Jupiter.easy': 137_111,
  'Venus-Jupiter.easy': 137_265,
  'Sun-Jupiter.easy': 137_312,
  'Sun-Moon.easy': 137_313,
  'Mercury-Venus.easy': 137_321,
  'Sun-Mars.easy': 137_388,
  'Moon-Venus.easy': 137_942,
  'missing-sky-each': 144_919,
  'missing-each': 157_827,
  'helpful-day-each': 176_568,
}

/**
 * These follow from the calendar alone: the day of the year, or the cycle of sixty saju days, where
 * all 60 x 60 pairs can be written down.
 */
const EXACT: Partial<Record<RareId, number>> = {
  'same-birthday': 365,
  'in-each-seat': 90,
  'match-each-seat': 90,
  'same-day-sign': 60,
  'double-match': 60,
  'push-and-pull': 56,
}

/** Depends on how old the two may be, so no honest number exists. */
const WITHOUT_NUMBER: ReadonlySet<RareId> = new Set(['same-date'])

/** Readers find anything more common than this ordinary, so no number is printed. */
const RARE_FROM = 40

/** For sorting: how many of 100 random pairs have it. */
export const percentOf = (id: RareId) => (100 * HITS[id]) / PAIRS

/** Rounded so that a fact never looks rarer than it is. */
const roundedDown = (n: number) => {
  const step = n < 100 ? 5 : n < 1000 ? 10 : 100
  return Math.floor(n / step) * step
}

/** Undefined when the fact is too common to be worth a number. */
export function oddsOf(id: RareId): Odds | undefined {
  if (WITHOUT_NUMBER.has(id)) return undefined
  const exact = EXACT[id]
  const oneIn = exact ?? roundedDown(PAIRS / HITS[id])
  if (oneIn < RARE_FROM) return undefined
  const how = exact ? 'exact' : 'counted'
  const n = String(oneIn)
  return { oneIn, how, text: fill(ODDS[how], { n: { en: n, ko: n } }) }
}

export const isRare = (id: RareId) => WITHOUT_NUMBER.has(id) || PAIRS / HITS[id] >= RARE_FROM
