// src/lib/social/toon/art/animals/heads.ts
//
// The twelve heads from the front. Every head is drawn around the middle of its face (chin at about y = 75) and
// then placed on the neck by `onNeck`. Ears, jaw, whiskers and comb follow the mood (mood.ts).

import type { ToonAnimal, ToonFace } from '../../types'
import {
  GREEN,
  INK,
  PAPER,
  PINK,
  RED,
  SAND,
  WHITE,
  at,
  both,
  chain,
  dot,
  fill,
  line,
  oval,
  ridges,
  shape,
  union,
  type Knot,
} from '../kit'
import { FACE_PLAN, faceParts, type FacePlan, type FaceSpec, type Look } from '../face'
import {
  MOOD,
  buckTeeth,
  edge,
  fangs,
  frizz,
  inside,
  isOpen,
  puff,
  sparkle,
  type Mood,
} from './mood'

export type Head = (face: ToonFace, look: Look) => string

/** Places a head on the neck: the drawing's neck line (y = 58) lands on y = 0; the head leans around the neck. */
const onNeck =
  (scale: number, draw: (face: ToonFace, look: Look, m: Mood) => string, lift = 58 * scale): Head =>
  (face, look) =>
    at(0, 0, 1, () => at(0, -lift, scale, () => draw(face, look, MOOD[face])), MOOD[face].tilt)

/** The usual plan with a few parts changed for this animal. */
const own = (face: ToonFace, change: Partial<Record<ToonFace, Partial<FacePlan>>>): FacePlan => ({
  ...FACE_PLAN[face],
  ...change[face],
})

/* ------------------------------------------------------------------ goat */

/** Curled close to the head, so that no panel edge cuts them. */
const GOAT_HORN: readonly Knot[] = [
  [22, -70, 25],
  [40, -122, 26],
  [86, -142, 24],
  [128, -114, 20],
  [130, -66, 14],
  [102, -46, 8],
]
const GOAT: FaceSpec = {
  eyes: { x: 31, y: -20, r: 23 },
  mouth: { y: 51, s: 0.74 },
  skin: PAPER,
  lid: PINK,
  pupil: 'goat',
  brow: { dx: 10, dy: 3, w: 0.8 },
  cheeks: { x: 47, y: 22, r: 10 },
  edge: 82,
  chin: 78,
}
const goat = onNeck(1.04, (face, look, m) => {
  const f = faceParts(face, look, { ...GOAT, mouth: { y: 51 + m.jaw * 0.16, s: 0.74 } })
  const t = f.turn
  const j = m.jaw
  return (
    both(() => union(chain(GOAT_HORN), INK, 8, 5) + ridges(GOAT_HORN, 3, PAPER, 5)) +
    both(() =>
      at(
        50,
        -8,
        1,
        () =>
          shape('M-6 -12C40 -26 92 -4 102 44C64 50 20 38 -4 18Z') +
          fill('M16 -4C48 -8 74 8 84 32C56 34 30 22 16 -4Z', RED),
        8 - m.ear * (m.ear > 0 ? 26 : 34)
      )
    ) +
    shape(
      `M${t - 19} ${64 + j}C${t - 26} ${98 + j} ${t - 6} ${118 + j} ${t + 4} ${136 + j}C${t + 10} ${114 + j} ${t + 26} ${98 + j} ${t + 21} ${64 + j}Z`
    ) +
    line(
      `M${t - 5} ${88 + j}C${t - 6} ${98 + j} ${t} ${106 + j} ${t + 2} ${114 + j}M${t + 10} ${88 + j}L${t + 8} ${100 + j}`,
      INK,
      4
    ) +
    shape(
      `M-64 -44C-74 -104 74 -104 64 -44C60 -8 54 8 49 ${40 + j * 0.7}C44 ${84 + j} -44 ${84 + j} -49 ${40 + j * 0.7}C-54 8 -60 -8 -64 -44Z`
    ) +
    f.cheeks +
    f.eyes +
    shape(
      'M-36 -84C-38 -112 -12 -112 -6 -100C0 -116 28 -114 32 -92C38 -76 24 -64 16 -72C10 -56 -8 -56 -12 -69C-22 -60 -38 -67 -36 -84Z',
      PAPER,
      7
    ) +
    f.brows +
    fill(
      `M${t - 13} 19C${t - 6} 12 ${t + 6} 12 ${t + 13} 19C${t + 11} 29 ${t + 3} 31 ${t} 35C${t - 3} 31 ${t - 11} 29 ${t - 13} 19Z`
    ) +
    f.mouth +
    (face === 'dead_inside'
      ? shape(
          `M${t + 2} 53C${t + 2} 84 ${t + 12} 100 ${t + 24} 98C${t + 38} 96 ${t + 36} 72 ${t + 24} 57Z`,
          RED,
          6
        ) + line(`M${t + 13} 62L${t + 21} 82`, INK, 4)
      : '') +
    f.extra
  )
})

/* ------------------------------------------------------------------ horse */

