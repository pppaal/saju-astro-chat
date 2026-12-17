// Tiger: walking, side view. Long low body, shoulder blade up, head carried below the shoulder line,
// heavy legs, long tail; brush-stroke stripes over back, legs, face and tail. At thumbnail size the
// stripes + long tail on a big-cat body say "tiger" (the old head-only drawing read as a house cat).
import { band, sm, taper, wedge, type P } from '../draw'
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const dk = (d: string) => `<path d="${d}" fill="${C_DARK}" stroke="none"/>`
// the head is drawn in its own frame, then lowered and enlarged a little (carried low, like a stalking cat)
const H = (x: number, y: number, c?: 1): P => {
  const X = 200 + (x - 200) * 1.1
  const Y = 300 + (y - 300) * 1.1 + 26
  return c ? [X, Y, 1] : [X, Y]
}
const hp = (pts: Array<[number, number] | [number, number, 1]>) =>
  pts.map((p) => H(p[0], p[1], p[2]))
const hx = (x: number) => 200 + (x - 200) * 1.1
const hy = (y: number) => 300 + (y - 300) * 1.1 + 26

// silhouette, traced clockwise from the nose
const BODY: P[] = [
  ...hp([
    [68, 256],
    [72, 234],
    [90, 218],
    [116, 204],
    [146, 194],
    [176, 192],
    [206, 198],
  ]),
  [236, 196],
  [266, 176],
  [298, 182],
  [340, 198],
  [388, 198],
  [436, 188],
  [476, 192],
  [504, 212],
  [514, 250],
  [512, 296],
  [498, 338],
  [488, 380],
  [492, 432],
  [512, 466],
  [500, 482, 1],
  [440, 482, 1],
  [444, 458],
  [446, 412],
  [432, 372],
  [408, 352],
  [350, 360],
  [290, 358],
  [252, 352],
  [246, 404],
  [248, 458],
  [262, 472],
  [250, 484, 1],
  [176, 484, 1],
  [184, 460],
  [190, 404],
  [190, 366],
  [196, 346],
  ...hp([
    [176, 322],
    [146, 318],
    [118, 312],
    [96, 302],
    [78, 290],
    [70, 274],
  ]),
]
// far legs (behind the body): front reaching forward, hind stepping under
const FAR_FRONT: P[] = [
  [176, 352],
  [150, 400],
  [134, 446],
  [116, 468],
  [96, 484, 1],
  [150, 484, 1],
  [162, 458],
  [186, 408],
  [210, 362],
]
const FAR_HIND: P[] = [
  [402, 352],
  [390, 410],
  [376, 458],
  [358, 474],
  [338, 484, 1],
  [394, 484, 1],
  [404, 456],
  [420, 410],
  [432, 372],
]
const TAIL: P[] = [
  [506, 230],
  [538, 262],
  [556, 316],
  [556, 376],
  [552, 420],
  [562, 448],
  [582, 450],
]

const W = (a: [number, number], b: [number, number], w: number, bow: number) => wedge(a, b, w, bow)
const WH = (a: [number, number], b: [number, number], w: number, bow: number) =>
  wedge([hx(a[0]), hy(a[1])], [hx(b[0]), hy(b[1])], w, bow)
