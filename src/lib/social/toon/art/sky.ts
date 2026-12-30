// src/lib/social/toon/art/sky.ts
//
// The seven planets at work. The big round head IS the planet; below it sits a small body in ordinary clothes.
// Every planet has one thing that gives it away as a black shape alone:
//   sun spikes all around · moon a crescent with a night cap · mercury two wings · venus a big bow ·
//   mars a brush cut and band tails · jupiter wide with a tiny hat · saturn the ring as a hat brim.

import type { Box, ToonCharacter, ToonFace, ToonPlanet } from '../types'
import {
  at,
  bar,
  both,
  chain,
  dot,
  drop,
  fill,
  INK,
  line,
  n,
  oval,
  PAPER,
  PINK,
  RED,
  ridges,
  roundRect,
  SAND,
  shape,
  union,
  WHITE,
} from './kit'
import type { Knot } from './kit'
import { drawFace, FACE_PLAN, faceParts } from './face'
import type { EyeKind, FacePlan, Look, MouthKind } from './face'

type Faces = Record<ToonFace, FacePlan>
const faces = (own: Partial<Record<ToonFace, Partial<FacePlan>>>): Faces => {
  const all: Faces = { ...FACE_PLAN }
  for (const key of Object.keys(own) as ToonFace[]) all[key] = { ...FACE_PLAN[key], ...own[key] }
  return all
}

/** He is offended before anybody has said a word. */
const MERCURY_PLAN = faces({
  deadpan: { brows: ['low', 'low'] },
})
/** Never quite pleased: the brows stay straight. */
const SATURN_PLAN = faces({
  calm: { brows: ['flat', 'flat'] },
  happy: { brows: ['flat', 'flat'], mouth: 'smile' },
  grin: { brows: ['low', 'low'] },
  love: { brows: ['none', 'none'] },
})
/** Even at rest he is ready to argue. */
const MARS_PLAN = faces({
  calm: { brows: ['low', 'low'] },
  happy: { brows: ['flat', 'flat'] },
  grin: { eyes: ['slant', 'slant'], brows: ['fury', 'fury'] },
  sleepy: { brows: ['flat', 'high'] },
  dead_inside: { brows: ['flat', 'flat'] },
})
/** The answer is yes. What was the question? */
const JUPITER_PLAN = faces({
  calm: { brows: ['high', 'high'] },
})

/** Shoulders and chest down to y = 360; `w` = half the width. */
const torso = (w: number): string =>
  `M-34 -16C-36 18 ${n(-w * 0.82)} 8 ${n(-w * 0.95)} 62C${-w} 96 ${-w} 140 ${-w} 360L${w} 360C${w} 140 ${w} 96 ${n(
    w * 0.95
  )} 62C${n(w * 0.82)} 8 36 18 34 -16Z`

/** Draw `inner` only inside the path `d`. */
const inside = (id: string, d: string, inner: string): string =>
  `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`

const circle = (x: number, y: number, rx: number, ry = rx): string =>
  `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 1 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 1 ${n(-2 * rx)} 0z`

/** Shirt collar, two wings around the neck. */
const collar = (f: string, k = 7): string =>
  both(() => shape('M2 26L30 -14C44 -8 52 6 56 24L30 56Z', f, k))

/* -------------------------------------------------------------- mercury */

const MERCURY_TORSO = torso(112)
const mercuryBody = (): string =>
  shape(MERCURY_TORSO, RED) +
  inside(
    'mercury-coat',
    MERCURY_TORSO,
    line('M0 40L0 370', INK, 6) +
      [96, 156, 216, 276, 336].map((y) => dot(14, y, 6)).join('') +
      // strap of the post bag
      bar('M-130 -10L130 330', INK, 40) +
      line('M-116 -28L150 320M-150 -4L112 346', PAPER, 4)
  ) +
  shape(MERCURY_TORSO, 'none') +
  // he keeps every receipt
  shape('M42 92L100 88L106 226L96 217L87 228L77 218L68 229L58 219L49 230Z', WHITE, 6) +
  line(
    'M55 114L89 112M56 133L78 131M57 152L91 150M58 171L74 170M59 190L92 188M60 206L80 205',
    INK,
    5
  ) +
  shape('M32 96L112 90L110 72L32 78Z', RED, 7) +
  collar(PAPER)

