// Ox: standing, side view, head carried low. Heavy shoulder hump, deep chest with dewlap, short sturdy
// legs with cloven hooves, horns sweeping up and forward (the Korean hanu), tufted tail hanging.
import { band, sm, taper, type P } from '../draw'
import { C_DARK, C_PAPER } from '../svg'
import type { AnimalArt } from './types'

const BODY: P[] = [
  [60, 316],
  [64, 292],
  [80, 266],
  [104, 240],
  [136, 220],
  [170, 212],
  [204, 204],
  [240, 184],
  [276, 190],
  [330, 200],
  [390, 202],
  [440, 192],
  [478, 198],
  [500, 222],
  [506, 282],
  [500, 340],
  [486, 384],
  [488, 440],
  [494, 486],
  [458, 488, 1],
  [460, 446],
  [456, 398],
  [442, 362],
  [414, 360],
  [350, 376],
  [282, 378],
  [250, 370],
  [244, 414],
  [242, 456],
  [246, 486],
  [208, 488, 1],
  [212, 456],
  [208, 412],
  [202, 376],
  [184, 356],
  [158, 344],
  [130, 340],
  [102, 342],
  [78, 338],
  [64, 330],
]
const FAR_FRONT: P[] = [
  [198, 374],
  [184, 420],
  [178, 458],
  [176, 486],
  [208, 488, 1],
]
const FAR_HIND: P[] = [
  [414, 362],
  [420, 410],
  [418, 452],
  [420, 486],
  [452, 488, 1],
]
const HORN_NEAR: P[] = [
  [154, 222],
  [128, 202],
  [118, 172],
  [128, 148],
  [146, 132],
]
const HORN_FAR: P[] = [
  [180, 212],
  [196, 186],
  [194, 160],
  [180, 142],
]
const TAIL: P[] = [
  [494, 214],
  [514, 256],
  [520, 320],
  [516, 384],
  [512, 420],
]

export const OX: AnimalArt = {
  seed: 6,
  accent: [
    sm(BODY, true),
    sm([...FAR_FRONT, [212, 380]], true),
    sm([...FAR_HIND, [450, 380]], true),
  ]
    .map((d) => `<path d="${d}"/>`)
    .join(''),
  ink: [
    `<path d="${sm(BODY, true)}"/>`,
    `<path d="${sm(FAR_FRONT)}" stroke-width="7"/>`,
    `<path d="${sm(FAR_HIND)}" stroke-width="7"/>`,
    // horns: tapered, the near one in front of the forehead
    `<path d="${band(HORN_NEAR, taper.out(15, 0.8))}" fill="${C_PAPER}"/>`,
    `<path d="${band(HORN_FAR, taper.out(12, 0.8))}" stroke-width="7"/>`,
    // ear held out sideways, under the horn
    `<path d="${sm([
      [188, 238],
      [212, 240],
      [240, 262, 1],
      [210, 258],
      [190, 250],
    ])}" stroke-width="7"/>`,
    // eye under a heavy lid
    `<path d="${sm([
      [114, 254],
      [124, 246],
      [138, 246],
      [146, 252, 1],
      [132, 258],
      [114, 254, 1],
    ])}" stroke-width="6"/>`,
    `<circle cx="131" cy="252" r="5" fill="${C_DARK}" stroke="none"/>`,
    `<path d="${sm([
      [110, 242],
      [126, 236],
      [146, 240],
    ])}" stroke-width="5"/>`,
    // nostril, mouth
    `<path d="${sm([
      [74, 302],
      [70, 292],
      [80, 288],
      [86, 296],
    ])}" stroke-width="6"/>`,
    `<path d="${sm([
      [64, 324],
      [82, 330],
      [100, 328],
    ])}" stroke-width="5"/>`,
    // dewlap folds + shoulder + flank
    `<path d="${sm([
      [232, 196],
      [250, 250],
      [248, 304],
      [236, 352],
    ])}" stroke-width="6"/>`,
    `<path d="${sm([
      [446, 200],
      [438, 250],
      [444, 300],
      [458, 340],
    ])}" stroke-width="6"/>`,
    `<path d="${sm([
      [300, 330],
      [340, 340],
      [384, 334],
    ])}" stroke-width="5"/>`,
    // cloven hooves
    `<path d="M226 476 L228 488 M474 476 L476 488 M192 476 L192 488 M436 476 L436 488" stroke-width="5"/>`,
    `<path d="M210 474 L244 474 M460 474 L492 474" stroke-width="5"/>`,
    // tail with a tuft
    `<path d="${sm(TAIL)}" stroke-width="7"/>`,
    `<path d="${band(
      [
        [512, 404],
        [510, 430],
        [512, 458],
      ],
      (u) => 4 + 10 * Math.sin(Math.PI * Math.min(1, u * 1.1))
    )}" fill="${C_DARK}" stroke-width="5"/>`,
  ].join(''),
}
