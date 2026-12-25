/**
 * What a sign is like for one planet. Every planet has its own words, so a person with two planets
 * in one sign never reads the same thing twice, and the words fit what stands above them.
 */
import type { Sign } from '../facts/sky'
import { starter } from '../facts/habits'
import type { PersonFacts } from '../facts/person'
import type { Row } from '../text/fill'
import { MARS_GLOSS, MERCURY_GLOSS, SIGN_GLOSS } from '../text/why'
import type { Bi, Who } from '../types'
import type { Couple } from './couple'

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

/**
 * Somebody about whom the page says so: by Aries in the cards of a couple (Venus) or in the argument
 * (Mars), or because both of them go first. No other part shows that person slow without a word that
 * joins the two.
 */
export function hatesToWait({ people, form }: Couple, who: Who): boolean {
  const { Mars, Venus } = people[who].sky
  const said = form === 'couple' ? [Mars, Venus] : [Mars]
  if (said.some(({ sign, signSure }) => signSure && sign === 'Aries')) return true
  return people.every((person) => starter(person) === 'first')
}