const stripes = [
  // back and flank: alternating long and short, slightly curved, pointing down
  W([262, 180], [262, 252], 22, -6),
  W([292, 184], [298, 300], 24, -8),
  W([324, 194], [330, 268], 20, -6),
  W([358, 200], [366, 320], 24, -8),
  W([392, 199], [396, 272], 20, -6),
  W([424, 192], [432, 306], 22, -8),
  W([456, 190], [474, 260], 18, -6),
  W([490, 204], [502, 252], 14, -4),
  // belly side, pointing up
  W([314, 358], [318, 322], 14, 4),
  W([384, 356], [382, 324], 14, 4),
  // haunch
  W([512, 300], [462, 316], 16, -6),
  W([500, 340], [460, 350], 14, -6),
  // near legs (horizontal bars)
  W([192, 402], [226, 406], 13, -3),
  W([190, 434], [226, 438], 13, -3),
  W([490, 402], [456, 406], 13, 3),
  W([492, 432], [454, 436], 12, 3),
  // head: forehead, cheek
  WH([150, 196], [142, 220], 11, 3),
  WH([174, 194], [164, 224], 12, 3),
  WH([212, 250], [168, 258], 13, -3),
  WH([212, 278], [170, 286], 12, -3),
  // tail rings
  W([544, 296], [568, 306], 14, 0),
  W([542, 340], [568, 344], 14, 0),
  W([540, 386], [566, 388], 14, 0),
  W([544, 424], [566, 418], 12, 0),
]
const TAIL_TIP = band(
  [
    [566, 446],
    [582, 450],
  ],
  taper.even(9)
)
const dot = (x: number, y: number, r: number) =>
  `<circle cx="${hx(x).toFixed(1)}" cy="${hy(y).toFixed(1)}" r="${r}" fill="${C_DARK}" stroke="none"/>`

export const TIGER: AnimalArt = {
  seed: 8,
  accent: [sm(BODY, true), sm(FAR_FRONT), sm(FAR_HIND), band(TAIL, taper.even(12))]
    .map((d) => `<path d="${d}"/>`)
    .join(''),
  ink: [
    `<path d="${sm(BODY, true)}"/>`,
    `<path d="${sm(FAR_FRONT)}" stroke-width="7"/>`,
    `<path d="${sm(FAR_HIND)}" stroke-width="7"/>`,
    `<path d="${band(TAIL, taper.even(12))}"/>`,
    // ear: small and round, set at the back of the skull
    `<path d="${sm(
      hp([
        [180, 196],
        [182, 172],
        [200, 164],
        [216, 176],
        [216, 192],
      ])
    )}"/>`,
    `<path d="${sm(
      hp([
        [192, 186],
        [196, 176],
        [206, 176],
      ])
    )}" stroke-width="5"/>`,
    // eye: a long almond with the slant of a big cat, brow above
    `<path d="${sm(
      hp([
        [104, 228],
        [116, 218],
        [132, 217],
        [142, 222, 1],
        [128, 231],
        [104, 228, 1],
      ])
    )}" stroke-width="6"/>`,
    dot(126, 224, 5.5),
    `<path d="${sm(
      hp([
        [98, 214],
        [118, 204],
        [140, 206],
      ])
    )}" stroke-width="5"/>`,
    // nose leather, muzzle, mouth
    dk(
      sm(
        hp([
          [64, 244],
          [76, 238],
          [86, 244],
          [80, 258],
          [68, 256],
        ]),
        true
      )
    ),
    `<path d="${sm(
      hp([
        [76, 258],
        [78, 274],
        [92, 286],
        [114, 290],
      ])
    )}" stroke-width="6"/>`,
    `<path d="${sm(
      hp([
        [94, 302],
        [108, 304],
        [124, 298],
      ])
    )}" stroke-width="5"/>`,
    dot(92, 268, 3),
    dot(104, 274, 3),
    dot(94, 280, 3),
    // whiskers
    `<path d="${sm(
      hp([
        [90, 270],
        [36, 260],
      ])
    )} ${sm(
      hp([
        [92, 278],
        [38, 286],
      ])
    )} ${sm(
      hp([
        [98, 284],
        [54, 308],
      ])
    )}" stroke-width="3.5"/>`,
    // cheek ruff: three short flicks under the ear
    `<path d="${sm(
      hp([
        [184, 262],
        [196, 278],
        [200, 296],
      ])
    )} ${sm(
      hp([
        [176, 292],
        [186, 306],
        [188, 318],
      ])
    )}" stroke-width="5"/>`,
    stripes.map(dk).join(''),
    dk(TAIL_TIP),
    // shoulder and thigh lines
    `<path d="${sm([
      [250, 196],
      [262, 250],
      [254, 306],
      [250, 346],
    ])}" stroke-width="6"/>`,
    `<path d="${sm([
      [470, 214],
      [446, 260],
      [446, 318],
      [430, 360],
    ])}" stroke-width="6"/>`,
  ].join(''),
}
