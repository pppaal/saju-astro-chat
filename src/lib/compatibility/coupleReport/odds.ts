/**
 * How often each rare fact turns up. Counted with this very code on 10,000 made-up people, born at
 * evenly spaced moments from 1950 to 2008 in ten American cities, everybody with everybody else.
 * odds.real.node.test.ts counts again on fewer people.
 */
import type { RareId } from './facts/rare'
import { ODDS } from './text/fixed'
import { fill } from './text/fill'
import type { Odds } from './types'

const PAIRS = 49_995_000

const HITS: Readonly<Record<RareId, number>> = {
  // No two of them share a date, so this one is worked out: one day of 21,549.
  'same-date': 2_320,
  'same-birthday': 134_150,
  'four-warm': 160_387,
  // This one and the next Moon are from 240,000 moments: few people carry all their pairs.
  'both-full-moon': 214_178,
  'Mercury-Mercury.same': 278_700,
  'Mars-Mars.same': 280_416,
  'Moon-Moon.same': 281_689,
  'Venus-Venus.same': 286_519,
  'moon-venus-signs': 346_524,
  'sun-moon-signs': 346_926,
  'venus-mars-signs': 406_569,
  'full-and-new-moon': 428_711,
  'Sun-Mercury.same': 546_116,
  'Sun-Venus.same': 549_573,
  'Mercury-Venus.same': 550_814,
  'Venus-Mars.same': 551_906,
  'Moon-Jupiter.same': 552_159,
  'Moon-Mercury.same': 553_746,
  'Sun-Jupiter.same': 553_877,
  'Moon-Venus.same': 553_893,
  'Sun-Moon.same': 553_974,
  'Sun-Mars.same': 554_420,
  'match-each-seat': 555_130,
  'Venus-Jupiter.same': 556_428,
  'in-each-seat': 558_289,
  'same-day-sign': 828_410,
  'double-match': 833_336,
  'three-signs': 868_094,
  'push-and-pull': 888_909,
  'sun-venus-signs': 1_010_941,
  'Mercury-Mercury.easy': 1_106_455,
  'Venus-Venus.easy': 1_109_091,
  'Mars-Mars.easy': 1_112_369,
  'Moon-Moon.easy': 1_138_941,
  'three-warm': 1_367_774,
  'most-helpful-each': 1_819_225,
  'helper-each': 1_897_096,
  'Sun-Mercury.easy': 2_182_620,
  'Sun-Venus.easy': 2_184_660,
  'Moon-Jupiter.easy': 2_191_643,
  'Mercury-Venus.easy': 2_195_457,
  'Venus-Jupiter.easy': 2_195_548,
  'Moon-Venus.easy': 2_197_002,
  'Moon-Mercury.easy': 2_197_062,
  'Sun-Moon.easy': 2_197_661,
  'Sun-Mars.easy': 2_197_669,
  'Sun-Jupiter.easy': 2_197_916,
  'Venus-Mars.easy': 2_198_430,
  'missing-sky-each': 2_367_837,
  'missing-each': 2_417_642,
  'helpful-day-each': 2_739_562,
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
