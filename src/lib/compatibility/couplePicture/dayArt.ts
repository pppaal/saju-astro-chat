// The ten pictures of a birth day (saju: the ten day letters), drawn as one family: one box, one pen,
// one second ink that prints a little beside the line. Drawn with the helpers of our Instagram cards
// and printed on the same colour fields, so a couple's picture looks like one of our posts.
//
// Server and scripts only: the page shows the files that scripts/site/day-art.ts makes from this.
import { sm, type P } from '@/lib/social/cardDesign/ink/art/draw'
import { C_DARK, C_PAPER, plate, starPath } from '@/lib/social/cardDesign/ink/art/svg'
import type { DayPicture } from '../coupleReport/types'
import { DAY_FIELDS } from './fields'

/** The box every drawing stands in. */
const BOX = 400
const PEN = 11

const line = (d: string, width?: number) =>
  `<path d="${d}"${width ? ` stroke-width="${width}"` : ''}/>`
const filled = (d: string, colour: string) => `<path d="${d}" fill="${colour}"/>`

/** A petal or leaf from `from` to `to`, `width` wide at its fullest place. */
function leaf(
  from: readonly [number, number],
  to: readonly [number, number],
  width: number,
  fullest = 0.55
): string {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const length = Math.hypot(dx, dy)
  const [nx, ny] = [-dy / length, dx / length]
  const at = (u: number, side: number): P => [
    from[0] + dx * u + nx * side * width,
    from[1] + dy * u + ny * side * width,
  ]
  return sm(
    [
      [from[0], from[1], 1],
      at(fullest * 0.55, 0.38),
      at(fullest, 0.5),
      at(fullest + (1 - fullest) * 0.62, 0.36),
      [to[0], to[1], 1],
      at(fullest + (1 - fullest) * 0.62, -0.36),
      at(fullest, -0.5),
      at(fullest * 0.55, -0.38),
    ],
    true
  )
}

const around = (cx: number, cy: number, r: number, degrees: number): [number, number] => {
  const a = (degrees * Math.PI) / 180
  return [cx + Math.sin(a) * r, cy - Math.cos(a) * r]
}

interface Drawing {
  /** Flat shapes in the second ink. */
  tint: string
  /** The pen. */
  pen: string
  seed: number
}

const CROWN: P[] = [
  [200, 26],
  [240, 34],
  [262, 66],
  [258, 88, 1],
  [296, 92],
  [320, 124],
  [306, 162],
  [282, 172, 1],
  [286, 204],
  [252, 224],
  [204, 214, 1],
  [166, 228],
  [124, 208],
  [120, 174, 1],
  [88, 160],
  [80, 122],
  [106, 92],
  [142, 90, 1],
  [138, 60],
  [162, 34],
]

const PETALS = Array.from({ length: 8 }, (_, i) => {
  const angle = i * 45 + 8
  return leaf(around(200, 138, 30, angle), around(200, 138, i % 2 ? 90 : 96, angle), 50, 0.62)
})
const FLOWER_LEAVES = [leaf([204, 296], [116, 250], 40, 0.5), leaf([204, 276], [288, 226], 40, 0.5)]