const HORSE: FaceSpec = {
  eyes: { x: 35, y: -19, r: 22 },
  mouth: { y: 68, s: 0.86, on: PAPER },
  skin: RED,
  brow: { dy: 1 },
  edge: 78,
  chin: 84,
}
const horse = onNeck(1.05, (face, look, m) => {
  const f = faceParts(
    own(face, { calm: { mouth: 'grin' }, grin: { eyes: ['wide', 'wide'] } }),
    look,
    { ...HORSE, mouth: { y: 69 + m.jaw * 0.1, s: m.jaw > 15 ? 0.8 : 0.86, on: PAPER } }
  )
  const t = f.turn
  const j = m.jaw * 1.6
  const mane =
    m.ear >= 1
      ? // it stands on end
        'M-32 -88L-62 -150L-60 -112L-104 -132L-82 -86L-122 -72L-86 -52L-118 -20L-80 -22L-88 22L-54 -20L54 -20L88 22L80 -22L118 -20L86 -52L122 -72L82 -86L104 -132L60 -112L62 -150L32 -88Z'
      : 'M-30 -100C-84 -110 -88 -40 -76 40C-60 30 -58 0 -54 -30L54 -30C58 0 60 30 76 40C88 -40 84 -110 30 -100Z'
  return (
    edge(mane) +
    shape(mane, INK) +
    both(() =>
      at(
        32,
        -84,
        1,
        () =>
          shape('M-16 0C-22 -28 -16 -58 2 -72C22 -58 28 -28 14 6Z', RED) +
          fill('M-5 -8C-8 -28 -4 -44 3 -52C12 -40 14 -24 8 -4Z'),
        m.ear < 0 ? -m.ear * 62 : 6 - m.ear * 12
      )
    ) +
    shape(
      `M-58 -50C-64 -104 64 -104 58 -50C54 -10 45 10 47 ${52 + j * 0.8}C50 ${104 + j} -50 ${104 + j} -47 ${52 + j * 0.8}C-45 10 -54 -10 -58 -50Z`,
      RED
    ) +
    shape(`M-48 42C-58 ${108 + j} 58 ${108 + j} 48 42C30 22 -30 22 -48 42Z`) +
    f.eyes +
    shape('M-56 -91C-30 -82 30 -82 56 -91L60 -69C30 -59 -30 -59 -60 -69Z', PAPER, 7) +
    line('M-55 -80C-30 -71 30 -71 55 -80', RED, 5) +
    (m.ear >= 1
      ? shape('M-18 -92L-28 -128L-8 -110L4 -142L14 -110L34 -126L24 -90Z', INK)
      : shape(
          'M-18 -112C-36 -100 -32 -80 -16 -64C-12 -76 -6 -80 2 -69C10 -78 16 -76 20 -65C38 -82 32 -104 12 -114Z',
          INK
        )) +
    f.brows +
    dot(t - 19, 44, 5, INK, 7) +
    dot(t + 19, 44, 5, INK, 7) +
    f.mouth +
    f.extra
  )
})

/* ------------------------------------------------------------------ ox */

const OX_HORN: readonly Knot[] = [
  [44, -66, 20],
  [96, -76, 19],
  [130, -108, 13],
  [126, -150, 5],
]
const OX: FaceSpec = {
  eyes: { x: 31, y: -34, r: 21 },
  mouth: { y: 72, s: 0.8, on: PAPER },
  skin: INK,
  bags: false,
  brow: { dy: 2 },
  edge: 86,
  chin: 84,
}
const ox = onNeck(1.02, (face, look, m) => {
  const f = faceParts(face, look, { ...OX, mouth: { y: 70 + m.jaw * 0.1, s: 0.8, on: PAPER } })
  const t = f.turn
  const j = m.jaw
  // the reading glasses slip when he loses control
  const slip = face === 'panic' ? 13 : face === 'cry' ? -9 : face === 'dead_inside' ? 7 : 0
  const glasses = at(
    t,
    7 + (slip ? 3 : 0),
    1,
    () =>
      line(
        'M-54 -8L-9 -8C-8 19 -55 19 -54 -8ZM54 -8L9 -8C8 19 55 19 54 -8ZM-9 -6Q0 -12 9 -6M-54 -6L-72 -18M54 -6L72 -18',
        PAPER,
        5
      ),
    slip
  )
  return (
    both(
      () =>
        union(chain(OX_HORN), PAPER) +
        ridges(OX_HORN, 4, INK, 5, 3) +
        at(
          58,
          -26,
          1,
          () =>
            union('M0 -8C34 -30 70 -14 80 12C52 30 20 28 0 18Z', INK, 8, 5) +
            fill('M16 -4C38 -14 56 -6 62 8C46 18 28 18 16 -4Z', RED),
          -m.ear * 24
        )
    ) +
    union(
      `M-72 -44C-82 -100 82 -100 72 -44C70 0 64 20 62 ${44 + j * 0.6}C58 ${96 + j} -58 ${96 + j} -62 ${44 + j * 0.6}C-64 20 -70 0 -72 -44Z`,
      INK,
      8,
      5
    ) +
    line('M-14 -84C-6 -78 -4 -72 -6 -66M4 -86L6 -70M20 -84C16 -78 14 -74 16 -66', PAPER, 5) +
    shape(`M-64 48C-74 ${102 + j} 74 ${102 + j} 64 48C44 22 -44 22 -64 48Z`) +
    dot(t - 25, 44, 8, INK, 6) +
    dot(t + 25, 44, 8, INK, 6) +
    f.eyes +
    f.brows +
    glasses +
    f.mouth +
    f.extra
  )
})

/* ------------------------------------------------------------------ tiger */