/** The wings say how he feels: up, or hanging at his ears. */
const WINGS: Partial<Record<ToonFace, number>> = {
  happy: -8,
  shock: -10,
  panic: -10,
  worried: 34,
  deadpan: 26,
  sleepy: 58,
  cry: 62,
  dead_inside: 62,
}
const wing = (): string =>
  shape(
    'M92 -196C122 -262 176 -288 232 -282C222 -264 210 -254 196 -248C214 -246 224 -238 230 -226C210 -214 194 -210 178 -210C190 -204 196 -196 198 -184C160 -168 122 -164 100 -168Z',
    WHITE
  ) + line('M124 -198C142 -224 162 -238 184 -246M130 -186C146 -198 160 -204 176 -208', INK, 5)

const mercuryHead = (face: ToonFace, look: Look): string =>
  both(() => at(100, -180, 1, () => at(-100, 180, 1, wing), WINGS[face] ?? 0)) +
  oval(0, -100, 116, PAPER) +
  oval(-80, -34, 13, SAND, 5) +
  oval(88, -40, 11, SAND, 5) +
  oval(-88, -134, 8, SAND, 5) +
  oval(52, -8, 9, SAND, 5) +
  shape('M-98 -164C-86 -246 86 -246 98 -164C52 -184 -52 -184 -98 -164Z', RED) +
  line('M-52 -200C-30 -210 -8 -213 14 -211', PAPER, 5) +
  drawFace(MERCURY_PLAN[face], look, {
    eyes: { x: 37, y: -104, r: 27 },
    mouth: { y: -44, s: 0.95 },
    skin: PAPER,
    cheeks: { x: 68, y: -62, r: 14 },
    edge: 108,
    chin: 2,
    turn: 8,
  })

/* --------------------------------------------------------------- saturn */

const RING_TILT = -7
/** A hair wider than its path, so that two halves leave no gap. */
const filled = (d: string, f: string): string => fill(d, f) + line(d, f, 2)
/** Half of the ring as a flat band; outlines only along the arcs, so the halves join without a seam. */
const ringHalf = (front: boolean): string => {
  const go = front ? 0 : 1
  const arc = (rx: number, ry: number): string => `M${-rx} 0A${rx} ${ry} 0 0 ${go} ${rx} 0`
  const band = (a: Look, b: Look, f: string): string =>
    filled(`${arc(a[0], a[1])}L${b[0]} 0A${b[0]} ${b[1]} 0 0 ${1 - go} ${-b[0]} 0Z`, f)
  const outer: Look = [216, 56]
  const middle: Look = [188, 44]
  const inner: Look = [143, 25]
  return at(
    0,
    -168,
    1,
    () =>
      band(outer, middle, WHITE) +
      band(middle, inner, RED) +
      line(arc(...outer), INK, 8) +
      line(arc(...middle), INK, 6) +
      line(arc(...inner), INK, 7),
    RING_TILT
  )
}

const saturnBody = (): string =>
  // a paper edge, so that black clothes stay readable on dark grounds
  line(torso(116), PAPER, 20) +
  shape(torso(116), INK) +
  both(
    () =>
      line('M96 42C104 90 106 160 106 360', PAPER, 5) + line('M88 38C94 90 95 160 95 360', PAPER, 5)
  ) +
  line('M0 60L0 360', PAPER, 5) +
  shape('M-34 -14L0 74L34 -14Z', WHITE, 6) +
  both(
    () =>
      shape('M2 70L34 -18C48 -12 56 0 60 14L26 74Z', INK, 6) +
      line('M2 70L36 -14M28 72L58 16', PAPER, 5)
  ) +
  // whistle on a cord, pens in the pocket
  line('M-30 8C-26 60 -12 92 0 112C12 92 26 60 30 8', RED, 9) +
  shape('M-20 112L22 112L22 126C34 130 34 160 8 162C-14 162 -24 146 -20 126Z', WHITE, 6) +
  dot(6, 142, 7) +
  line('M46 110L84 110L84 152L46 152Z', PAPER, 5) +
  bar('M58 92L58 118', RED, 9) +
  bar('M72 94L72 118', WHITE, 9)

