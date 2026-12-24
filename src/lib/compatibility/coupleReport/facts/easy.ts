/**
 * What comes easy to two people and what takes work, from the kinds of their signs. That fire and air
 * get along, earth and water too, and the other four mixes don't, is an old rule.
 */
import type { PersonFacts } from './person'
import { elementOfSign, SIGNS, type SkyElement } from './sky'

/** Talking, showing you care, arguing. In this order when two of them are equally good. */
export const EVERYDAY = ['Mercury', 'Venus', 'Mars'] as const
export type Everyday = (typeof EVERYDAY)[number]

/** From the easiest to the hardest. `square`: three signs apart. */
export type MixKind = 'sign' | 'element' | 'friendly' | 'clash' | 'square'

/** The two kinds of signs, always in the order fire, earth, air, water. */
export type Pairing =
  | 'fire+fire'
  | 'earth+earth'
  | 'air+air'
  | 'water+water'
  | 'fire+air'
  | 'earth+water'
  | 'fire+earth'
  | 'fire+water'
  | 'earth+air'
  | 'air+water'

export interface Mix {
  planet: Everyday
  kind: MixKind
  pairing: Pairing
  elements: readonly [SkyElement, SkyElement]
}

const ORDER: readonly SkyElement[] = ['fire', 'earth', 'air', 'water']
const FRIENDLY: ReadonlySet<Pairing> = new Set(['fire+air', 'earth+water'])

/** Null when the planet changed signs on one of the two birthdays and the time is missing. */
export function mixOf(planet: Everyday, a: PersonFacts, b: PersonFacts): Mix | null {
  const [mine, theirs] = [a.sky[planet], b.sky[planet]]
  if (!mine.signSure || !theirs.signSure) return null
  const elements = [elementOfSign(mine.sign), elementOfSign(theirs.sign)] as const
  const pairing = [...elements]
    .sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y))
    .join('+') as Pairing
  const steps = Math.abs(SIGNS.indexOf(mine.sign) - SIGNS.indexOf(theirs.sign))
  const kind: MixKind =
    steps === 0
      ? 'sign'
      : elements[0] === elements[1]
        ? 'element'
        : FRIENDLY.has(pairing)
          ? 'friendly'
          : steps === 3 || steps === 9
            ? 'square'
            : 'clash'
  return { planet, kind, pairing, elements }
}

const EASE: Readonly<Record<MixKind, number>> = {
  sign: 0,
  element: 1,
  friendly: 2,
  clash: 3,
  square: 4,
}
const isEasy = ({ kind }: Mix) => EASE[kind] < 3

/** The easiest and the hardest of these planets. They are never the same one. */
export function easiestAndHardest(
  planets: readonly Everyday[],
  a: PersonFacts,
  b: PersonFacts
): { easy: Mix | null; work: Mix | null } {
  const mixes = planets.map((planet) => mixOf(planet, a, b)).filter((mix) => mix !== null)
  const [easy = null] = mixes.filter(isEasy).sort((p, q) => EASE[p.kind] - EASE[q.kind])
  const [work = null] = mixes
    .filter((mix) => !isEasy(mix))
    .sort((p, q) => EASE[q.kind] - EASE[p.kind])
  return { easy, work }
}
