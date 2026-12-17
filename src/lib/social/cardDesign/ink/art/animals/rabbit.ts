// Rabbit: crouched, side view, hare-like. Long ears laid back, big hind leg folded under with the long
// foot flat on the ground, straight forelegs, a small tail. Lean, wild proportions, not a round bunny.
import { sm, type P } from '../draw'
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const BODY: P[] = [
  [100, 266],
  [106, 250],
  [126, 234],
  [150, 222],
  [176, 214],
  [186, 210],
  [200, 172],
  [228, 124],
  [258, 92, 1],
  [264, 116],
  [246, 162],
  [226, 210],
  [228, 226],
  [250, 244],
  [300, 256],
  [370, 268],
  [430, 294],
  [472, 334],
  [490, 384],
  [484, 428],
  [468, 452],
  [450, 470],
  [436, 480],
  [330, 484],
  [322, 474, 1],
  [348, 466],
  [380, 452],
  [340, 440],
  [290, 434],
  [264, 436],
  [260, 470],
  [266, 484],
  [226, 486, 1],
  [228, 466],
  [224, 430],
  [216, 388],
  [204, 348],
  [186, 316],
  [164, 300],
  [140, 292],
  [118, 284],
  [104, 276],
]
const FAR_EAR: P[] = [
  [206, 208],
  [234, 150],
  [276, 106, 1],
  [282, 126],
  [258, 174],
  [236, 216],
]
const TAIL: P[] = [
  [484, 380],
  [500, 372],
  [514, 384],
  [510, 404],
  [492, 408],
]

export const RABBIT: AnimalArt = {
  seed: 9,
  accent: [sm(BODY, true), sm(FAR_EAR, true), sm(TAIL, true)]
    .map((d) => `<path d="${d}"/>`)
    .join(''),
  ink: [
    `<path d="${sm(FAR_EAR)}" stroke-width="7"/>`,
    `<path d="${sm(BODY, true)}"/>`,
    `<path d="${sm(TAIL, true)}" stroke-width="6"/>`,
    // inner ear
    `<path d="${sm([
      [206, 196],
      [226, 150],
      [252, 112],
    ])}" stroke-width="4"/>`,
    // eye: large and set on the side of the head, as a hare's is
    `<path d="${sm([
      [148, 248],
      [158, 238],
      [174, 238],
      [182, 246, 1],
      [168, 256],
      [148, 252, 1],
    ])}" stroke-width="6"/>`,
    `<circle cx="166" cy="246" r="6" fill="${C_DARK}" stroke="none"/>`,
    // nose, split lip, whiskers
    `<path d="${sm([
      [100, 258],
      [108, 254],
      [112, 262],
    ])}" stroke-width="5"/>`,
    `<path d="${sm([
      [106, 266],
      [112, 276],
      [124, 280],
    ])}" stroke-width="4"/>`,
    `<path d="M114 266 L56 252 M116 272 L58 280 M120 278 L72 304" stroke-width="3.5"/>`,
    // cheek, haunch, foreleg
    `<path d="${sm([
      [196, 248],
      [204, 272],
      [196, 296],
    ])}" stroke-width="5"/>`,
    `<path d="${sm([
      [372, 450],
      [350, 410],
      [366, 364],
      [414, 346],
      [458, 364],
      [474, 404],
    ])}" stroke-width="6"/>`,
    `<path d="${sm([
      [244, 440],
      [242, 466],
    ])}" stroke-width="5"/>`,
  ].join(''),
}
