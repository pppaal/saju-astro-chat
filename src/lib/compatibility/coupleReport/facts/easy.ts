/**
 * What pulls two people together, what comes easy and what takes work, from the kinds of their signs.
 * That fire and air get along, earth and water too, and the other four mixes don't, is an old rule.
 */
import type { PersonFacts } from './person'
import { elementOfSign, SIGNS, type SkyElement } from './sky'

/** Talking, showing you care, arguing. In this order when two of them are equally good. */
export const EVERYDAY = ['Mercury', 'Venus', 'Mars'] as const
export type Everyday = (typeof EVERYDAY)[number]

/**
 * From the easiest to the hardest. `square`: three signs apart. `opposite`: six signs apart. Fire
 * faces air there and earth faces water, so one rule calls it easy and another one hard. We say
 * neither.
 */
export type MixKind = 'sign' | 'element' | 'friendly' | 'opposite' | 'clash' | 'square'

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
const pairingOf = (x: SkyElement, y: SkyElement) =>
  [x, y].sort((p, q) => ORDER.indexOf(p) - ORDER.indexOf(q)).join('+') as Pairing

/** Null when the planet changed signs on one of the two birthdays and the time is missing. */
export function mixOf(planet: Everyday, a: PersonFacts, b: PersonFacts): Mix | null {
  const [mine, theirs] = [a.sky[planet], b.sky[planet]]
  if (!mine.signSure || !theirs.signSure) return null
  const elements = [elementOfSign(mine.sign), elementOfSign(theirs.sign)] as const
  const pairing = pairingOf(...elements)
  const steps = Math.abs(SIGNS.indexOf(mine.sign) - SIGNS.indexOf(theirs.sign))
  const kind: MixKind =
    steps === 0
      ? 'sign'
      : elements[0] === elements[1]
        ? 'element'
        : steps === 6
          ? 'opposite'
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
  opposite: 3,
  clash: 4,
  square: 5,
}
const isEasy = ({ kind }: Mix) => EASE[kind] < EASE.opposite
const isWork = ({ kind }: Mix) => EASE[kind] > EASE.opposite

/** The easiest and the hardest of these planets. They are never the same one. */
export function easiestAndHardest(
  planets: readonly Everyday[],
  a: PersonFacts,
  b: PersonFacts
): { easy: Mix | null; work: Mix | null } {
  const mixes = planets.map((planet) => mixOf(planet, a, b)).filter((mix) => mix !== null)
  const [easy = null] = mixes.filter(isEasy).sort((p, q) => EASE[p.kind] - EASE[q.kind])
  const [work = null] = mixes.filter(isWork).sort((p, q) => EASE[q.kind] - EASE[p.kind])
  return { easy, work }
}

/** both: both ways round. one: only the Mars of `from` fits. slow: neither. */
export type Attraction = 'both' | 'one' | 'slow'

/**
 * Venus of the one against Mars of the other, both ways round. Null when one of the four signs is
 * not sure.
 */
export function attractionOf(
  a: PersonFacts,
  b: PersonFacts
): { kind: Attraction; from: 0 | 1 } | null {
  if (![a, b].every(({ sky }) => sky.Venus.signSure && sky.Mars.signSure)) return null
  const fits = (mars: PersonFacts, venus: PersonFacts) => {
    const [x, y] = [elementOfSign(mars.sky.Mars.sign), elementOfSign(venus.sky.Venus.sign)]
    return x === y || FRIENDLY.has(pairingOf(x, y))
  }
  const [mine, theirs] = [fits(a, b), fits(b, a)]
  return { kind: mine && theirs ? 'both' : mine || theirs ? 'one' : 'slow', from: mine ? 0 : 1 }
}
