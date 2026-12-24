/**
 * What a sign is like for one planet. Every planet has its own words, so a person with two planets
 * in one sign never reads the same thing twice, and the words fit what stands above them.
 */
import type { Sign } from '../facts/sky'
import type { PersonFacts } from '../facts/person'
import type { Row } from '../text/fill'
import { MARS_GLOSS, MERCURY_GLOSS, SIGN_GLOSS } from '../text/why'
import type { Bi } from '../types'

const GLOSS_OF: Readonly<Record<'Mercury' | 'Venus' | 'Mars', Readonly<Record<Sign, Row>>>> = {
  Mercury: MERCURY_GLOSS,
  Venus: SIGN_GLOSS,
  Mars: MARS_GLOSS,
}

/** ", which hates to wait" */
export function signLike({ sky }: PersonFacts, planet: keyof typeof GLOSS_OF): Bi {
  const [en, ko] = GLOSS_OF[planet][sky[planet].sign]
  return { en: `, which ${en}`, ko }
}