const SUN_RAYS = Array.from({ length: 16 }, (_, i) => {
  const [x0, y0] = around(200, 184, 102, i * 22.5)
  const [x1, y1] = around(200, 184, i % 2 ? 124 : 144, i * 22.5)
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)}`
}).join(' ')

const FLAME: P[] = [
  [204, 62, 1],
  [222, 96],
  [236, 126],
  [230, 156],
  [204, 172],
  [176, 160],
  [168, 132],
  [184, 104],
]
const DISH: P[] = [
  [108, 312, 1],
  [122, 336],
  [160, 350],
  [200, 353],
  [240, 350],
  [278, 336],
  [292, 312, 1],
]
const WAX =
  'M166 312 L166 206 C166 196 178 194 182 204 C186 216 196 216 200 204 C204 194 216 194 220 204 C222 210 234 206 234 212 L234 312 Z'

const RIDGE: P[] = [
  [34, 300, 1],
  [82, 226],
  [124, 146],
  [158, 92],
  [176, 84],
  [196, 108],
  [232, 178],
  [260, 216],
  [288, 182],
  [306, 172],
  [328, 200],
  [368, 300, 1],
]

const BED: P[] = [
  [40, 344, 1],
  [66, 286],
  [124, 252],
  [200, 242],
  [276, 252],
  [334, 286],
  [360, 344, 1],
]
const sprout = (x: number, y: number, size: number) => ({
  stem: `M${x} ${y} C${x - 2} ${y - size * 0.3} ${x + 2} ${y - size * 0.5} ${x} ${y - size * 0.66}`,
  leaves: [
    leaf([x, y - size * 0.42], [x - size * 0.5, y - size * 0.86], size * 0.3, 0.55),
    leaf([x, y - size * 0.56], [x + size * 0.5, y - size * 1.04], size * 0.3, 0.55),
  ],
})
const SPROUTS = [sprout(88, 274, 104), sprout(200, 242, 168), sprout(312, 274, 104)]

const ANVIL: P[] = [
  [44, 200, 1],
  [92, 196],
  [126, 190, 1],
  [330, 190, 1],
  [330, 222, 1],
  [284, 228],
  [256, 250],
  [252, 280],
  [276, 304],
  [310, 318, 1],
  [310, 342, 1],
  [112, 342, 1],
  [112, 318, 1],
  [146, 304],
  [168, 280],
  [164, 250],
  [136, 232],
  [88, 224],
]
const HAMMER_HEAD = 'M150 88 L196 62 L232 126 L186 152 Z'

const CLOUD: P[] = [
  [96, 204],
  [68, 180],
  [74, 144],
  [112, 128],
  [130, 90],
  [176, 66],
  [226, 76],
  [252, 110],
  [300, 108],
  [334, 142],
  [330, 184],
  [298, 206],
]
const drop = (x: number, y: number, s = 1) =>
  `M${x} ${y} C${x + 13 * s} ${y + 21 * s} ${x + 15 * s} ${y + 39 * s} ${x} ${y + 41 * s} C${x - 15 * s} ${y + 39 * s} ${x - 13 * s} ${y + 21 * s} ${x} ${y} Z`
const DROPS = [drop(112, 236), drop(204, 240), drop(290, 236), drop(158, 288), drop(248, 290)]

const RIVER_LEFT: P[] = [
  [214, 142],
  [168, 164],
  [160, 190],
  [206, 216],
  [214, 246],
  [140, 280],
  [66, 330],
  [48, 366],
]
const RIVER_RIGHT: P[] = [
  [336, 366],
  [330, 318],
  [340, 268],
  [330, 222],
  [262, 194],
  [222, 176],
  [226, 160],
  [240, 142],
]

const DRAWINGS: Record<DayPicture, Drawing> = {
  tree: {
    seed: 11,
    tint: line(sm(CROWN, true)),
    pen:
      line('M178 350 C188 318 188 268 187 220 M226 350 C214 318 213 268 215 220') +
      line('M187 276 C174 264 164 250 156 230 M214 266 C226 256 236 244 242 228', 9) +
      line(sm(CROWN, true)) +
      line(
        'M172 78 q15 -15 30 0 M118 130 q15 -15 30 0 M232 122 q15 -15 30 0 M176 146 q15 -15 30 0 M212 186 q15 -15 30 0',
        7
      ) +
      line('M74 352 L330 352') +
      line('M128 374 L276 374', 7),
  },
  flower: {
    seed: 23,
    tint: [...PETALS, ...FLOWER_LEAVES].map((d) => line(d)).join(''),
    pen:
      line('M202 234 C198 266 206 300 202 340') +
      FLOWER_LEAVES.map((d) => line(d)).join('') +
      PETALS.map((d) => line(d)).join('') +
      `<circle cx="200" cy="138" r="26" fill="${C_PAPER}"/>` +
      line('M191 132 l1 1 M208 134 l1 1 M198 148 l1 1', 9) +
      line('M40 344 L176 344 M232 344 L360 344') +
      line('M176 344 L190 356 L182 376 M232 344 L220 358 L230 376', 7) +
      line('M96 344 L78 376 M306 344 L324 376', 7),
  },
  sun: {
    seed: 31,
    tint: '<circle cx="200" cy="184" r="78"/>',
    pen:
      '<circle cx="200" cy="184" r="78"/>' +
      line(SUN_RAYS) +
      line('M152 176 C156 152 174 138 198 136', 7) +
      line('M44 350 L356 350') +
      line('M104 372 L296 372', 7),
  },
  candle: {
    seed: 47,
    tint: line(sm(FLAME, true)) + line(`${sm(DISH)} Z`),
    pen:
      line(WAX) +
      line('M203 200 L203 178', 8) +
      line(sm(FLAME, true)) +
      line(`${sm(DISH)} Z`) +
      line('M286 326 C322 316 330 352 296 350 C288 350 280 346 274 342', 9) +
      line('M136 84 L116 70 M126 128 L100 128 M270 84 L290 70 M280 128 L306 128', 8) +
      line('M60 372 L340 372', 7),
  },
  mountain: {
    seed: 53,
    tint: line(sm(RIDGE, true)),
    pen:
      line(sm(RIDGE)) +
      line('M122 152 L148 176 L172 150 L196 178 L216 152', 8) +
      line('M234 184 L252 206 M300 212 L314 232', 8) +
      line('M22 302 L378 302') +
      line('M66 334 L334 334', 8) +
      line('M130 364 L270 364', 8),
  },
  garden: {
    seed: 61,
    tint: line(`${sm(BED)} Z`),
    pen:
      line(`${sm(BED)} Z`) +
      line(
        'M150 250 C132 280 118 314 110 342 M250 250 C268 280 282 314 290 342 M200 246 L200 342',
        7
      ) +
      SPROUTS.map(
        ({ stem, leaves }) => leaves.map((d) => filled(d, C_PAPER)).join('') + line(stem)
      ).join('') +
      line('M60 372 L340 372', 7),
  },
  steel: {
    seed: 71,
    tint: line(sm(ANVIL, true)),
    pen:
      line(sm(ANVIL, true)) +
      line('M126 192 L126 226', 7) +
      filled(HAMMER_HEAD, C_PAPER) +
      line('M215 96 L334 28') +
      line('M136 164 L108 146 M150 134 L128 106 M244 164 L270 152 M250 130 L274 110', 8) +
      line('M60 368 L340 368', 7),
  },
  jewel: {
    seed: 83,
    tint:
      line('M126 104 L78 170 L156 170 Z') +
      line('M200 104 L156 170 L244 170 Z') +
      line('M156 170 L200 330 L78 170 Z') +
      line('M274 104 L322 170 L244 170 Z'),
    pen:
      line('M126 104 L274 104 L322 170 L200 330 L78 170 Z') +
      line(
        'M78 170 L322 170 M126 104 L156 170 L200 104 L244 170 L274 104 M156 170 L200 330 L244 170',
        8
      ) +
      `<path d="${starPath(332, 88, 4, 26, 7)}" fill="${C_DARK}" stroke-width="3"/>` +
      `<path d="${starPath(76, 268, 4, 20, 6)}" fill="${C_DARK}" stroke-width="3"/>` +
      `<path d="${starPath(318, 278, 4, 15, 5)}" fill="${C_DARK}" stroke-width="3"/>` +
      line('M130 364 L270 364', 8),
  },
  river: {
    seed: 97,
    tint: line(`${sm(RIVER_LEFT)} L${sm(RIVER_RIGHT).slice(1)} Z`),
    pen:
      line('M26 142 L374 142') +
      line(
        'M46 140 C78 88 116 72 146 112 C154 122 160 130 166 140 M150 118 C186 62 244 50 290 104 C300 116 308 128 314 140'
      ) +
      line(sm(RIVER_LEFT)) +
      line(sm(RIVER_RIGHT)) +
      line(
        'M236 220 q16 -11 32 0 q16 11 32 0 M196 278 q18 -12 36 0 q18 12 36 0 M120 336 q20 -13 40 0 q20 13 40 0 M240 332 q16 -11 32 0',
        8
      ) +
      line(
        'M62 252 C62 232 56 214 46 200 M66 252 C67 226 70 206 76 188 M70 252 C76 236 86 222 98 214 M48 254 L86 254',
        8
      ),
  },
  rain: {
    seed: 101,
    tint: line(sm(CLOUD, true)) + DROPS.map((d) => line(d)).join(''),
    pen:
      line(sm(CLOUD, true)) +
      line('M130 132 C134 112 150 100 170 100 M262 142 C274 134 288 134 298 142', 7) +
      DROPS.map((d) => line(d)).join('') +
      line('M66 356 L148 356 M184 356 L336 356') +
      line('M126 376 L250 376', 7),
  },
}

type Dot = [x: number, y: number]

/** Leaves out the points of a pen line that nobody would miss: a file becomes a third as big. */
function thin(dots: Dot[], tolerance: number): Dot[] {
  if (dots.length < 3) return dots
  const [ax, ay] = dots[0]
  const [bx, by] = dots[dots.length - 1]
  const length = Math.hypot(bx - ax, by - ay)
  let far = 0
  let at = 0
  for (let i = 1; i < dots.length - 1; i++) {
    const [x, y] = dots[i]
    const off =
      length < 0.01
        ? Math.hypot(x - ax, y - ay)
        : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length
    if (off > far) [far, at] = [off, i]
  }
  if (far <= tolerance) return [dots[0], dots[dots.length - 1]]
  return [
    ...thin(dots.slice(0, at + 1), tolerance).slice(0, -1),
    ...thin(dots.slice(at), tolerance),
  ]
}

const thinLines = (svg: string) =>
  svg.replace(/M[\d. -]+(?:L[\d. -]+){3,}/g, (d) => {
    const dots = d
      .slice(1)
      .split('L')
      .map((dot) => dot.trim().split(' ').map(Number) as Dot)
    return `M${thin(dots, 0.4)
      .map((dot) => dot.join(' '))
      .join('L')}`
  })

export interface TileOptions {
  /** Height and width written into the file. The drawing itself has no size. */
  size?: number
  /** Without the colour field: for a surface that already has this colour. */
  bare?: boolean
}

/**
 * One picture as an SVG. The colour field reaches far beyond the box, so the same file fills a wide or
 * a tall frame and the drawing stays in the middle, never cut and never stretched.
 */
export function dayArtSvg(
  picture: DayPicture,
  { size = BOX, bare = false }: TileOptions = {}
): string {
  const { field, pen, tint } = DAY_FIELDS[picture]
  const drawing = DRAWINGS[picture]
  const svg = thinLines(
    plate({
      w: BOX,
      h: BOX,
      accent: drawing.tint,
      ink: drawing.pen,
      inks: { ink: pen, accent: tint, paper: field, dark: pen },
      stroke: PEN,
      seed: drawing.seed,
      wobble: 3,
      register: 'translate(9 8)',
    })
  ).replace(`width="${BOX}" height="${BOX}"`, `width="${size}" height="${size}"`)
  if (bare) return svg
  const ground = `<rect x="${-BOX * 4}" y="${-BOX * 4}" width="${BOX * 9}" height="${BOX * 9}" fill="${field}"/>`
  return svg.replace(/^(<svg[^>]*>)/, `$1${ground}`)
}