const SATURN = circle(0, -104, 120)
const saturnHead = (face: ToonFace, look: Look): string => {
  const f = faceParts(SATURN_PLAN[face], look, {
    eyes: { x: 39, y: -76, r: 24 },
    mouth: { y: -18, s: 0.8 },
    skin: SAND,
    lid: PAPER,
    brow: { k: 1.7, w: 1.2, dy: 7 },
    cheeks: { x: 78, y: -38, r: 13 },
    edge: 110,
    chin: 6,
    turn: 7,
  })
  return (
    ringHalf(false) +
    shape(SATURN, SAND) +
    inside(
      'saturn-disc',
      SATURN,
      fill('M-130 -230L130 -230L130 -206C60 -196 -60 -196 -130 -206Z', PAPER) +
        fill('M-130 -34C-60 -8 60 -8 130 -34L130 -12C60 14 -60 14 -130 -12Z', PAPER)
    ) +
    shape(SATURN, 'none') +
    f.cheeks +
    f.eyes +
    line(
      `M${n(f.turn)} -62C${n(f.turn + 14)} -50 ${n(f.turn + 12)} -40 ${n(f.turn - 6)} -40`,
      INK,
      6
    ) +
    f.mouth +
    ringHalf(true) +
    f.brows +
    f.extra
  )
}

/* ---------------------------------------------------------------- venus */

const VENUS_TORSO = torso(106)
const venusBody = (): string =>
  shape(VENUS_TORSO, WHITE) +
  shape('M-40 -16L0 196L40 -16Z', PINK, 0) +
  // a silk robe with a wide collar; the parcel comes at midnight
  inside(
    'venus-robe',
    VENUS_TORSO,
    line(
      'M-84 140C-74 200 -76 270 -84 370M88 206C80 250 82 300 88 370M-42 226C-34 270 -36 320 -42 370M46 220C38 270 40 320 46 370',
      INK,
      5
    ) + line('M0 190L0 370', INK, 6)
  ) +
  both(
    () =>
      shape('M34 -24C60 -18 78 -2 82 22C84 90 50 160 0 206L0 178C26 120 40 50 34 -24Z', RED, 7) +
      line('M58 -6C64 60 48 114 18 160', PAPER, 4)
  ) +
  shape(
    'M64 178C42 162 46 144 55 145C61 146 63 150 64 154C65 150 67 146 73 145C82 144 86 162 64 178Z',
    RED,
    5
  ) +
  // pearls
  [-32, -20, -7, 7, 20, 32].map((x) => oval(x, 38 - (x * x) / 45, 9, WHITE, 5)).join('')

/** Three lashes at the outer corner; closed eyes get them too. */
const lash = (kind: EyeKind, x: number, y: number, r: number, side: 1 | -1): string => {
  if (kind === 'tight') return ''
  const low = kind === 'shut'
  const up = kind === 'wide' || kind === 'mad' ? -6 : kind === 'half' || kind === 'droop' ? 8 : 0
  return at(
    x,
    y,
    r / 20,
    () =>
      low
        ? line('M20 -1L32 6M13 9L22 20M2 13L5 27', INK, 7)
        : line(
            `M21 ${up - 4}L36 ${up - 7}M18 ${up - 12}L32 ${up - 20}M11 ${up - 18}L20 ${up - 29}`,
            INK,
            7
          ),
    0,
    side
  )
}

