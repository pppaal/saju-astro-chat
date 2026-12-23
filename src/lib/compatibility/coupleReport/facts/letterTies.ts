/** How the two day letters stand to each other: the old part of saju that every pair has. */
import { STEM_CHUNG, STEM_HAP } from '../../sajuSynastryData'
import type { Who } from '../types'
import { elementOfStem, FEEDS, holds } from './letters'
import type { PersonFacts } from './person'

export type LetterTie =
  /** One of the five classic matches. */
  | { kind: 'match' }
  /** One of the four pairs that push. */
  | { kind: 'push' }
  | { kind: 'same' }
  /** Two letters of the same element. */
  | { kind: 'family' }
  | { kind: 'feeds'; from: Who }
  | { kind: 'holds'; from: Who }

export function letterTie(a: PersonFacts, b: PersonFacts): LetterTie {
  const [x, y] = [a.day.stem, b.day.stem]
  if (x === y) return { kind: 'same' }
  if (STEM_HAP[x]?.other === y) return { kind: 'match' }
  if (STEM_CHUNG[x] === y) return { kind: 'push' }
  const [e, f] = [elementOfStem(x), elementOfStem(y)]
  if (e === f) return { kind: 'family' }
  if (FEEDS[e] === f) return { kind: 'feeds', from: 0 }
  if (FEEDS[f] === e) return { kind: 'feeds', from: 1 }
  return { kind: 'holds', from: holds(e, f) ? 0 : 1 }
}
