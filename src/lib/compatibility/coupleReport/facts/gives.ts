/**
 * What one person can give the other: every fact that says so, the rarest first. Kind facts only,
 * and never from a tense angle.
 */
import { CHEONULGWIIN } from '../../sajuSynastryData'
import { elementOfStem, SAJU_ELEMENTS, type SajuElement } from './letters'
import { seatLetter, type PersonFacts } from './person'
import { skyElements } from './rare'
import { meeting, type Planet, type SkyElement } from './sky'

/** Giver's planet first. */
export const GIVING_MEETINGS = [
  'Jupiter>Moon',
  'Jupiter>Sun',
  'Jupiter>Venus',
  'Venus>Moon',
  'Mercury>Moon',
  'Mercury>Sun',
  'Sun>Moon',
  'Saturn>Sun',
  'Saturn>Moon',
  'Mars>Sun',
] as const
export type GivingMeeting = (typeof GIVING_MEETINGS)[number]

/** What the giver has plenty of and the other one none. Wood and metal exist in saju only. */
export type Lack = 'fire' | 'earth' | 'air' | 'water' | 'metal' | 'wood'

export type Give =
  | { kind: 'meeting'; pair: GivingMeeting; angle: 'same' | 'easy'; off: number }
  | { kind: 'lack'; from: 'sky' | 'saju'; what: Lack; count: number }
  /** The giver was born on a day of one of the two animals that help the other one. */
  | { kind: 'helper' }
  /** The giver's day letter sits in the half of the birth day that stands for the closest person. */
  | { kind: 'seat' }
  /** The giver was born on a day of the element that helps the other one most. */
  | { kind: 'helpful'; element: SajuElement }
  /** Always there: the giver's own day, one of sixty. */
  | { kind: 'day'; day: string }

/** How many of 100 people have it toward somebody. Our own count, only for sorting. */
const COMMON = {
  closeMeeting: 2,
  meeting: 8,
  seat: 10,
  lackInSky: 11,
  lackInSaju: 14,
  helper: 15,
  helpful: 17,
  day: 100,
} as const

const CLOSE = 1
const NEAR = 3

const LACK_OF_ELEMENT: Record<SajuElement, Lack> = {
  목: 'wood',
  화: 'fire',
  토: 'earth',
  금: 'metal',
  수: 'water',
}

/** Rarest first, the giver's own day last. */
export function givesOf(giver: PersonFacts, other: PersonFacts): Give[] {
  const found: { give: Give; common: number; off: number }[] = []
  const add = (give: Give, common: number, off = 9) => found.push({ give, common, off })

  for (const pair of GIVING_MEETINGS) {
    const [mine, theirs] = pair.split('>') as [Planet, Planet]
    const { kind, off } = meeting(giver.sky[mine], other.sky[theirs])
    if (kind === 'tense' || off > NEAR) continue
    add(
      { kind: 'meeting', pair, angle: kind, off },
      off <= CLOSE ? COMMON.closeMeeting : COMMON.meeting,
      off
    )
  }

  if (seatLetter(other) === giver.day.stem) add({ kind: 'seat' }, COMMON.seat)

  const [mine, theirs] = [skyElements(giver), skyElements(other)]
  if (mine && theirs) {
    for (const what of Object.keys(mine) as SkyElement[]) {
      if (theirs[what] === 0 && mine[what] >= 3) {
        add({ kind: 'lack', from: 'sky', what, count: mine[what] }, COMMON.lackInSky)
      }
    }
  }

  if (giver.timeKnown && other.timeKnown) {
    for (const element of SAJU_ELEMENTS) {
      if (other.elements[element] === 0 && giver.elements[element] >= 3) {
        const what = LACK_OF_ELEMENT[element]
        add({ kind: 'lack', from: 'saju', what, count: giver.elements[element] }, COMMON.lackInSaju)
      }
    }
    if (other.helpful && elementOfStem(giver.day.stem) === other.helpful) {
      add({ kind: 'helpful', element: other.helpful }, COMMON.helpful)
    }
  }

  if ((CHEONULGWIIN[other.day.stem] ?? []).includes(giver.day.branch)) {
    add({ kind: 'helper' }, COMMON.helper)
  }

  add({ kind: 'day', day: giver.day.stem + giver.day.branch }, COMMON.day)
  return found.sort((p, q) => p.common - q.common || p.off - q.off).map(({ give }) => give)
}
