// The 12 zodiac animals: original hand-authored line drawings on a 600x600 canvas, all facing left.
// Style: one pen weight with round caps, a flat second-ink silhouette printed off-register underneath, and
// a hand tremor baked into the line once per process (art/jitter.ts). Side or three-quarter body poses;
// the two recent year animals (Horse 2026, Goat 2027) keep their portrait busts.
// Only one animal is ever drawn per post (brand rule: no two-animal comparisons).
import { flattenPath } from './jitter'
import { plate, type Inks } from './svg'
import type { Element } from '../tokens'
import type { AnimalArt } from './animals/types'
import { RAT } from './animals/rat'
import { OX } from './animals/ox'
import { TIGER } from './animals/tiger'
import { RABBIT } from './animals/rabbit'
import { DRAGON } from './animals/dragon'
import { SNAKE } from './animals/snake'
import { HORSE } from './animals/horse'
import { GOAT } from './animals/goat'
import { MONKEY } from './animals/monkey'
import { ROOSTER } from './animals/rooster'
import { DOG } from './animals/dog'
import { PIG } from './animals/pig'

export type Animal =
  | 'rat'
  | 'ox'
  | 'tiger'
  | 'rabbit'
  | 'dragon'
  | 'snake'
  | 'horse'
  | 'goat'
  | 'monkey'
  | 'rooster'
  | 'dog'
  | 'pig'
export const ANIMALS: Animal[] = [
  'rat',
  'ox',
  'tiger',
  'rabbit',
  'dragon',
  'snake',
  'horse',
  'goat',
  'monkey',
  'rooster',
  'dog',
  'pig',
]
/** Each branch's own element (子 Water, 丑 Earth, 寅 Wood …): the default second-ink colour. */
export const ANIMAL_ELEMENT: Record<Animal, Element> = {
  rat: 'water',
  ox: 'earth',
  tiger: 'wood',
  rabbit: 'wood',
  dragon: 'earth',
  snake: 'fire',
  horse: 'fire',
  goat: 'earth',
  monkey: 'metal',
  rooster: 'metal',
  dog: 'earth',
  pig: 'water',
}
export const ANIMAL_LABEL: Record<Animal, string> = {
  rat: 'Rat',
  ox: 'Ox',
  tiger: 'Tiger',
  rabbit: 'Rabbit',
  dragon: 'Dragon',
  snake: 'Snake',
  horse: 'Horse',
  goat: 'Goat',
  monkey: 'Monkey',
  rooster: 'Rooster',
  dog: 'Dog',
  pig: 'Pig',
}

const ART: Record<Animal, AnimalArt> = {
  rat: RAT,
  ox: OX,
  tiger: TIGER,
  rabbit: RABBIT,
  dragon: DRAGON,
  snake: SNAKE,
  horse: HORSE,
  goat: GOAT,
  monkey: MONKEY,
  rooster: ROOSTER,
  dog: DOG,
  pig: PIG,
}
/** The busts keep the authored 600 canvas (they are cut off at its bottom edge on purpose). Every other
 * animal gets a square frame fitted to its own outline, so all of them sit centred and at a similar size. */
const FIXED_FRAME = new Set<Animal>(['horse', 'goat'])
const STROKE = 9

const frames = new Map<Animal, string>()
/** Square viewBox centred on the drawing's outline, with a small margin. Computed once per process. */
function frameOf(animal: Animal): string {
  const hit = frames.get(animal)
  if (hit) return hit
  let vb = '0 0 600 600'
  if (!FIXED_FRAME.has(animal)) {
    const a = ART[animal]
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity
    const take = (markup: string, dx: number, dy: number) => {
      for (const m of markup.matchAll(/\sd="([^"]+)"/g)) {
        for (const s of flattenPath(m[1], 6))
          for (const [x, y] of s.pts) {
            x0 = Math.min(x0, x + dx)
            x1 = Math.max(x1, x + dx)
            y0 = Math.min(y0, y + dy)
            y1 = Math.max(y1, y + dy)
          }
      }
    }
    take(a.ink, 0, 0)
    take(a.accent, 9, 7) // the off-register second ink (art/svg.ts REGISTER)
    const pad = STROKE / 2 + 34
    const size = Math.max(x1 - x0, y1 - y0) + pad * 2
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2
    const r = (v: number) => Math.round(v)
    vb = `${r(cx - size / 2)} ${r(cy - size / 2)} ${r(size)} ${r(size)}`
  }
  frames.set(animal, vb)
  return vb
}

/** One animal as a self-contained SVG string (600x600 nominal size, square). */
export function animalSvg(animal: Animal, inks: Inks): string {
  const a = ART[animal]
  return plate({
    w: 600,
    h: 600,
    accent: a.accent,
    ink: a.ink,
    inks,
    stroke: STROKE,
    seed: a.seed,
    viewBox: frameOf(animal),
  })
}
