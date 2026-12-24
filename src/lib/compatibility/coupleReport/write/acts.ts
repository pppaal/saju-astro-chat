/**
 * Who acts while the other one hesitates. Several parts of a report show that, each from another
 * fact, so this is the one place that keeps them from saying opposite things.
 */
import type { RareFact } from '../facts/rare'
import { LOOKS_OUT } from '../text/decides'
import type { Who } from '../types'
import { otherOf, type Couple } from './couple'

/** In the Sun and Mars headlines the one with Mars does it while the other one still talks. */
export const actorOfFact = (fact: RareFact): Who | null =>
  fact.id.startsWith('Sun-Mars') ? fact.b : null

/** The one who acts first in "Who decides", or null when the scene doesn't show one. */
export function moverOf({ decides }: Couple): Who | null {
  if (decides.mover === 'A' || decides.mover === 'onlyA') return decides.A
  return decides.mover === 'B' ? decides.B : null
}

/** True when a scene in which `actor` acts fits next to "Who decides". */
export function fitsDecides(couple: Couple, actor: Who | null): boolean {
  if (actor === null) return true
  if (couple.decides.mover === 'both' || couple.decides.mover === 'nobody') return false
  return moverOf(couple) !== otherOf(actor)
}

/** True when "Who decides" shows this one asking what the other one wants, or seeing it. */
export function looksOut({ decides }: Couple, who: Who): boolean {
  const shown = LOOKS_OUT[decides.key]
  return shown === 'both' || (shown !== undefined && decides[shown] === who)
}

/** True when the report already shows it the other way round: `actors` are all it has shown so far. */
export const againstOthers = (actors: readonly Who[], actor: Who | null): boolean =>
  actor !== null && actors.includes(otherOf(actor))

const QUOTE = /[“‘]([^”’]+)[”’]/g
const plain = (text: string) => text.toLowerCase().replace(/[.,?!]+$/, '')

/** Everything in quotation marks, to find a sentence that two parts would both put into a mouth. */
export const quotesIn = (text: string) => [...text.matchAll(QUOTE)].map(([, quote]) => plain(quote))