/** Painted lips instead of a thin line. */
const LIPS: Partial<Record<MouthKind, readonly [string, string]>> = {
  smile: [
    'M-30 -7C-18 -10 -8 -16 0 -10C8 -16 18 -10 30 -7C20 16 -20 16 -30 -7Z',
    'M-27 -6C-12 2 12 2 27 -6',
  ],
  smirk: [
    'M-24 4C-12 -6 -4 -12 4 -8C12 -16 24 -16 34 -20C30 10 -4 20 -24 4Z',
    'M-21 4C-2 6 18 0 32 -17',
  ],
  flat: ['M-24 0C-14 -10 -6 -12 0 -7C6 -12 14 -10 24 0C12 14 -12 14 -24 0Z', 'M-21 1L21 1'],
  purse: [
    'M-13 0C-10 -13 -4 -13 1 -8C6 -13 13 -12 16 -1C12 14 -8 14 -13 0Z',
    'M-10 1C-2 -3 6 -3 13 0',
  ],
  wobble: [
    'M-28 6C-18 -12 -8 -14 0 -6C8 -14 18 -10 28 2C16 16 -14 18 -28 6Z',
    'M-25 6C-16 -4 -8 8 0 2C8 -4 16 6 25 2',
  ],
  numb: ['M-26 2C-14 -7 -6 -9 0 -5C6 -9 14 -7 28 6C10 14 -14 12 -26 2Z', 'M-23 2L14 3L26 6'],
}

/** Venus is wrapped in clouds: her hair. */
const VENUS_CLOUDS: readonly string[] = [
  circle(-98, -78, 34),
  circle(-116, -130, 38),
  circle(-92, -186, 42),
  circle(-44, -226, 46),
  circle(18, -236, 48),
  circle(74, -206, 44),
  circle(112, -152, 40),
  circle(108, -92, 34),
]
const VENUS_BAND = 'M-104 -152C-84 -228 84 -228 104 -152L98 -128C62 -182 -62 -182 -98 -128Z'
const spots = (list: ReadonlyArray<readonly [number, number]>, r = 6): string =>
  list.map(([x, y]) => dot(x, y, r, PAPER)).join('')

const venusHead = (face: ToonFace, look: Look): string => {
  const plan = FACE_PLAN[face]
  const spec = {
    eyes: { x: 39, y: -94, r: 26 },
    mouth: { y: -32, s: 0.86 },
    skin: PINK,
    lid: WHITE,
    brow: { k: 0.8, dy: -11 },
    cheeks: { x: 72, y: -52, r: 15 },
    edge: 112,
    chin: 2,
    turn: 8,
  }
  const lips = LIPS[plan.mouth]
  const f = faceParts(lips ? { ...plan, mouth: 'none' } : plan, look, spec)
  return (
    union(VENUS_CLOUDS, SAND, 8) +
    line(
      'M-124 -152C-140 -140 -138 -118 -122 -114M-86 -222C-104 -214 -110 -198 -102 -186M-10 -264C-28 -268 -46 -260 -52 -246M44 -262C58 -258 66 -248 68 -236M128 -176C140 -164 140 -148 130 -140',
      INK,
      5
    ) +
    oval(0, -96, 106, PINK) +
    shape(VENUS_BAND, RED) +
    inside(
      'venus-scarf',
      VENUS_BAND,
      spots([
        [-88, -156],
        [-66, -186],
        [-36, -176],
        [-22, -202],
        [4, -182],
        [36, -196],
        [84, -154],
      ])
    ) +
    // the scarf is tied on one side
    at(
      78,
      -196,
      1,
      () =>
        shape('M0 0C34 6 58 34 52 70L30 58L12 72C14 44 2 24 -6 10Z', RED) +
        shape('M0 0C-40 -58 -88 -46 -86 -8C-84 26 -34 22 0 0Z', RED) +
        shape('M0 0C10 -66 78 -78 88 -38C96 0 40 18 0 0Z', RED) +
        spots(
          [
            [-60, -22],
            [-66, 4],
            [-36, -6],
            [58, -44],
            [70, -20],
            [36, -14],
            [32, 38],
          ],
          5.5
        ) +
        line('M-12 -4C-24 -14 -32 -22 -40 -34M12 -6C20 -20 30 -30 42 -42', INK, 5) +
        oval(0, 0, 17, RED, 7)
    ) +
    both(() => line('M98 -44L104 -26', INK, 6) + drop(106, -4, 1.1)) +
    f.cheeks +
    ([-1, 1] as const)
      .map((s, i) => lash(plan.eyes[i], f.turn + s * spec.eyes.x, spec.eyes.y, spec.eyes.r, s))
      .join('') +
    f.eyes +
    f.brows +
    (lips
      ? at(f.turn, spec.mouth.y, 1, () => shape(lips[0], RED, 6) + line(lips[1], INK, 5))
      : f.mouth) +
    dot(f.turn + 42, -28, 4.5) +
    f.extra
  )
}

