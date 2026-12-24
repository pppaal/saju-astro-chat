/**
 * How two of the five elements act on each other: the whole reason behind the ten roles, in pictures
 * anybody knows. A month or a year is one element, the reader's birth day is another.
 */
import type { Bi } from '../types'
import { b, ELEMENT, type ElementId } from '../words'

/** Start of a sentence in English; in Korean the half that ends in "so". */
const ACTS: Readonly<Record<string, Bi>> = {
  'wood fire': b('Wood feeds fire', '나무는 불을 살리니까'),
  'fire earth': b('Fire leaves earth behind', '불이 타면 흙이 남으니까'),
  'earth metal': b('Metal comes out of earth', '쇠는 흙에서 나오니까'),
  'metal water': b('Water collects on metal', '쇠에는 물이 맺히니까'),
  'water wood': b('Water makes wood grow', '물은 나무를 키우니까'),
  'wood earth': b('Roots push into earth', '나무뿌리는 흙을 파고드니까'),
  'earth water': b('Earth stops water', '흙은 물을 막으니까'),
  'water fire': b('Water puts out fire', '물은 불을 끄니까'),
  'fire metal': b('Fire melts metal', '불은 쇠를 녹이니까'),
  'metal wood': b('Metal cuts wood', '쇠는 나무를 자르니까'),
}
const ALIKE = b('The two are alike', '둘이 같으니까')

export const elementAct = (one: ElementId, two: ElementId): Bi =>
  one === two ? ALIKE : (ACTS[`${one} ${two}`] ?? ACTS[`${two} ${one}`])

/** "an earth", "a metal". */
export const anElement = (e: ElementId): Bi =>
  b(`${e === 'earth' ? 'an' : 'a'} ${ELEMENT[e].en}`, ELEMENT[e].ko)

/** The element that yours holds in check: old books read it as money. */
export const MONEY_OF: Readonly<Record<ElementId, ElementId>> = {
  wood: 'earth',
  fire: 'metal',
  earth: 'water',
  metal: 'wood',
  water: 'fire',
}
