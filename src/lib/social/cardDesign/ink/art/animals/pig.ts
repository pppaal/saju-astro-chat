// Pig: standing, side view. Long barrel body with a slight arch, wedge head ending in a flat snout disc,
// ear tipped forward, jowl, short legs on split trotters, a tight curl of tail. A farm pig, not a pink ball.
import { sm, type P } from '../draw'
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const BODY: P[] = [
  [62, 282, 1],
  [86, 270],
  [118, 250],
  [150, 228],
  [166, 222],
  [204, 212],
  [236, 204],
  [300, 194],
  [380, 194],
  [442, 204],
  [486, 232],
  [506, 282],
  [504, 334],
  [490, 370],
  [478, 402],
  [480, 450],
  [484, 486],
  [450, 488, 1],
  [452, 446],
  [446, 410],
  [428, 388],
  [360, 394],
  [282, 396],
  [244, 390],
  [238, 430],
  [240, 486],
  [206, 488, 1],
  [208, 434],
  [204, 398],
  [184, 372],
  [154, 354],
  [122, 338],
  [98, 326],
  [78, 318],
  [62, 314, 1],
]
const EAR: P[] = [
  [160, 224],
  [150, 196],
  [144, 170, 1],
  [174, 180],
  [196, 198],
  [206, 214],
]
const FAR_FRONT: P[] = [
  [200, 396],
  [192, 440],
  [188, 486],
  [162, 488, 1],
  [166, 440],
  [176, 392],
]
const FAR_HIND: P[] = [
  [432, 392],
  [426, 440],
  [424, 486],
  [398, 488, 1],
  [402, 440],
  [404, 396],
]

export const PIG: AnimalArt = {
  seed: 29,
  accent: [sm(BODY, true), sm(EAR, true), sm(FAR_FRONT, true), sm(FAR_HIND, true)]
    .map((d) => `<path d="${d}"/>`)
    .join(''),
  ink: [
    `<path d="${sm(BODY, true)}"/>`,
    `<path d="${sm(FAR_FRONT)}" stroke-width="7"/>`,
    `<path d="${sm(FAR_HIND)}" stroke-width="7"/>`,
    `<path d="${sm(EAR)}"/>`,
    `<path d="${sm([
      [160, 210],
      [156, 192],
      [162, 184],
    ])}" stroke-width="4"/>`,
    // snout disc and nostrils
    `<path d="${sm(
      [
        [62, 280],
        [52, 288],
        [50, 300],
        [54, 312],
        [64, 316],
        [70, 300],
      ],
      true
    )}" stroke-width="7"/>`,
    `<circle cx="57" cy="292" r="3.5" fill="${C_DARK}" stroke="none"/><circle cx="58" cy="306" r="3.5" fill="${C_DARK}" stroke="none"/>`,
    // eye, small under a heavy brow
    `<path d="${sm([
      [126, 260],
      [134, 254],
      [146, 255],
      [150, 260, 1],
      [138, 264],
      [126, 260, 1],
    ])}" stroke-width="5"/>`,
    `<circle cx="139" cy="259" r="4.5" fill="${C_DARK}" stroke="none"/>`,
    `<path d="${sm([
      [122, 250],
      [138, 244],
      [154, 248],
    ])}" stroke-width="5"/>`,
    // mouth + jowl
    `<path d="${sm([
      [74, 316],
      [96, 318],
      [112, 312],
    ])}" stroke-width="5"/>`,
    `<path d="${sm([
      [178, 262],
      [194, 300],
      [186, 344],
    ])}" stroke-width="6"/>`,
    // bristles along the back, belly line, haunch
    `<path d="M262 202 L258 190 M300 196 L298 184 M340 194 L340 182" stroke-width="4"/>`,
    `<path d="${sm([
      [290, 372],
      [340, 380],
      [392, 374],
    ])}" stroke-width="5"/>`,
    `<path d="${sm([
      [452, 218],
      [438, 268],
      [442, 320],
      [432, 360],
    ])}" stroke-width="6"/>`,
    // split trotters
    `<path d="M222 476 L222 488 M466 476 L466 488 M176 478 L176 488 M412 478 L412 488" stroke-width="4"/>`,
    // tail: a tight curl
    `<path d="${sm([
      [500, 258],
      [524, 250],
      [534, 232],
      [522, 220],
      [510, 230],
      [518, 244],
      [538, 246],
      [550, 236],
    ])}" stroke-width="7"/>`,
  ].join(''),
}