const TIGER: FaceSpec = {
  eyes: { x: 36, y: -28, r: 21 },
  mouth: { y: 42, s: 0.8, on: PAPER },
  skin: RED,
  brow: { dy: 1, k: 1.15 },
  edge: 100,
  chin: 74,
}
const tiger = onNeck(1.06, (face, look, m) => {
  // he has no small moods
  const loud = m.jaw > 5 ? 1.5 : 1
  const s = face === 'grin' || face === 'angry' ? 1 : m.jaw > 15 ? 1.05 : 0.8
  const f = faceParts(own(face, { calm: { brows: ['flat', 'flat'] } }), look, {
    ...TIGER,
    mouth: { y: m.jaw > 5 ? 48 : 43, s, on: PAPER },
  })
  const t = f.turn
  const j = m.jaw * loud
  const muzzle = `M${t} 12C${t - 22} 0 ${t - 62} 8 ${t - 57} 42C${t - 54} ${74 + j} ${t - 16} ${78 + j} ${t} ${68 + j}C${t + 16} ${78 + j} ${t + 54} ${74 + j} ${t + 57} 42C${t + 62} 8 ${t + 22} 0 ${t} 12Z`
  const ear = m.ear < 0 ? -m.ear * 14 : 0
  return (
    both(
      () =>
        oval(62 + ear * 0.6, -78 + ear, 29, RED, 8, 29 - ear * 0.5) +
        dot(62 + ear * 0.6, -76 + ear, 14, INK, 14 - ear * 0.3)
    ) +
    shape(
      `M-92 -8C-98 -88 -50 -102 0 -102C50 -102 98 -88 92 -8L108 14L88 20L98 44L70 48C50 ${84 + j} -50 ${84 + j} -70 48L-98 44L-88 20L-108 14Z`,
      RED
    ) +
    fill(
      'M-7 -100L7 -100L3 -64L-3 -64ZM-34 -98L-20 -100L-14 -72L-19 -70ZM34 -98L20 -100L14 -72L19 -70ZM-93 -34L-66 -23L-92 -14ZM93 -34L66 -23L92 -14ZM-96 4L-66 7L-98 16ZM96 4L66 7L98 16Z'
    ) +
    shape(muzzle, PAPER, 7) +
    f.eyes +
    f.brows +
    f.mouth +
    (isOpen(FACE_PLAN[face].mouth) && face !== 'sleepy'
      ? face === 'angry'
        ? fangs(t, 43, 24, 1.1) + at(t, 62, 1, () => fangs(0, 0, 24, 1), 180)
        : fangs(t, m.jaw > 15 ? 34 : 44, 19, m.jaw > 15 ? 1.2 : 1)
      : face === 'smug' || face === 'deadpan' || face === 'calm'
        ? fangs(t - 13, 44, 0, 0.9)
        : '') +
    shape(
      `M${t - 17} 2C${t - 8} -5 ${t + 8} -5 ${t + 17} 2C${t + 12} 16 ${t + 4} 22 ${t} 22C${t - 4} 22 ${t - 12} 16 ${t - 17} 2Z`,
      INK,
      4
    ) +
    dot(t - 44, 34, 3) +
    dot(t - 38, 47, 3) +
    dot(t + 44, 34, 3) +
    dot(t + 38, 47, 3) +
    f.extra
  )
})

/* ------------------------------------------------------------------ rabbit */

