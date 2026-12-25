/**
 * How somebody acts, by two rules of our own. No old book says it this way, so every sentence made
 * from this file says so where it tells how we know (`Why.ours`).
 */
import { BRANCH_MAIN_STEM, sibseongFor } from '../../sajuSynastryData'
import type { DayPicture } from '../types'
import type { PersonFacts } from './person'
import { elementOfSign } from './sky'

/** The five big pictures of a birth day. The other five are the small ones. */
export const BIG_PICTURES: ReadonlySet<DayPicture> = new Set([
  'tree',
  'sun',
  'mountain',
  'steel',
  'river',
])

/** first: both signs say go. waits: both say wait. sometimes: one of each. */
export type Starter = 'first' | 'waits' | 'sometimes'

/**
 * Who goes first: Mars in a fire or air sign, and a big picture as birth day. Both, one or neither.
 * Null when Mars changed signs on a birthday without a time.
 */
export function starter(person: PersonFacts): Starter | null {
  const { sign, signSure } = person.sky.Mars
  if (!signSure) return null
  const quick = ['fire', 'air'].includes(elementOfSign(sign))
  const big = BIG_PICTURES.has(person.picture)
  return quick && big ? 'first' : quick || big ? 'sometimes' : 'waits'
}

/** steady: money that comes every month. quick: money that comes in a rush. */
export type MoneyType = 'steady' | 'quick' | 'mixed' | 'shares' | 'none'
export interface MoneyHabit {
  type: MoneyType
  /**
   * True when the letters hidden inside the animals say the same as the ones on top. Only then may a
   * sentence say "only" or "neither".
   */
  allAgree: boolean
}

const STEADY = '정재'
const QUICK = '편재'
const SHARING = new Set(['비견', '겁재'])

/**
 * Money, from what every letter is to the day letter. Null without a birth time, and null when one
 * single letter says one kind and a hidden one the other: "mostly" takes more than that.
 */
export function moneyHabit(person: PersonFacts): MoneyHabit | null {
  if (!person.timeKnown) return null
  const me = person.day.stem
  const stars = person.pillars.flatMap((pillar) => {
    const animal = sibseongFor(me, BRANCH_MAIN_STEM[pillar.branch])
    return pillar === person.day ? [animal] : [sibseongFor(me, pillar.stem), animal]
  })
  const count = (star: string) => stars.filter((s) => s === star).length
  const steady = count(STEADY)
  const quick = count(QUICK)
  const sharing = stars.filter((s) => SHARING.has(s)).length
  const inside = person.hidden.flat().map((stem) => sibseongFor(me, stem))
  const hides = (star: string) => inside.includes(star)

  if (steady + quick === 0) {
    if (sharing >= 3) return { type: 'shares', allAgree: true }
    return { type: 'none', allAgree: !hides(STEADY) && !hides(QUICK) }
  }
  if (sharing >= 3 && steady + quick <= 1) return { type: 'shares', allAgree: true }
  const mainly = (type: 'steady' | 'quick', letters: number, allAgree: boolean) =>
    allAgree || letters > 1 ? { type, allAgree } : null
  if (steady > quick) return mainly('steady', steady, quick === 0 && !hides(QUICK))
  if (quick > steady) return mainly('quick', quick, steady === 0 && !hides(STEADY))
  return { type: 'mixed', allAgree: true }
}