/* ----------------------------------------------------------------- mars */

const marsBody = (): string =>
  shape(torso(138), RED) +
  shape(
    'M-88 10C-80 70 -96 120 -112 150L-120 360L120 360L112 150C96 120 80 70 88 10L46 -4C40 50 -40 50 -46 -4Z',
    INK
  ) +
  line('M-76 14C-70 66 -82 110 -98 142M76 14C70 66 82 110 98 142', PAPER, 5) +
  // a towel around the neck
  shape(
    'M-40 -20C-66 -14 -80 0 -78 20L-66 190L-22 186L-30 60C-20 44 20 44 30 60L24 172L68 176L78 20C80 0 66 -14 40 -20Z',
    WHITE
  ) +
  line('M-65 156L-25 153M-64 168L-24 165M26 142L70 146M25 154L69 158', RED, 6)

/** The arrow of his old astronomical symbol sticks out of the head like a stubborn cowlick. */
const MARS_ARROW: readonly string[] = [
  chain([
    [70, -176, 15],
    [150, -254, 13],
  ]),
  'M104 -278L188 -292L174 -208L158 -224L120 -262Z',
]
const MARS_BAND = 'M-113 -178C-60 -204 60 -204 113 -178L123 -136C60 -166 -60 -166 -123 -136Z'
const MARS = circle(0, -104, 120)
/** The white polar cap, as on the real one. */
const MARS_CAP =
  'M-130 -250L130 -250L88 -206C76 -190 62 -196 54 -206C44 -192 26 -190 16 -204C4 -188 -16 -192 -24 -206C-38 -190 -54 -196 -60 -206C-72 -196 -84 -200 -90 -210Z'

const marsHead = (face: ToonFace, look: Look): string => {
  const f = faceParts(MARS_PLAN[face], look, {
    eyes: { x: 39, y: -86, r: 26 },
    mouth: { y: -28, s: 0.95 },
    skin: RED,
    lid: PINK,
    brow: { k: 2, w: 1.3, dy: 3 },
    edge: 116,
    chin: 4,
    turn: 8,
  })
  return (
    union(MARS_ARROW, RED, 8) +
    shape(MARS, RED) +
    inside('mars-disc', MARS, shape(MARS_CAP, WHITE, 6)) +
    shape(MARS, 'none') +
    // sweatband from the gym
    shape(MARS_BAND, PAPER) +
    inside('mars-band', MARS_BAND, line('M-130 -150C-60 -184 60 -184 130 -150', RED, 15)) +
    shape(MARS_BAND, 'none') +
    // craters, and a plaster from the last discussion
    oval(-88, -46, 13, RED, 5, 11) +
    oval(-58, -14, 8, RED, 5, 7) +
    oval(96, -84, 8, RED, 5, 9) +
    at(
      80,
      -36,
      1,
      () =>
        shape(roundRect(-25, -11, 50, 22, 9), SAND, 6) +
        line('M-9 -10L-9 10M9 -10L9 10', INK, 4) +
        dot(0, -3, 2) +
        dot(0, 4, 2),
      -40
    ) +
    f.eyes +
    f.brows +
    line(
      `M${n(f.turn - 15)} -60C${n(f.turn - 8)} -51 ${n(f.turn + 8)} -51 ${n(f.turn + 15)} -60`,
      INK,
      6
    ) +
    f.mouth +
    f.extra
  )
}

/* -------------------------------------------------------------- jupiter */

const jupiterDefs = `<pattern id="jupiter-check" width="46" height="46" patternUnits="userSpaceOnUse"><rect width="46" height="46" fill="${SAND}"/><path d="M0 12H46M0 20H46M12 0V46M20 0V46" stroke="${INK}" stroke-width="3.5"/><path d="M0 38H46M38 0V46" stroke="${RED}" stroke-width="3.5"/></pattern>`