type EarPair = readonly [readonly Knot[], readonly Knot[]]
const UP: readonly Knot[] = [
  [26, -66, 20],
  [34, -124, 25],
  [38, -182, 14],
]
const BENT: readonly Knot[] = [
  [26, -66, 20],
  [36, -124, 25],
  [70, -158, 22],
  [104, -134, 13],
]
const HANG: readonly Knot[] = [
  [30, -62, 20],
  [72, -96, 24],
  [102, -52, 24],
  [104, 10, 14],
]
/** left ear, right ear; both are written for the right side */
const RABBIT_EARS: Record<ToonFace, EarPair> = {
  calm: [UP, BENT],
  happy: [
    [
      [26, -66, 20],
      [48, -122, 25],
      [66, -176, 14],
    ],
    [
      [26, -66, 20],
      [48, -122, 25],
      [66, -176, 14],
    ],
  ],
  grin: [UP, UP],
  smug: [
    [
      [26, -66, 20],
      [50, -118, 25],
      [92, -138, 14],
    ],
    BENT,
  ],
  deadpan: [
    [
      [34, -62, 20],
      [88, -86, 24],
      [146, -78, 13],
    ],
    [
      [34, -62, 20],
      [88, -86, 24],
      [146, -78, 13],
    ],
  ],
  suspicious: [UP, HANG],
  worried: [BENT, BENT],
  panic: [
    [
      [24, -64, 18],
      [34, -116, 21],
      [22, -166, 20],
      [36, -214, 9],
    ],
    [
      [24, -64, 18],
      [34, -116, 21],
      [22, -166, 20],
      [36, -214, 9],
    ],
  ],
  shock: [
    [
      [25, -66, 19],
      [30, -130, 23],
      [30, -200, 13],
    ],
    [
      [25, -66, 19],
      [30, -130, 23],
      [30, -200, 13],
    ],
  ],
  cry: [HANG, HANG],
  angry: [
    [
      [36, -58, 20],
      [84, -100, 23],
      [142, -122, 11],
    ],
    [
      [36, -58, 20],
      [84, -100, 23],
      [142, -122, 11],
    ],
  ],
  sleepy: [HANG, BENT],
  dead_inside: [
    [
      [32, -58, 20],
      [82, -72, 23],
      [96, -10, 24],
      [92, 62, 15],
    ],
    [
      [32, -58, 20],
      [82, -72, 23],
      [96, -10, 24],
      [92, 62, 15],
    ],
  ],
  love: [
    [
      [20, -66, 17],
      [62, -118, 20],
      [54, -172, 20],
      [12, -152, 13],
    ],
    [
      [20, -66, 17],
      [62, -118, 20],
      [54, -172, 20],
      [12, -152, 13],
    ],
  ],
}
const RABBIT: FaceSpec = {
  eyes: { x: 31, y: -16, r: 19 },
  mouth: { y: 36, s: 0.74 },
  skin: PAPER,
  brow: { k: 0.85 },
  cheeks: { x: 53, y: 16, r: 12 },
  edge: 88,
  chin: 60,
}
const rabbit = onNeck(1.06, (face, look, m) => {
  const plan = own(face, { calm: { brows: ['sad', 'sad'] } })
  const f = faceParts(plan, look, { ...RABBIT, mouth: { y: 36 + m.jaw * 0.2, s: 0.74 } })
  const t = f.turn
  const j = m.jaw
  const [left, right] = RABBIT_EARS[face]
  const ear = (p: readonly Knot[]): string => union(chain(p), PAPER) + fill(chain(inside(p)), RED)
  const teeth = ['grin', 'snarl', 'purse', 'doze'].includes(plan.mouth)
    ? ''
    : buckTeeth(t, isOpen(plan.mouth) ? (m.jaw > 15 ? 26 : 32) : 39, m.jaw > 15 ? 1 : 0.8)
  return (
    at(0, 0, 1, () => ear(left), 0, -1) +
    ear(right) +
    shape(
      `M-78 0C-80 -66 -44 -84 0 -84C44 -84 80 -66 78 0C76 ${50 + j * 0.5} 42 ${72 + j} 0 ${72 + j}C-42 ${72 + j} -76 ${50 + j * 0.5} -78 0Z`
    ) +
    f.cheeks +
    f.eyes +
    f.brows +
    (isOpen(plan.mouth) ? f.mouth + teeth : teeth + f.mouth) +
    fill(
      `M${t - 10} 10C${t - 4} 5 ${t + 4} 5 ${t + 10} 10C${t + 8} 18 ${t + 3} 21 ${t} 21C${t - 3} 21 ${t - 8} 18 ${t - 10} 10Z`,
      RED
    ) +
    f.extra
  )
})

/* ------------------------------------------------------------------ dragon */

const DRAGON: FaceSpec = {
  eyes: { x: 29, y: -32, r: 19 },
  mouth: { y: 49, s: 0.95 },
  skin: INK,
  pupil: 'slit',
  brow: { dy: 1, k: 1.1 },
  edge: 86,
  chin: 70,
}
const dragon = onNeck(1.05, (face, look, m) => {
  const f = faceParts(face, look, { ...DRAGON, mouth: { y: 48 + m.jaw * 0.1, s: 0.95 } })
  const t = f.turn
  const j = m.jaw
  const up = m.ear
  const whisker: readonly Knot[] =
    up >= 1
      ? [
          [62, 32, 6],
          [96, 8, 5],
          [122, 24, 4],
          [150, -12, 2],
        ]
      : [
          [62, 34, 6],
          [98, 42 - up * 14, 5],
          [118, 78 - up * 44, 4],
          [140, 98 - up * 74, 2],
        ]
  const fang =
    m.jaw > 3
      ? ''
      : fill(
          `M${t - 27} 52L${t - 16} 56L${t - 24} 69ZM${t + 27} 52L${t + 16} 56L${t + 24} 69Z`,
          PAPER
        )
  return (
    both(() =>
      union(
        [
          chain([
            [24, -74, 10],
            [38, -116, 10],
            [32, -160, 7],
          ]),
          chain([
            [38, -114, 8],
            [62, -134, 7],
            [74, -160, 5],
          ]),
        ],
        SAND,
        7
      )
    ) +
    shape(
      'M-40 -86L-62 -116L-66 -80L-100 -88L-86 -54L-118 -40L-90 -20L-112 6L-80 14L-86 44L-56 40L56 40L86 44L80 14L112 6L90 -20L118 -40L86 -54L100 -88L66 -80L62 -116L40 -86Z',
      RED
    ) +
    union(
      `M-58 -52C-60 -94 60 -94 58 -52C56 -22 52 -6 66 22C80 ${60 + j} 46 ${76 + j} 0 ${76 + j}C-46 ${76 + j} -80 ${60 + j} -66 22C-52 -6 -56 -22 -58 -52Z`,
      INK,
      7
    ) +
    line(
      `M${t - 40} 26C${t - 40} 10 ${t - 18} 10 ${t - 20} 24C${t - 22} 32 ${t - 32} 30 ${t - 30} 24M${t + 40} 26C${t + 40} 10 ${t + 18} 10 ${t + 20} 24C${t + 22} 32 ${t + 32} 30 ${t + 30} 24`,
      PAPER,
      5
    ) +
    fill(`M${t - 11} -78L${t} -92L${t + 11} -78L${t} -58Z`, RED) +
    f.eyes +
    f.brows +
    both(() => union(chain(whisker), RED, 5)) +
    f.mouth +
    fang +
    (face === 'smug' ? sparkle(108, -100, 1.35) : '') +
    (face === 'angry' ? both(() => puff(80, 8, 1)) : '') +
    (face === 'dead_inside' ? frizz(-2, -88, 0.8, INK) : '') +
    f.extra
  )
})

