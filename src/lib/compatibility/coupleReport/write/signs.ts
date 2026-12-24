/** What the sign of a planet is like, in the words of SIGN_GLOSS, and only once for each person. */
import { bi } from '../text/fill'
import { SIGN_AGAIN, SIGN_GLOSS, SIGN_ONCE_MORE } from '../text/why'
import type { Bi, Who } from '../types'
import type { Couple } from './couple'

/** In the order of the page: what wins somebody over, the phones, the argument. */
const ORDER = ['Venus', 'Mercury', 'Mars'] as const

/**
 * ", which hates to wait", or shorter when an earlier part of the report has just said that of the
 * same person.
 */
export function signLike(couple: Couple, who: Who, planet: (typeof ORDER)[number]): Bi {
  const { sky } = couple.people[who]
  const { sign } = sky[planet]
  const hasCards = couple.form === 'couple' && !couple.under18
  const told = ORDER.slice(0, ORDER.indexOf(planet)).filter(
    (earlier) =>
      sky[earlier].signSure && sky[earlier].sign === sign && (earlier !== 'Venus' || hasCards)
  )
  if (told.length) return bi(told.length === 1 ? SIGN_AGAIN[sign] : SIGN_ONCE_MORE)
  const [en, ko] = SIGN_GLOSS[sign]
  return { en: `, which ${en}`, ko }
}