const jupiterBody = (): string =>
  shape(torso(144), 'url(#jupiter-check)') +
  shape('M-44 -14L-46 20L0 200L46 20L44 -14Z', WHITE, 7) +
  line('M0 60L0 190', INK, 5) +
  dot(0, 96, 5) +
  dot(0, 136, 5) +
  both(() => shape('M46 -16C66 -8 74 4 78 20L60 96L78 108L4 226L2 190L46 24Z', SAND, 7)) +
  line('M3 226L3 360', INK, 6) +
  at(
    0,
    36,
    1,
    () =>
      shape(
        'M0 0C-34 -34 -76 -38 -78 -8C-80 30 -38 32 0 0ZM0 0C34 -34 76 -38 78 -8C80 30 38 32 0 0Z',
        RED
      ) +
      [-56, 56].map((x) => dot(x, -14, 5, PAPER) + dot(x * 0.8, 6, 5, PAPER)).join('') +
      oval(0, 0, 14, RED, 7)
  )

const JUPITER_HAT =
  'M-84 4C-70 -4 -60 -2 -50 0C-54 -58 -34 -70 0 -70L22 -66L58 -62L50 0C60 -2 70 -4 84 4C70 26 40 28 0 28C-40 28 -70 26 -84 4Z'
const JUPITER = circle(0, -112, 170, 128)
const jupiterHead = (face: ToonFace, look: Look): string => {
  const f = faceParts(JUPITER_PLAN[face], look, {
    eyes: { x: 42, y: -124, r: 27 },
    mouth: { y: -32, s: 1 },
    skin: PAPER,
    brow: { k: 1.2 },
    cheeks: { x: 96, y: -78, r: 17 },
    edge: 150,
    chin: 0,
    turn: 10,
  })
  return (
    shape(JUPITER, PAPER) +
    inside(
      'jupiter-disc',
      JUPITER,
      fill('M-180 -226C-60 -212 60 -214 180 -226L180 -198C60 -186 -60 -184 -180 -198Z', SAND) +
        fill(
          'M-180 -60C-120 -68 -60 -52 0 -56C60 -62 120 -50 180 -60L180 -14C60 -4 -60 -2 -180 -14Z',
          SAND
        ) +
        line(
          'M-180 -198C-60 -184 60 -186 180 -198M-180 -60C-120 -68 -60 -52 0 -56C60 -62 120 -50 180 -60M-180 -14C-60 -2 60 -4 180 -14',
          INK,
          5
        ) +
        line('M-156 -146L-122 -144M-162 -128L-138 -127M126 -150L160 -152', INK, 5)
    ) +
    shape(JUPITER, 'none') +
    // the Great Red Spot sits where other people blush
    f.cheeks +
    oval(104, -78, 34, RED, 6, 23) +
    line('M86 -80C94 -91 114 -91 121 -80C117 -69 101 -69 99 -77', PAPER, 4) +
    f.eyes +
    f.brows +
    f.mouth +
    at(f.turn, -78, 1, () =>
      both(() =>
        fill('M-2 -8C14 -22 34 -12 44 -4C54 2 64 -4 62 -16C76 -4 66 18 46 16C26 16 8 14 -2 4Z')
      )
    ) +
    // a small hat with a boarding pass in the band
    at(
      62,
      -222,
      1,
      () =>
        line(JUPITER_HAT, PAPER, 20) +
        shape('M-50 6C-56 -58 -34 -70 0 -70C34 -70 56 -58 50 6Z', INK) +
        line('M-36 -12C-38 -38 -28 -52 -12 -56', PAPER, 5) +
        shape('M14 -4L22 -66L58 -62L48 2Z', WHITE, 6) +
        line('M29 -48L47 -46M27 -34L44 -32', RED, 5) +
        shape('M-51 -20C-20 -12 20 -12 51 -20L51 2C20 10 -20 10 -51 2Z', RED, 7) +
        shape('M-84 4C-60 -8 -50 2 0 6C50 2 60 -8 84 4C70 26 40 28 0 28C-40 28 -70 26 -84 4Z', INK),
      14
    ) +
    f.extra
  )
}

/* ----------------------------------------------------------------- moon */