/* ------------------------------------------------------------------ snake */

const SNAKE: FaceSpec = {
  eyes: { x: 31, y: -22, r: 20 },
  mouth: { y: 26, s: 0.95 },
  skin: GREEN,
  lid: PAPER,
  pupil: 'slit',
  brow: { k: 0.9 },
  cheeks: { x: 50, y: 20, r: 9 },
  edge: 78,
  chin: 48,
}
const forked = (p: readonly Knot[], a: Knot, b: Knot): string => {
  const end = p[p.length - 1]
  return union([chain(p), chain([end, a]), chain([end, b])], RED, 5)
}
const TONGUE: Partial<Record<ToonFace, (t: number) => string>> = {
  calm: (t) =>
    forked(
      [
        [t + 24, 33, 5],
        [t + 42, 46, 5],
        [t + 60, 44, 4],
      ],
      [t + 74, 34, 3],
      [t + 76, 52, 3]
    ),
  smug: (t) =>
    forked(
      [
        [t + 26, 26, 5],
        [t + 46, 30, 5],
        [t + 62, 16, 4],
      ],
      [t + 66, 0, 3],
      [t + 80, 10, 3]
    ),
  worried: (t) =>
    forked(
      [
        [t - 14, 30, 5],
        [t - 20, 44, 5],
        [t - 10, 54, 5],
        [t - 18, 66, 4],
      ],
      [t - 28, 74, 3],
      [t - 10, 76, 3]
    ),
  // forgot to put it back
  deadpan: (t) =>
    forked(
      [
        [t, 27, 5],
        [t, 42, 4],
      ],
      [t - 8, 52, 3],
      [t + 8, 52, 3]
    ),
  // straight up, like a plucked string
  panic: (t) =>
    forked(
      [
        [t + 6, 52, 6],
        [t + 40, 40, 6],
        [t + 52, 62, 6],
        [t + 78, 40, 5],
        [t + 92, 58, 5],
      ],
      [t + 108, 48, 3],
      [t + 108, 66, 3]
    ),
  sleepy: (t) =>
    forked(
      [
        [t + 6, 38, 5],
        [t + 10, 56, 5],
        [t + 6, 72, 4],
      ],
      [t - 4, 82, 3],
      [t + 14, 84, 3]
    ),
  dead_inside: (t) =>
    forked(
      [
        [t + 20, 28, 6],
        [t + 26, 50, 6],
        [t + 24, 84, 5],
      ],
      [t + 14, 98, 3],
      [t + 34, 98, 3]
    ),
  // curls into a heart
  love: (t) =>
    line(
      `M${t + 10} 36C${t + 40} 56 ${t + 66} 62 ${t + 92} 34C${t + 116} 4 ${t + 92} -10 ${t + 84} 8C${t + 78} -10 ${t + 52} 0 ${t + 72} 32`,
      INK,
      19
    ) +
    line(
      `M${t + 10} 36C${t + 40} 56 ${t + 66} 62 ${t + 92} 34C${t + 116} 4 ${t + 92} -10 ${t + 84} 8C${t + 78} -10 ${t + 52} 0 ${t + 72} 32`,
      RED,
      9
    ),
}
const snake = onNeck(
  1.08,
  (face, look, m) => {
    // jaws that come off their hinges
    const j = m.jaw * (m.jaw > 15 ? 1.9 : 1)
    const f = faceParts(face, look, {
      ...SNAKE,
      mouth: { y: 24 + j * 0.24, s: m.jaw > 15 ? 1.1 : 0.9 },
    })
    const t = f.turn
    return (
      shape(
        `M0 -88C40 -88 62 -66 63 -28C64 -2 80 4 76 ${24 + j * 0.4}C70 ${50 + j} 34 ${56 + j} 0 ${56 + j}C-34 ${56 + j} -70 ${50 + j} -76 ${24 + j * 0.4}C-80 4 -64 -2 -63 -28C-62 -66 -40 -88 0 -88Z`,
        GREEN
      ) +
      fill('M0 -86L17 -67L0 -46L-17 -67ZM0 -38L8 -27L0 -14L-8 -27Z') +
      fill('M0 -76L8 -67L0 -57L-8 -67Z', SAND) +
      both(() => fill(`M58 -34C66 -14 78 -4 78 ${22 + j * 0.4}C66 12 54 4 46 -8Z`)) +
      f.cheeks +
      f.eyes +
      f.brows +
      dot(t - 7, 8, 3) +
      dot(t + 7, 8, 3) +
      (isOpen(FACE_PLAN[face].mouth)
        ? f.mouth + (TONGUE[face]?.(t) ?? '')
        : (TONGUE[face]?.(t) ?? '') + f.mouth) +
      (m.jaw > 15
        ? fangs(t, 17, 20, 1.1)
        : face === 'happy' || face === 'love'
          ? fangs(t, 20, 15, 0.8)
          : '') +
      f.extra
    )
  },
  92
)

/* ------------------------------------------------------------------ monkey */

