// Rooster: standing tall, side view. Scalloped comb and hanging wattle, hackle feathers down the neck,
// full breast, folded wing, and a fountain of sickle feathers arching back (alternating dark and second
// ink), spurred legs. The comb + sickle tail make the shape read at thumbnail size.
import { band, sm, taper, type P } from '../draw'
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const BODY: P[] = [
  [90, 172, 1],
  [114, 160],
  [130, 150],
  [156, 144],
  [190, 148],
  [212, 174],
  [226, 212],
  [252, 242],
  [300, 256],
  [348, 250],
  [374, 246],
  [386, 274],
  [380, 306],
  [366, 336],
  [338, 362],
  [300, 376],
  [250, 374],
  [206, 348],
  [180, 308],
  [166, 264],
  [156, 222],
  [138, 194],
  [120, 184],
  [104, 180, 1],
]
const COMB: P[] = [
  [124, 152],
  [126, 132],
  [140, 126],
  [148, 110],
  [164, 112],
  [172, 96],
  [188, 104],
  [196, 92],
  [210, 104],
  [208, 124],
  [196, 140],
  [180, 146],
]
const WATTLE: P[] = [
  [122, 184],
  [118, 204],
  [126, 222],
  [140, 218],
  [142, 198],
]
const SICKLES: Array<{ pts: P[]; w: number; dark: boolean }> = [
  {
    pts: [
      [368, 252],
      [384, 196],
      [420, 146],
      [470, 120],
      [520, 128],
      [550, 164],
      [558, 214],
      [550, 262],
    ],
    w: 13,
    dark: true,
  },
  {
    pts: [
      [374, 262],
      [402, 210],
      [440, 176],
      [488, 164],
      [524, 182],
      [538, 224],
      [532, 276],
    ],
    w: 12,
    dark: false,
  },
  {
    pts: [
      [380, 276],
      [412, 238],
      [454, 218],
      [494, 220],
      [516, 250],
      [514, 304],
    ],
    w: 12,
    dark: true,
  },
  {
    pts: [
      [382, 292],
      [420, 276],
      [460, 276],
      [486, 300],
      [490, 334],
    ],
    w: 11,
    dark: false,
  },
]
const WING: P[] = [
  [236, 280],
  [276, 266],
  [330, 274],
  [372, 300],
  [380, 318, 1],
  [336, 330],
  [282, 330],
  [246, 312],
]

export const ROOSTER: AnimalArt = {
  seed: 25,
  accent: [
    sm(BODY, true),
    sm(COMB, true),
    sm(WATTLE, true),
    ...SICKLES.filter((s) => !s.dark).map((s) => band(s.pts, taper.out(s.w, 0.7))),
  ]
    .map((d) => `<path d="${d}"/>`)
    .join(''),
  ink: [
    ...SICKLES.map(
      (s) =>
        `<path d="${band(s.pts, taper.out(s.w, 0.7))}"${s.dark ? ` fill="${C_DARK}"` : ''} stroke-width="6"/>`
    ),
    `<path d="${sm(BODY, true)}"/>`,
    `<path d="${sm(COMB, true)}" stroke-width="7"/>`,
    `<path d="${sm(WATTLE, true)}" stroke-width="6"/>`,
    // beak split, eye
    `<path d="M94 172 L118 170" stroke-width="4"/>`,
    `<circle cx="148" cy="166" r="6" fill="${C_DARK}" stroke="none"/>`,
    `<path d="${sm([
      [136, 158],
      [148, 152],
      [160, 158],
    ])}" stroke-width="4"/>`,
    // ear lobe, hackle feathers down the neck
    `<path d="${sm([
      [170, 186],
      [178, 200],
      [172, 210],
    ])}" stroke-width="5"/>`,
    `<path d="M196 190 L212 214 M190 214 L208 240 M186 238 L206 266 M210 196 L222 222" stroke-width="5"/>`,
    // folded wing with flight feathers
    `<path d="${sm(WING, true)}" stroke-width="7"/>`,
    `<path d="${sm([
      [262, 300],
      [306, 304],
      [348, 314],
    ])}" stroke-width="4"/>`,
    `<path d="${sm([
      [276, 318],
      [314, 320],
      [348, 324],
    ])}" stroke-width="4"/>`,
    // legs: near and far, toes, spur
    `<path d="M286 374 L282 436 L278 476 M322 370 L326 434 L330 474" stroke-width="8"/>`,
    `<path d="M278 476 L246 486 M278 476 L268 490 M278 476 L300 486 M330 474 L300 484 M330 474 L326 490 M330 474 L354 482" stroke-width="6"/>`,
    `<path d="M281 446 L296 452 M326 444 L340 448" stroke-width="5"/>`,
    `<path d="M280 410 L288 412 M282 424 L290 426" stroke-width="3"/>`,
  ].join(''),
}
