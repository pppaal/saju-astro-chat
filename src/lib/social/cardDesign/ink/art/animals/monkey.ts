// Monkey: a macaque sitting on its haunches, side view. Hunched back, heavy brow over a jutting muzzle,
// knee drawn up with the long arm resting over it and the hand hanging, long tail curling on the ground.
import { band, sm, taper, type P } from '../draw'
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const BODY: P[] = [
  [120, 236],
  [124, 216],
  [142, 202],
  [144, 186, 1],
  [162, 162],
  [194, 146],
  [230, 152],
  [250, 178],
  [254, 206],
  [292, 234],
  [338, 270],
  [374, 322],
  [390, 384],
  [384, 436],
  [364, 470],
  [330, 482],
  [262, 482],
  [236, 480],
  [176, 484],
  [168, 474, 1],
  [192, 468],
  [200, 440],
  [196, 404],
  [206, 380],
  [210, 352],
  [204, 318],
  [194, 292],
  [182, 272],
  [164, 262],
  [144, 258],
  [126, 250],
]
const TAIL: P[] = [
  [370, 462],
  [420, 478],
  [478, 474],
  [516, 444],
  [528, 398],
  [512, 362],
  [488, 360],
  [482, 382],
  [496, 394],
]

export const MONKEY: AnimalArt = {
  seed: 23,
  accent: [sm(BODY, true), band(TAIL, taper.even(8))].map((d) => `<path d="${d}"/>`).join(''),
  ink: [
    `<path d="${sm(BODY, true)}"/>`,
    `<path d="${band(TAIL, taper.even(8))}" stroke-width="7"/>`,
    // face patch: the bare face set back under the brow ridge
    `<path d="${sm([
      [170, 166],
      [186, 196],
      [188, 230],
      [176, 258],
    ])}" stroke-width="5"/>`,
    `<path d="${sm([
      [142, 192],
      [158, 186],
      [176, 190],
    ])}" stroke-width="6"/>`,
    // eye, nostril, mouth
    `<path d="${sm([
      [148, 204],
      [156, 198],
      [166, 200],
      [170, 206, 1],
      [160, 210],
      [148, 206, 1],
    ])}" stroke-width="5"/>`,
    `<circle cx="160" cy="204" r="4.5" fill="${C_DARK}" stroke="none"/>`,
    `<circle cx="128" cy="226" r="3.5" fill="${C_DARK}" stroke="none"/>`,
    `<path d="${sm([
      [124, 244],
      [138, 248],
      [152, 246],
    ])}" stroke-width="4"/>`,
    // ear
    `<path d="${sm([
      [214, 188],
      [228, 180],
      [234, 196],
      [222, 208],
    ])}" stroke-width="6"/>`,
    // arm: shoulder, elbow resting on the knee, forearm down to the hand
    `<path d="${sm([
      [226, 248],
      [248, 296],
      [250, 340],
      [234, 372],
      [214, 394],
      [206, 420],
      [208, 440],
    ])}" stroke-width="7"/>`,
    `<path d="${sm([
      [208, 440],
      [218, 446],
      [222, 436],
    ])}" stroke-width="5"/>`,
    // thigh drawn up to the knee, shin
    `<path d="${sm([
      [210, 380],
      [256, 374],
      [310, 392],
      [350, 424],
    ])}" stroke-width="6"/>`,
    `<path d="${sm([
      [230, 410],
      [234, 446],
      [232, 472],
    ])}" stroke-width="5"/>`,
    // fingers and toes
    `<path d="M186 476 L188 484 M202 476 L204 484" stroke-width="4"/>`,
    // fur on the back
    `<path d="M300 252 L312 246 M330 276 L342 272 M352 306 L364 304" stroke-width="4"/>`,
  ].join(''),
}