const MONKEY: FaceSpec = {
  eyes: { x: 27, y: -17, r: 20 },
  mouth: { y: 40, s: 0.86, on: PAPER },
  skin: PAPER,
  lid: SAND,
  brow: { dy: 3, k: 0.8, w: 0.85 },
  cheeks: { x: 48, y: 17, r: 9 },
  edge: 104,
  chin: 66,
}
/** Sand-coloured fur, large round ears and a light face: a long-tailed monkey with a cowlick, never a dark muzzle. */
const monkey = onNeck(1.04, (face, look, m) => {
  const f = faceParts(own(face, { calm: { mouth: 'smirk' } }), look, {
    ...MONKEY,
    mouth: { y: 39 + m.jaw * 0.12, s: 0.86, on: PAPER },
  })
  const t = f.turn
  const j = m.jaw
  const ear = -14 - m.ear * 12
  const tuft =
    m.ear >= 1
      ? 'M-30 -80L-44 -124L-16 -106L-2 -144L12 -106L42 -124L30 -80Z'
      : m.ear <= -1
        ? 'M-22 -82C-14 -112 26 -116 50 -92C30 -96 22 -88 18 -78Z'
        : 'M-26 -80C-40 -112 -14 -136 14 -126C4 -120 4 -112 8 -106C22 -118 40 -112 42 -98C30 -100 26 -90 24 -78Z'
  return (
    both(() => oval(94, ear, 36, SAND) + oval(96, ear + 1, 20, PINK, 5)) +
    union(
      [
        `M-80 -8C-82 -72 -46 -94 0 -94C46 -94 82 -72 80 -8C80 ${46 + j * 0.6} 46 ${80 + j} 0 ${80 + j}C-46 ${80 + j} -80 ${46 + j * 0.6} -80 -8Z`,
        tuft,
      ],
      SAND
    ) +
    line('M-8 -112C-6 -104 -6 -98 -8 -90M14 -108C12 -102 12 -96 13 -90', INK, 4) +
    shape(
      `M${t} -40C${t - 14} -64 -66 -56 -62 -14C-60 0 -58 4 -62 16C-70 ${52 + j} -34 ${70 + j} 0 ${70 + j}C34 ${70 + j} 70 ${52 + j} 62 16C58 4 60 0 62 -14C66 -56 ${t + 14} -64 ${t} -40Z`,
      PAPER,
      6
    ) +
    f.cheeks +
    f.eyes +
    f.brows +
    line(`M${t - 9} 14C${t - 6} 9 ${t - 3} 9 ${t} 12C${t + 3} 9 ${t + 6} 9 ${t + 9} 14`, INK, 5) +
    f.mouth +
    f.extra
  )
})

/* ------------------------------------------------------------------ rooster */

