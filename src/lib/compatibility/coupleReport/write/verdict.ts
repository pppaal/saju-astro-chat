/** The one line under the headline that answers "And? Are we good together?" without a score. */
import type { Attraction, Everyday } from '../facts/easy'
import type { LetterTie } from '../facts/letterTies'
import type { WorkByStart } from '../text/easy'
import { fill, fillPart, joined, type Holes } from '../text/fill'
import { VERDICT_EASY, VERDICT_NO_PULL, VERDICT_PULL, VERDICT_WORK } from '../text/verdict'
import type { Bi } from '../types'

/** What "in short" found, by name. */
export interface Findings {
  pull: Attraction | null
  easy: Everyday | LetterTie['kind']
  work: Everyday | WorkByStart | null
  /** The names in it, for whoever looks after whom. */
  holes: Holes
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

export function writeVerdict({ pull, easy, work, holes }: Findings): Bi {
  const e = fillPart(VERDICT_EASY[easy], holes)
  const { en, ko } = fill(pull ? VERDICT_PULL[pull] : VERDICT_NO_PULL, { e })
  const first = { en: capital(en), ko }
  return work ? joined(first, fill(VERDICT_WORK[work])) : first
}