const MOON_TORSO = torso(106)
const moonBody = (): string =>
  shape(MOON_TORSO, PINK) +
  inside(
    'moon-pajamas',
    MOON_TORSO,
    line('M0 60L0 370', INK, 6) +
      [
        [-70, 70],
        [-38, 118],
        [-84, 146],
        [-46, 190],
        [-84, 226],
        [-44, 262],
        [-80, 304],
        [-40, 336],
        [58, 84],
        [86, 128],
        [48, 158],
        [84, 200],
        [50, 236],
        [86, 276],
        [50, 312],
      ]
        .map(([x, y], i) =>
          i % 2
            ? line(`M${x - 8} ${y}L${x + 8} ${y}M${x} ${y - 8}L${x} ${y + 8}`, RED, 5)
            : fill(`M${x + 6} ${y - 13}a14 14 0 1 0 6 20a11 11 0 0 1 -6 -20z`, RED)
        )
        .join('')
  ) +
  [96, 150, 204, 258, 312].map((y) => oval(13, y, 6, WHITE, 5)).join('') +
  both(
    () =>
      shape('M2 58L32 -16C50 -10 60 4 60 20C56 44 34 54 14 60Z', PINK) +
      line('M14 48C32 44 46 36 48 20', RED, 5)
  )

const MOON_CAP = 'M-128 -190C-118 -300 40 -330 112 -238C40 -262 -70 -250 -128 -190Z'
const MOON = 'M115.7 -239.6A148 148 0 1 0 141.1 -61.6A90 90 0 1 1 115.7 -239.6Z'
const CAP_TAIL: readonly Knot[] = [
  [-26, -270, 40],
  [-106, -292, 33],
  [-172, -248, 21],
  [-190, -186, 11],
]
const moonHead = (face: ToonFace, look: Look): string => {
  const plan = FACE_PLAN[face]
  const spec = {
    eyes: { x: 33, y: -128, r: 24 },
    mouth: { y: -66, s: 0.82 },
    skin: WHITE,
    lid: SAND,
    cheeks: { x: 60, y: -88, r: 13 },
    edge: 74,
    chin: -22,
    turn: 6,
  }
  return (
    shape(MOON, WHITE) +
    oval(66, -36, 13, SAND, 5) +
    oval(28, -18, 7, SAND, 5) +
    oval(98, -66, 6, SAND, 4) +
    // the night cap hangs down behind her
    union(chain(CAP_TAIL), PINK, 8) +
    inside('moon-tail', chain(CAP_TAIL), ridges(CAP_TAIL, 4, RED, 11, 3)) +
    shape(MOON_CAP, PINK) +
    inside(
      'moon-cap',
      MOON_CAP,
      line(
        'M-78 -226C-84 -252 -78 -270 -68 -284M-22 -244C-28 -266 -24 -288 -14 -302M34 -250C32 -266 36 -280 44 -292',
        RED,
        11
      )
    ) +
    shape(MOON_CAP, 'none') +
    shape(
      'M-136 -186C-108 -260 20 -294 112 -252C124 -244 118 -226 104 -230C20 -246 -72 -222 -114 -168C-126 -158 -142 -170 -136 -186Z',
      RED
    ) +
    oval(-192, -160, 23, RED) +
    line('M-202 -166L-196 -150M-186 -172L-184 -158', PAPER, 4) +
    at(-51, 0, 1, () => {
      const f = faceParts(plan, look, spec)
      return (
        f.cheeks +
        ([-1, 1] as const)
          .map((s, i) =>
            plan.eyes[i] === 'open' || plan.eyes[i] === 'beam'
              ? at(
                  f.turn + s * spec.eyes.x,
                  spec.eyes.y,
                  spec.eyes.r / 20,
                  () => line('M17 -11L29 -19', INK, 6),
                  0,
                  s
                )
              : ''
          )
          .join('') +
        f.eyes +
        f.brows +
        f.mouth +
        f.extra
      )
    })
  )
}

/* ------------------------------------------------------------------ sun */

const sunBody = (): string =>
  shape(torso(116), WHITE) +
  shape('M-40 -10C-34 40 34 40 40 -10L30 -18L-30 -18Z', RED, 7) +
  // a shirt with the only word he needs
  [
    [INK, 34],
    [RED, 20],
  ]
    .map(
      ([color, k]) =>
        bar('M-82 214L-76 112L-46 170L-16 112L-10 214', String(color), Number(k)) +
        bar('M80 112L30 112L30 214L82 214M30 163L70 163', String(color), Number(k))
    )
    .join('')