const ROOSTER: FaceSpec = {
  eyes: { x: 29, y: -37, r: 19 },
  mouth: { y: 20, s: 1 },
  skin: PAPER,
  brow: { k: 1.1, dy: 1 },
  edge: 74,
  chin: 60,
}
/** The comb says what he thinks: proud, on fire, or lying down. */
const comb = (m: Mood, face: ToonFace): string => {
  if (face === 'angry')
    return 'M-36 -72L-60 -124L-32 -112L-24 -152L-2 -118L16 -158L26 -114L56 -128L36 -72Z'
  if (m.ear >= 1)
    return 'M-32 -74C-60 -116 -44 -150 -24 -122C-26 -178 14 -182 14 -122C32 -156 58 -118 32 -74Z'
  if (m.ear <= -0.6)
    return 'M-34 -74C-46 -98 -22 -112 -6 -100C6 -122 40 -118 40 -98C62 -106 82 -80 66 -58C56 -70 44 -72 34 -72Z'
  return 'M-34 -76C-56 -102 -34 -128 -17 -110C-15 -144 17 -144 17 -110C34 -128 56 -102 34 -76Z'
}
const beak = (face: ToonFace, t: number): string => {
  const upper = (w: number, top: number, tip: number): string =>
    `M${t - w} 6C${t - w * 0.5} ${top} ${t + w * 0.5} ${top} ${t + w} 6L${t + 3} ${tip}Q${t} ${tip + 4} ${t - 3} ${tip}Z`
  const open = (w: number, deep: number, tongue: boolean): string =>
    shape(
      `M${t - w * 0.86} 6L${t - w * 0.3} ${deep - 4}Q${t} ${deep + 6} ${t + w * 0.3} ${deep - 4}L${t + w * 0.86} 6Z`,
      SAND,
      6
    ) +
    shape(`M${t - w * 0.7} 6L${t} ${deep - 10}L${t + w * 0.7} 6Z`, INK, 4) +
    (tongue
      ? fill(
          `M${t - w * 0.3} ${deep * 0.62}Q${t} ${deep * 0.3} ${t + w * 0.3} ${deep * 0.62}L${t} ${deep - 13}Z`,
          RED
        )
      : '') +
    shape(upper(w, -20, 20), SAND, 6)
  const closed = (d: string, w = 30): string =>
    shape(upper(w, -16, 42), SAND, 6) + at(t, 0, 1, () => line(d, INK, 5))
  switch (face) {
    case 'happy':
      return open(34, 54, true)
    case 'love':
      return open(30, 44, true)
    case 'panic':
      return open(42, 92, true)
    case 'shock':
      return open(30, 78, true)
    case 'cry':
      return open(40, 62, true)
    case 'angry':
      return open(36, 50, true)
    case 'grin':
      // a beak full of teeth: he knows it is impossible
      return (
        shape(
          `M${t - 46} -4C${t - 20} -20 ${t + 20} -20 ${t + 46} -4C${t + 40} 34 ${t + 14} 46 ${t} 46C${t - 14} 46 ${t - 40} 34 ${t - 46} -4Z`,
          SAND,
          6
        ) +
        shape(
          `M${t - 36} 6C${t - 14} 14 ${t + 14} 14 ${t + 36} 6C${t + 30} 32 ${t - 30} 32 ${t - 36} 6Z`,
          WHITE,
          5
        ) +
        line(`M${t - 18} 12L${t - 16} 25M${t} 13L${t} 27M${t + 18} 12L${t + 16} 25`, INK, 4)
      )
    case 'smug':
      return closed('M-22 16Q4 26 25 6')
    case 'worried':
      return closed('M-22 16Q-14 8 -7 15Q0 22 7 15Q14 8 21 14')
    case 'suspicious':
      return closed('M-16 20Q2 12 21 18', 26)
    case 'deadpan':
      return closed('M-22 14L22 14')
    case 'dead_inside':
      return closed('M-22 13L12 15Q18 16 19 24')
    case 'sleepy':
      return open(24, 34, false)
    default:
      return closed('M-20 11Q0 20 20 11')
  }
}
const rooster = onNeck(1.04, (face, look, m) => {
  const f = faceParts(own(face, { calm: { brows: ['flat', 'flat'] } }), look, ROOSTER)
  const t = f.turn
  const drop = face === 'panic' ? 34 : face === 'shock' ? 22 : face === 'cry' ? 10 : 0
  // feathers stand off in a fright
  const collar =
    m.ear >= 1
      ? 'M-58 -20C-60 -72 -32 -90 0 -90C32 -90 60 -72 58 -20L96 -34L72 4L112 10L78 34L112 62L68 60L74 96L40 76L22 104L0 80L-22 104L-40 76L-74 96L-68 60L-112 62L-78 34L-112 10L-72 4L-96 -34Z'
      : 'M-58 -20C-60 -72 -32 -90 0 -90C32 -90 60 -72 58 -20C58 14 70 48 82 84L56 76L40 94L18 78L0 96L-18 78L-40 94L-56 76L-82 84C-70 48 -58 14 -58 -20Z'
  return (
    shape(comb(m, face), RED) +
    shape(collar) +
    f.eyes +
    f.brows +
    shape(
      `M${t - 9} ${34 + drop}C${t - 30} ${44 + drop} ${t - 26} ${74 + drop} ${t - 12} ${74 + drop}C${t - 2} ${74 + drop} ${t} ${56 + drop} ${t} ${44 + drop}C${t} ${56 + drop} ${t + 2} ${74 + drop} ${t + 12} ${74 + drop}C${t + 26} ${74 + drop} ${t + 30} ${44 + drop} ${t + 9} ${34 + drop}Z`,
      RED,
      6
    ) +
    beak(face, t) +
    dot(t - 8, 0, 2.6) +
    dot(t + 8, 0, 2.6) +
    f.extra
  )
})

/* ------------------------------------------------------------------ dog */

const DOG: FaceSpec = {
  eyes: { x: 28, y: -20, r: 19 },
  mouth: { y: 45, s: 0.84 },
  skin: [PAPER, INK],
  brow: { dy: 2 },
  edge: 76,
  chin: 68,
}
const DOG_EAR = 'M-8 -12C34 -30 62 24 56 86C42 108 18 88 10 48C6 28 0 8 -8 -12Z'
const dog = onNeck(1.06, (face, look, m) => {
  const plan = FACE_PLAN[face]
  const f = faceParts(plan, look, {
    ...DOG,
    brow: { dy: 2, color: [INK, PAPER] },
    mouth: { y: 45 + m.jaw * 0.14, s: 0.84, on: PAPER },
  })
  const t = f.turn
  const j = m.jaw
  // ears: flying, hanging, or folded back
  const angle = m.ear >= 1 ? -112 : m.ear > 0.5 ? -58 : m.ear > 0 ? -m.ear * 40 : -m.ear * 8
  const lick =
    face === 'happy' || face === 'love' || face === 'calm'
      ? shape(
          face === 'calm'
            ? `M${t - 11} 50C${t - 13} 76 ${t + 13} 76 ${t + 11} 50Z`
            : `M${t - 13} 58C${t - 17} 96 ${t + 17} 96 ${t + 13} 58Z`,
          RED,
          6
        ) + line(face === 'calm' ? `M${t} 54L${t} 63` : `M${t} 62L${t} 78`, INK, 4)
      : ''
  const ear = (): string => at(50, -58, 1, () => edge(DOG_EAR) + shape(DOG_EAR, INK), angle)
  return (
    (m.ear > 0.5 ? both(ear) : '') +
    shape(
      `M-66 -14C-68 -72 -36 -86 0 -86C36 -86 68 -72 66 -14C64 ${44 + j * 0.6} 40 ${78 + j} 0 ${78 + j}C-40 ${78 + j} -64 ${44 + j * 0.6} -66 -14Z`
    ) +
    fill(
      `M${t * 0.6 + 16} -72C36 -82 58 -64 62 -38C65 -14 64 6 ${t + 48} 9C${t + 26} 12 ${t + 4} 2 ${t + 2} -22C${t} -42 ${t * 0.6 + 2} -64 ${t * 0.6 + 16} -72Z`
    ) +
    (m.ear > 0.5 ? '' : both(ear)) +
    f.eyes +
    f.brows +
    lick +
    f.mouth +
    fill(
      `M${t - 19} 9C${t - 10} 0 ${t + 10} 0 ${t + 19} 9C${t + 17} 25 ${t + 6} 29 ${t} 29C${t - 6} 29 ${t - 17} 25 ${t - 19} 9Z`
    ) +
    f.extra
  )
})

