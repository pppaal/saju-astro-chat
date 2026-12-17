// Dog: standing, side view, a Jindo-type: pricked ears, wedge muzzle, deep chest, tail curled over the back
// (the curled tail is what makes it read as a dog and not a fox or a wolf at thumbnail size).
import { band, sm, type P } from '../draw'
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const BODY: P[] = [
  [58, 254],
  [66, 240],
  [94, 230],
  [126, 218],
  [146, 202],
  [156, 190],
  [170, 150],
  [178, 136, 1],
  [196, 168],
  [210, 196],
  [226, 214],
  [250, 238],
  [286, 252],
  [360, 256],
  [436, 250],
  [466, 252],
  [484, 280],
  [486, 322],
  [474, 362],
  [466, 400],
  [470, 444],
  [484, 484],
  [446, 486, 1],
  [450, 448],
  [446, 406],
  [430, 366],
  [402, 344],
  [330, 348],
  [262, 352],
  [250, 400],
  [250, 448],
  [258, 484],
  [216, 486, 1],
  [222, 448],
  [218, 402],
  [210, 356],
  [196, 322],
  [176, 296],
  [150, 282],
  [116, 276],
  [86, 270],
  [64, 266],
]
const FAR_FRONT: P[] = [
  [216, 360],
  [198, 408],
  [186, 448],
  [178, 484],
  [146, 486, 1],
  [156, 452],
  [174, 398],
  [194, 330],
]
const FAR_HIND: P[] = [
  [432, 366],
  [418, 420],
  [410, 484],
  [380, 486, 1],
  [388, 446],
  [396, 400],
  [404, 348],
]
// tail: rises from the croup and curls forward over the back
const TAIL: P[] = [
  [458, 252],
  [476, 214],
  [468, 178],
  [440, 166],
  [414, 180],
  [414, 204],
  [432, 218],
]
const tailW = (u: number) => 6 + 13 * Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.8))

export const DOG: AnimalArt = {
  seed: 27,
  accent: [
    sm(BODY, true),
    sm(
      [
        [196, 172],
        [210, 140, 1],
        [216, 178],
        [222, 206],
        [200, 200],
      ],
      true
    ),
    sm(FAR_FRONT, true),
    sm(FAR_HIND, true),
    band(TAIL, tailW),
  ]
    .map((d) => `<path d="${d}"/>`)
    .join(''),
  ink: [
    `<path d="${sm(BODY, true)}"/>`,
    `<path d="${sm(FAR_FRONT)}" stroke-width="7"/>`,
    `<path d="${sm(FAR_HIND)}" stroke-width="7"/>`,
    `<path d="${band(TAIL, tailW)}"/>`,
    // fur flicks on the tail
    `<path d="M452 196 L466 190 M436 184 L446 174 M424 198 L430 186" stroke-width="4"/>`,
    // far ear just behind the near one, inner ear line
    `<path d="${sm([
      [196, 172],
      [210, 140, 1],
      [216, 178],
      [222, 206],
    ])}" stroke-width="7"/>`,
    `<path d="${sm([
      [168, 186],
      [176, 160],
      [188, 182],
    ])}" stroke-width="5"/>`,
    // eye, brow
    `<path d="${sm([
      [110, 236],
      [120, 228],
      [134, 228],
      [142, 234, 1],
      [128, 240],
      [110, 236, 1],
    ])}" stroke-width="6"/>`,
    `<circle cx="128" cy="234" r="5" fill="${C_DARK}" stroke="none"/>`,
    // nose, mouth
    `<path d="${sm(
      [
        [52, 248],
        [62, 240],
        [74, 244],
        [70, 256],
        [56, 258],
      ],
      true
    )}" fill="${C_DARK}" stroke-width="5"/>`,
    `<path d="${sm([
      [66, 262],
      [92, 268],
      [116, 264],
    ])}" stroke-width="5"/>`,
    // ruff at the neck, shoulder and thigh
    `<path d="${sm([
      [262, 262],
      [272, 300],
      [258, 344],
    ])}" stroke-width="6"/>`,
    `<path d="${sm([
      [456, 266],
      [436, 302],
      [440, 340],
      [430, 366],
    ])}" stroke-width="6"/>`,
    // toes
    `<path d="M232 476 L232 486 M462 476 L462 486" stroke-width="4"/>`,
  ].join(''),
}