/** Short, fat flames all round the head. */
const sunRays = (): string => {
  const N = 15
  const from = Math.PI * 0.82
  const step = (Math.PI * 1.36) / (N - 1)
  const p = (a: number, r: number): string => `${n(r * Math.cos(a))} ${n(-104 + r * Math.sin(a))}`
  let d = `M${p(from - step * 0.5, 104)}`
  for (let i = 0; i < N; i++) {
    const a = from + step * i
    const r = i % 2 ? 158 : 184
    d += `Q${p(a - step * 0.36, 150)} ${p(a + step * 0.1, r)}Q${p(a + step * 0.4, 148)} ${p(a + step * 0.5, 122)}`
  }
  return shape(`${d}L0 -104Z`, RED)
}

const sunHead = (face: ToonFace, look: Look): string =>
  sunRays() +
  oval(0, -104, 118, SAND) +
  drawFace(FACE_PLAN[face], look, {
    eyes: { x: 40, y: -98, r: 27 },
    mouth: { y: -36, s: 1.05 },
    skin: SAND,
    lid: PAPER,
    cheeks: { x: 78, y: -56, r: 16 },
    edge: 112,
    chin: 2,
    turn: 8,
  }) +
  // sunglasses pushed up
  at(
    0,
    -198,
    1,
    () =>
      line('M-104 22L-80 0M104 22L80 0', INK, 8) +
      both(
        () =>
          shape('M88 -20C62 -30 30 -30 10 -20C6 12 20 30 46 30C76 30 90 10 88 -20Z', INK) +
          line('M88 -20C62 -30 30 -30 10 -20C6 12 20 30 46 30C76 30 90 10 88 -20Z', PAPER, 3)
      ) +
      line('M-10 -14C-4 -20 4 -20 10 -14', INK, 9) +
      line('M-70 -10L-54 12M-54 -14L-44 0M30 -10L46 12M46 -14L56 0', PAPER, 6)
  )

/* ----------------------------------------------------------------- list */

const person = (
  body: () => string,
  head: (face: ToonFace, look: Look) => string,
  headBox: Box,
  shoulder: readonly [number, number],
  mouth: readonly [number, number],
  sleeve: string,
  skin: string,
  defs?: string
): ToonCharacter => ({
  body,
  head,
  headBox,
  shoulder,
  mouth,
  sleeve,
  skin,
  hand: 'hand',
  ...(defs ? { defs } : {}),
})

export const PLANETS: Record<ToonPlanet, ToonCharacter> = {
  sun: person(
    sunBody,
    sunHead,
    { x: -190, y: -290, w: 380, h: 310 },
    [90, 66],
    [0, -36],
    WHITE,
    SAND
  ),
  moon: person(
    moonBody,
    moonHead,
    { x: -220, y: -334, w: 366, h: 352 },
    [82, 66],
    [-51, -66],
    PINK,
    WHITE
  ),
  mercury: person(
    mercuryBody,
    mercuryHead,
    { x: -268, y: -308, w: 536, h: 328 },
    [86, 66],
    [0, -44],
    RED,
    PAPER
  ),
  venus: person(
    venusBody,
    venusHead,
    { x: -162, y: -292, w: 334, h: 312 },
    [80, 66],
    [0, -34],
    WHITE,
    PINK
  ),
  mars: person(
    marsBody,
    marsHead,
    { x: -128, y: -300, w: 326, h: 320 },
    [108, 70],
    [0, -34],
    RED,
    RED
  ),
  jupiter: person(
    jupiterBody,
    jupiterHead,
    { x: -176, y: -304, w: 352, h: 324 },
    [114, 72],
    [0, -38],
    'url(#jupiter-check)',
    PAPER,
    jupiterDefs
  ),
  saturn: person(
    saturnBody,
    saturnHead,
    { x: -220, y: -234, w: 440, h: 254 },
    [88, 66],
    [0, -22],
    INK,
    SAND
  ),
}