/* ------------------------------------------------------------------ pig */

const PIG: FaceSpec = {
  eyes: { x: 38, y: -20, r: 19 },
  mouth: { y: 60, s: 0.72 },
  skin: PAPER,
  brow: { dy: 1, k: 0.9 },
  cheeks: { x: 64, y: 20, r: 11 },
  edge: 92,
  chin: 68,
}
const pig = onNeck(1.06, (face, look, m) => {
  const f = faceParts(
    own(face, { sleepy: { eyes: ['shut', 'shut'], brows: ['none', 'none'] } }),
    look,
    {
      ...PIG,
      mouth: { y: 58 + m.jaw * 0.35, s: 0.72 },
    }
  )
  const t = f.turn
  const j = m.jaw * 1.2
  const angle = m.ear < 0 ? -m.ear * 58 : -m.ear * 8
  // the snore bubble
  const snore =
    face === 'sleepy'
      ? at(t + 62, 26, 1, () => oval(0, 0, 30, WHITE, 6) + line('M-15 -9Q-9 -19 2 -20', INK, 4))
      : ''
  return (
    shape(
      `M-88 0C-88 -64 -47 -90 0 -90C47 -90 88 -64 88 0C88 ${56 + j * 0.6} 47 ${82 + j} 0 ${82 + j}C-47 ${82 + j} -88 ${56 + j * 0.6} -88 0Z`
    ) +
    both(() =>
      at(
        58,
        -66,
        1,
        () => shape('M-26 -8C-20 -38 8 -48 28 -38C40 -22 34 8 18 26C10 8 -4 -4 -26 -8Z', RED),
        angle
      )
    ) +
    f.cheeks +
    f.eyes +
    f.brows +
    f.mouth +
    shape(
      `M${t - 33} 18C${t - 33} -8 ${t + 33} -8 ${t + 33} 18C${t + 33} 44 ${t - 33} 44 ${t - 33} 18Z`,
      RED,
      7
    ) +
    dot(t - 12, 18, 6, INK, 9) +
    dot(t + 12, 18, 6, INK, 9) +
    snore +
    f.extra
  )
})

/* ------------------------------------------------------------------ rat */

const RAT: FaceSpec = {
  eyes: { x: 28, y: -18, r: 20 },
  mouth: { y: 42, s: 0.78 },
  skin: PAPER,
  brow: { dy: 5, k: 0.85, w: 0.9 },
  cheeks: { x: 47, y: 13, r: 9 },
  edge: 78,
  chin: 64,
}
const rat = onNeck(1.06, (face, look, m) => {
  const plan = own(face, { calm: { eyes: ['open', 'half'] } })
  const f = faceParts(plan, look, { ...RAT, mouth: { y: 41 + m.jaw * 0.16, s: 0.78 } })
  const t = f.turn
  const j = m.jaw
  // ears like two satellite dishes
  const ex = m.ear < 0 ? 78 - m.ear * 12 : 74
  const ey = m.ear < 0 ? -62 - m.ear * 34 : -64 - m.ear * 12
  const er = m.ear >= 1 ? 52 : 46
  const w = m.ear * 16
  return (
    both(
      () =>
        oval(ex, ey, er, PAPER, 8, m.ear <= -0.6 ? er * 0.72 : er) +
        dot(ex, ey + 2, er * 0.62, RED, (m.ear <= -0.6 ? er * 0.72 : er) * 0.62)
    ) +
    shape(
      `M-64 -20C-66 -78 66 -78 64 -20C62 22 40 ${64 + j} 0 ${68 + j}C-40 ${64 + j} -62 22 -64 -20Z`
    ) +
    line('M-12 -62L-8 -52M2 -64L2 -52M16 -62L12 -52', INK, 5) +
    line(
      `M${t - 38} 24L-94 ${14 - w}M${t - 38} 33L-92 ${42 - w}M${t + 38} 24L94 ${14 - w}M${t + 38} 33L92 ${42 - w}`,
      INK,
      4
    ) +
    f.cheeks +
    f.eyes +
    f.brows +
    (isOpen(plan.mouth)
      ? f.mouth +
        (plan.mouth === 'grin' || plan.mouth === 'snarl' || plan.mouth === 'doze'
          ? ''
          : buckTeeth(t, m.jaw > 15 ? 31 : 37, 0.95))
      : (plan.mouth === 'purse' ? '' : buckTeeth(t, 44, 0.85)) + f.mouth) +
    dot(t, 14, 13, INK, 10) +
    f.extra
  )
})

export const HEAD: Record<ToonAnimal, Head> = {
  rat,
  ox,
  tiger,
  rabbit,
  dragon,
  snake,
  horse,
  goat,
  monkey,
  rooster,
  dog,
  pig,
}
