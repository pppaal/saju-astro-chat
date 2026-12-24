import type { SignId } from '@/lib/destiny/twoReports/types'
import { Block, type P } from './block'
import { ageLines, hairOf } from './hair'
import { across as X, COLOURS, flip, FLOOR } from './look'
import {
  both,
  brow,
  cheekFold,
  ear,
  eye,
  face,
  grin,
  headPlace,
  mouth,
  neck,
  nose,
  shade,
  type FaceShape,
  type Place,
} from './parts'

const print = (b: Block) => b.svg(COLOURS)
const start = (seed: number) => new Block(seed)
const SAME: Place = (p) => [...p]
const SIDES = [1, -1] as const

/** Shoulders and chest with the opening for the neck. `wide` is half the width of the shoulders. */
function torso(wide: number, { top = 508, open = 88, dip = 56, slope = 62 } = {}): P[] {
  const right: P[] = [
    [360 + open, top, 1],
    [360 + open + 56, top + slope * 0.36],
    [360 + wide - 36, top + slope],
    [360 + wide - 4, top + slope + 58],
    [360 + wide + 12, FLOOR, 1],
  ]
  return [
    ...right,
    ...flip(right, 360).reverse(),
    [360 - open * 0.62, top + dip * 0.78],
    [360, top + dip],
    [360 + open * 0.62, top + dip * 0.78],
  ]
}
/** Something black, with a rim of paper so that it stays apart from the black behind it. */
const dark = (b: Block, shape: readonly P[], rim = 12) => {
  b.gap(shape, rim, true)
  b.ink(shape)
}
const cloth = (
  b: Block,
  shape: readonly P[],
  kind: 'paper' | 'light' | 'second',
  rim = 0,
  line = 7.5
) => {
  if (rim) b.gap(shape, rim + line * 2, true)
  b[kind](shape)
  b.ring(shape, line)
}

/** A round neckline with a knitted edge. */
function crew(
  b: Block,
  kind: 'paper' | 'light' | 'second',
  o: { top?: number; open?: number; deep?: number } = {}
) {
  const { top = 506, open = 90, deep = 58 } = o
  const inner: P[] = [
    [360 - open, top, 1],
    [360 - open * 0.6, top + deep * 0.72],
    [360, top + deep],
    [360 + open * 0.6, top + deep * 0.72],
    [360 + open, top, 1],
  ]
  const outer: P[] = [
    [360 + open + 20, top + 14, 1],
    [360 + open * 0.8, top + deep + 16],
    [360, top + deep + 38],
    [360 - open * 0.8, top + deep + 16],
    [360 - open - 20, top + 14, 1],
  ]
  b[kind]([...inner, ...outer])
  b.line(
    inner.map((p): P => [p[0], p[1]]),
    6.5
  )
  b.line(
    outer.map((p): P => [p[0], p[1]]),
    6.5
  )
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11
    const y = top + Math.sin(t * Math.PI) ** 0.8 * deep
    const x = 360 - open + 2 * open * t
    b.line(
      [
        [x, y + 7],
        [x + (t - 0.5) * 12, y + 30],
      ],
      3.2
    )
  }
}

/**
 * Twelve portraits, one for each sign that can stand opposite the rising sign. The line over each one
 * is what the old books say about that face; hair, clothes and pose are our own. `old` draws the same
 * person with grey hair and a few lines, for a reader over fifty.
 */
// prettier-ignore
export const FACES: Readonly<Record<SignId, (old?: boolean) => string>> = {
  // strong brow, strong chin
  aries(old = false) {
    const b = start(11)
    const m = headPlace({ x: 360, y: 256, turn: 0.14 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 112, temple: 124, cheek: 125, jaw: 117, jawAt: 124, chin: 68, chinAt: 197 }
    h.back(both([[0, -206], [78, -196], [134, -150], [158, -70], [164, 20], [178, 96], [164, 142], [118, 158], [70, 140, 1]]))
    neck(b, m, { chin: 197, half: 72 })
    cloth(b, torso(306, { dip: 62 }), 'second')
    crew(b, 'second')
    const jacket: P[] = [[262, 500, 1], [214, 526], [90, 568], [60, 624], [42, FLOOR, 1], [298, FLOOR, 1], [264, 610]]
    for (const s of [SAME, X]) {
      dark(b, s(jacket), 14)
      b.cut(s([[246, 522], [202, 560], [232, 590], [206, 612], [288, FLOOR]]), 6.5, { from: 0.5, to: 0.8 })
      b.cut(s([[104, 636], [112, 670], [110, FLOOR]]), 5)
      b.cut(s([[130, 586], [160, 574]]), 4.5)
      b.cut(s([[124, 604], [148, 595]]), 4.5)
    }
    for (const side of SIDES) ear(b, m, side)
    face(b, m, f)
    h.front([[-134, 10, 1], [-146, -60], [-134, -130], [-92, -186], [-10, -210], [80, -196], [134, -140], [148, -60], [136, 12, 1], [124, -44], [106, -86], [64, -114], [4, -126], [-34, -134, 1], [-56, -106], [-92, -80], [-116, -44]], 0.35)
    h.strands(0.35, 5, [[[-38, -138], [-42, -162], [-30, -188]], [[-20, -142], [40, -142], [92, -116], [124, -68]], [[-12, -162], [50, -164], [106, -130], [136, -76]], [[-56, -134], [-94, -102], [-121, -58]], [[-58, -158], [-106, -126], [-134, -74]]])
    for (const side of SIDES) {
      const s = (p: P[]) => (side === 1 ? p : flip(p))
      h.strands(0, 5, [s([[152, 44], [160, 92], [146, 136]]), s([[136, 66], [141, 104], [126, 142]])])
      brow(b, m, side, { thick: 20, thin: 10, arch: 6, slope: 5, y: -35, from: 19, to: 94 })
      eye(b, m, side, { look: [2, -1], fold: 0, up: 14 })
    }
    nose(b, m, { tip: 80, wide: 24 })
    mouth(b, m, { y: 123, wide: 48, lift: 10, lean: 4 })
    b.line(m([[1, 166], [3, 181]], 1), 5.5)
    cheekFold(b, m, -1, { x: 72, from: 70, to: 108 })
    shade(b, m, f, { count: 10 })
    if (old) ageLines(b, m, { folds: [1] })
    return print(b)
  },

  // square or oval face, broad forehead, large calm eyes
  taurus(old = false) {
    const b = start(23)
    const m = headPlace({ x: 360, y: 276, size: 0.98, turn: -0.12 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 122, temple: 131, cheek: 131, jaw: 121, jawAt: 116, chin: 64, chinAt: 190 }
    h.back([[-34, -196], [-44, -222], [-26, -246], [6, -252], [36, -240], [46, -214], [34, -192]])
    h.back(both([[0, -204], [66, -194], [118, -156], [142, -92], [140, -20], [130, 30, 1]]))
    neck(b, m, { chin: 190, half: 78 })
    cloth(b, torso(322, { top: 516 }), 'second')
    const roll: P[] = [[270, 472, 1], [256, 510], [260, 550], [300, 576], [360, 584], [420, 576], [460, 550], [464, 510], [450, 472, 1], [410, 496], [360, 504], [310, 496]]
    cloth(b, roll, 'second')
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.5) / 9
      const [x, dip] = [268 + 184 * t, Math.sin(t * Math.PI)]
      b.line([[x, 486 + dip * 20], [x + (t - 0.5) * 14, 514 + dip * 22], [x + (t - 0.5) * 6, 546 + dip * 30]], 5, { from: 0.4, to: 0.4 })
    }
    for (const s of [SAME, X])
      for (const [x, y] of [[330, 598], [288, 592], [242, 562], [200, 566], [158, 578], [116, 600]])
        b.line(s([[x, y], [x + 5, (y + FLOOR) / 2], [x + 1, FLOOR]]), 4.6, { from: 0.3, to: 1 })
    for (const side of SIDES) ear(b, m, side, 130)
    face(b, m, f)
    h.front([[-138, 4, 1], [-144, -60], [-134, -124], [-100, -176], [-46, -202], [0, -206], [46, -202], [100, -176], [134, -124], [144, -60], [138, 4, 1], [126, -44], [116, -92], [76, -126], [0, -138], [-76, -126], [-116, -92], [-126, -44]], 0.3)
    h.strands(0.3, 5, [[[-6, -142], [-6, -170], [-2, -198]], [[-52, -138], [-44, -168], [-24, -196]], [[44, -138], [38, -168], [22, -196]], [[-94, -118], [-82, -150], [-54, -182]], [[90, -118], [78, -150], [54, -182]], [[-122, -76], [-116, -116], [-92, -154]], [[122, -76], [116, -116], [92, -154]]])
    h.strands(0, 5, [[[-26, -206], [-24, -228], [-4, -240]], [[-4, -204], [2, -222], [22, -230]]])
    for (const side of SIDES) {
      brow(b, m, side, { thick: 15, thin: 9, arch: 7, slope: 7, y: -44, from: 26, to: 98 })
      eye(b, m, side, { x: 59, wide: 34, up: 17, down: 13, iris: 15.5, look: [-2, -1], lid: 8, fold: 11, corner: 4 })
    }
    nose(b, m, { tip: 78, wide: 24, side: 1 })
    mouth(b, m, { y: 120, wide: 50, lift: 9, lean: -2, width: 8 })
    cheekFold(b, m, 1, { x: 72, from: 72, to: 106 })
    shade(b, m, f, {})
    if (old) ageLines(b, m, { folds: [-1] })
    return print(b)
  },

  // lively, alert face
  gemini(old = false) {
    const b = start(37)
    const m = headPlace({ x: 364, y: 262, turn: 0.4, tilt: -6 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 108, temple: 118, cheek: 117, jaw: 100, jawAt: 118, chin: 46, chinAt: 194 }
    h.back([[-120, 40, 1], [-140, -30], [-138, -120], [-98, -182], [-20, -204], [60, -200], [118, -164], [140, -100], [138, -20], [126, 24, 1]])
    neck(b, m, { chin: 194, half: 66, slope: 30 })
    const shirt = torso(280, { top: 510 })
    b.light(shirt)
    for (let i = 0; i < 6; i++) for (const s of [SAME, X]) b.second(s([[300 - i * 38, i < 2 ? 630 : 538 + i * 9, 1], [320 - i * 38, i < 2 ? 640 : 540 + i * 7, 1], [324 - i * 38, FLOOR, 1], [304 - i * 38, FLOOR, 1]]))
    b.ring(shirt, 7.5)
    b.paper([[270, 502, 1], [360, 654, 1], [450, 502, 1], [404, 541], [360, 553], [316, 541]])
    b.line([[360, 648], [362, FLOOR]], 6, { to: 1 })
    for (const s of [SAME, X]) cloth(b, s([[276, 486, 1], [242, 522], [250, 616, 1], [352, 654, 1], [306, 578]]), 'light')
    b.ink([[376, 672, 1], [386, 670], [387, 681], [377, 683]])
    ear(b, m, -1, 118)
    face(b, m, f)
    h.front([[-128, 20, 1], [-144, -48], [-142, -120], [-104, -184], [-40, -216], [30, -224], [92, -208], [136, -164], [150, -108], [142, -54], [124, 6, 1], [118, -46], [104, -84], [92, -104, 1], [76, -88], [40, -98], [0, -128, 1], [-14, -104], [-60, -84], [-92, -92, 1], [-102, -56], [-112, -30]], 0.35)
    h.strands(0.35, 5.5, [[[-104, -58], [-116, -104], [-88, -154]], [[-84, -98], [-84, -138], [-44, -184]], [[-46, -100], [-30, -146], [30, -196]], [[8, -124], [34, -160], [88, -188]], [[34, -108], [62, -140], [114, -160]], [[82, -98], [104, -118], [130, -122]]])
    brow(b, m, -1, { thick: 13, thin: 6, arch: 13, slope: -1, y: -45, from: 24, to: 90 })
    brow(b, m, 1, { thick: 13, thin: 6, arch: 9, slope: 4, y: -36, from: 24, to: 90 })
    for (const side of SIDES) eye(b, m, side, { x: 55, wide: 28, up: 15, down: 11, iris: 13, look: [6, -1], fold: 9, spark: 'two', under: true })
    nose(b, m, { tip: 80, wide: 22 })
    grin(b, m, { y: 114, wide: 46, lift: 13, lean: 5, open: 25, teeth: 0.62 })
    cheekFold(b, m, -1, { x: 68, from: 72, to: 112 })
    cheekFold(b, m, 1, { x: 64, from: 72, to: 104 })
    shade(b, m, f, { count: 9, long: 28 })
    if (old) ageLines(b, m, { folds: [] })
    return print(b)
  },

  // round, soft face with a round chin
  cancer(old = false) {
    const b = start(41)
    const m = headPlace({ x: 358, y: 268, turn: -0.2, tilt: 3 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 118, temple: 133, cheek: 138, jaw: 124, jawAt: 108, chin: 60, chinAt: 184 }
    h.back(both([[0, -200], [82, -190], [142, -140], [166, -60], [158, 20], [130, 52, 1]]))
    neck(b, m, { chin: 184, half: 74, slope: 26 })
    dark(b, torso(292, { top: 516 }))
    const scarf: P[] = [[274, 476, 1], [242, 512], [250, 554], [300, 584], [366, 592], [432, 578], [476, 546], [474, 508], [444, 474, 1], [410, 502], [360, 512], [308, 502]]
    b.gap([[232, 500], [238, 556], [296, 594], [366, 603], [438, 588], [487, 552], [486, 500]], 14)
    cloth(b, scarf, 'second')
    b.line([[260, 520], [310, 546], [372, 552], [430, 538], [466, 512]], 5)
    b.line([[284, 566], [330, 568], [380, 576]], 4.5)
    const tail: P[] = [[396, 568, 1], [388, 624], [400, FLOOR, 1], [474, FLOOR, 1], [470, 624], [452, 556, 1]]
    cloth(b, tail, 'second', 8)
    b.line([[424, 588], [422, 640], [430, FLOOR]], 4.5, { to: 1 })
    b.line([[446, 596], [450, 650], [452, FLOOR]], 4, { to: 1 })
    for (const s of [SAME, X]) {
      b.cut(s([[140, 628], [150, 664], [144, FLOOR]]), 5)
      b.cut(s([[186, 566], [216, 554]]), 4.5)
    }
    b.cut([[340, 612], [344, 656], [342, FLOOR]], 5.5, { to: 1 })
    for (const y of [636, 680]) b.light([[322, y - 6], [329, y], [322, y + 7], [315, y]])
    face(b, m, f)
    h.front([[-140, 48, 1], [-162, 0], [-164, -72], [-130, -146], [-66, -192], [10, -204], [88, -184], [142, -132], [164, -58], [156, 12], [138, 52, 1], [130, 10], [126, -30], [104, -58, 1], [70, -52], [20, -66], [-24, -100], [-44, -128, 1], [-52, -96], [-86, -64], [-118, -50, 1], [-130, -14]], 0.35)
    h.strands(0.35, 5.5, [[[-40, -134], [-30, -162], [-4, -186]], [[-26, -122], [20, -92], [72, -74], [108, -72]], [[-18, -144], [36, -116], [92, -98], [134, -76]], [[4, -168], [62, -148], [116, -116], [146, -66]], [[-56, -130], [-90, -92], [-130, -62]], [[-60, -156], [-112, -118], [-148, -56]], [[-146, -34], [-152, 0], [-144, 26]], [[140, -34], [148, 0], [142, 28]]])
    for (const side of SIDES) {
      brow(b, m, side, { thick: 11, thin: 5, arch: 9, slope: 6, y: -36, from: 28, to: 90 })
      eye(b, m, side, { x: 58, wide: 28, up: 13, down: 9, iris: 13, look: [-3, -1], fold: 0, smile: 2, corner: 4 })
    }
    nose(b, m, { tip: 74, wide: 22, side: 1 })
    mouth(b, m, { y: 116, wide: 48, lift: 13, lean: 0 })
    for (const side of SIDES) cheekFold(b, m, side, { x: 74, from: 76, to: 104 })
    shade(b, m, f, { count: 7, from: 74, long: 28 })
    if (old) ageLines(b, m, { folds: [], forehead: false })
    return print(b)
  },

  // wide forehead, strong features, a big smile, full hair
  leo(old = false) {
    const b = start(53)
    const m = headPlace({ x: 360, y: 272, turn: 0.1, tilt: -2, size: 0.96 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 126, temple: 130, cheek: 128, jaw: 113, jawAt: 122, chin: 56, chinAt: 198 }
    const puff = (from: number, to: number, n: number, rx: number, ry: number, out: number, cy: number): P[] => {
      const p: P[] = []
      for (let i = 0; i < n; i++) {
        const at = (t: number, k: number): [number, number] => {
          const a = ((from + (to - from) * ((i + t) / n)) * Math.PI) / 180
          return [Math.sin(a) * rx * k, cy - Math.cos(a) * ry * k]
        }
        p.push([...at(0, 1), 1], at(0.3, out + (i % 3) * 0.015), at(0.72, out + (i % 2) * 0.02))
      }
      return p
    }
    h.back([...puff(-150, 150, 13, 184, 192, 1.13, -14), [104, 150, 1], [-104, 150, 1]])
    neck(b, m, { chin: 198, half: 74 })
    b.ink(torso(318, { top: 510, dip: 70 }))
    const shirt: P[] = [[254, 498, 1], [204, 524], [76, 566], [46, 624], [30, FLOOR, 1], [330, FLOOR, 1], [300, 620]]
    for (const s of [SAME, X]) {
      cloth(b, s(shirt), 'second')
      cloth(b, s([[262, 480, 1], [226, 530], [238, 616, 1], [324, 672, 1], [290, 580]]), 'second')
      b.line(s([[100, 640], [110, 676], [106, FLOOR]]), 5, { to: 1 })
      for (const [x, y, r] of [[82, 604, 0.5], [132, 588, -0.4], [186, 566, 0.7], [140, 640, 0.9], [196, 620, -0.6], [80, 662, -0.3], [160, 690, 0.2], [218, 672, 0.8], [272, 690, -0.5]]) {
        const [dx, dy] = [Math.cos(r) * 13, Math.sin(r) * 13]
        b.light(s([[x - dx, y - dy, 1], [x - dy * 0.42, y + dx * 0.42], [x + dx, y + dy, 1], [x + dy * 0.42, y - dx * 0.42]]))
      }
    }
    face(b, m, f)
    h.front([[-138, 30, 1], [-150, -50], [-140, -130], [-84, -190], [0, -206], [84, -190], [140, -130], [150, -50], [138, 30, 1], [136, -10], [122, -34, 1], [128, -62], [110, -84, 1], [104, -108], [78, -112, 1], [62, -134], [34, -124, 1], [12, -144], [-16, -128, 1], [-42, -140], [-62, -118, 1], [-94, -120], [-102, -92, 1], [-124, -76], [-122, -42, 1], [-134, -14]], 0.3)
    const curl = (x: number, y: number, r: number, a: number): P[] =>
      [-70, -30, 20, 75, 135, 200].map((d, i): P => {
        const t = ((a + d) * Math.PI) / 180
        const k = r * (1.25 - i * 0.17)
        return [x + Math.cos(t) * k, y + Math.sin(t) * k]
      })
    h.strands(0.15, 5.5, [
      ...[-54, -36, -18, 0, 18, 36, 54].map((d) => curl(Math.sin((d * Math.PI) / 180) * 150, -14 - Math.cos((d * Math.PI) / 180) * 164, 20, d - 60)),
      ...[74, 94, 114, 134].flatMap((d) => [d, -d].map((q) => curl(Math.sin((q * Math.PI) / 180) * 166, -14 - Math.cos((q * Math.PI) / 180) * 172, 18, q - 60))),
    ])
    for (const side of SIDES) {
      brow(b, m, side, { thick: 17, thin: 8, arch: 10, slope: 3, y: -40, from: 24, to: 96 })
      eye(b, m, side, { x: 57, wide: 30, up: 14, down: 9, iris: 13.5, look: [1, -1], fold: 0, smile: 3, corner: 2 })
    }
    nose(b, m, { tip: 78, wide: 27, width: 6.5 })
    grin(b, m, { y: 112, wide: 64, lift: 17, lean: 1, open: 40, teeth: 0.62 })
    for (const side of SIDES) cheekFold(b, m, side, { x: 82, from: 68, to: 106, width: 4.6 })
    shade(b, m, f, { count: 9, long: 28 })
    if (old) ageLines(b, m, { folds: [] })
    return print(b)
  },

  // neat, understated face with clear, bright eyes
  virgo(old = false) {
    const b = start(61)
    const m = headPlace({ x: 358, y: 256, turn: -0.28 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 108, temple: 117, cheek: 115, jaw: 99, jawAt: 116, chin: 44, chinAt: 192 }
    h.back(both([[0, -200], [64, -192], [112, -152], [134, -88], [132, -30], [120, 14, 1]]))
    neck(b, m, { chin: 192, half: 63 })
    cloth(b, torso(272, { top: 510, open: 84 }), 'second')
    b.light([[318, 574, 1], [360, 646, 1], [402, 574, 1]])
    b.line([[360, 590], [360, 640]], 5)
    for (const s of [SAME, X]) {
      cloth(b, s([[284, 486, 1], [262, 516], [292, 604, 1], [360, 568, 1], [312, 534]]), 'light')
      b.line(s([[258, 520], [300, 600], [360, 664]]), 6.5)
      b.line(s([[238, 526], [286, 612], [360, 690]]), 6.5)
      b.line(s([[132, 628], [140, 664], [136, FLOOR]]), 5, { to: 1 })
    }
    for (const side of SIDES) ear(b, m, side, 116)
    face(b, m, f)
    h.front([[-120, 26, 1], [-132, -46], [-130, -114], [-104, -168], [-58, -200], [-10, -216], [46, -218], [98, -198], [130, -152], [138, -90], [134, -36], [121, 26, 1], [116, -28], [112, -70], [96, -104, 1], [46, -110], [0, -126], [-46, -152, 1], [-68, -122], [-98, -92], [-112, -40]], 0.35)
    h.strands(0.35, 5, [[[-46, -156], [-40, -178], [-20, -200]], [[-30, -146], [10, -128], [60, -118], [102, -114]], [[-22, -166], [28, -148], [80, -138], [120, -116]], [[-6, -188], [46, -176], [94, -158], [128, -122]], [[-62, -156], [-92, -126], [-114, -82]], [[-64, -180], [-104, -146], [-126, -92]]])
    for (const side of SIDES) {
      brow(b, m, side, { thick: 10, thin: 5, arch: 6, slope: 2, y: -47, from: 27, to: 86 })
      eye(b, m, side, { x: 55, wide: 29, up: 15.5, down: 11, iris: 13.5, look: [-2, -1], lid: 6.5, fold: 0, spark: 'two' })
      const s = (q: P[]) => (side === 1 ? q : flip(q))
      b.ring(m(s([[15, -4], [24, -29], [55, -33], [88, -29], [96, -3], [88, 25], [56, 33], [25, 26]]), 0.9), 5.5)
      b.line(m(s([[95, -10], [108, -12], [117, -10]]), 0.8), 5.5, { from: 1, to: 1 })
    }
    b.line(m([[-15, -5], [0, -12], [15, -5]], 1), 5.5, { from: 1, to: 1 })
    nose(b, m, { tip: 78, wide: 19, width: 5.5, side: 1 })
    mouth(b, m, { y: 121, wide: 42, lift: 10, lean: -2, width: 6.5 })
    cheekFold(b, m, 1, { x: 66, from: 74, to: 108, width: 3.6 })
    shade(b, m, f, { count: 8, long: 26 })
    if (old) ageLines(b, m, { folds: [-1] })
    return print(b)
  },

  // oval face, fine even features
  libra(old = false) {
    const b = start(72)
    const m = headPlace({ x: 360, y: 258 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 112, temple: 121, cheek: 119, jaw: 100, jawAt: 112, chin: 42, chinAt: 195 }
    h.back([[0, -206], [64, -200], [118, -168], [142, -110], [140, -40], [120, 0, 1], [-120, 0, 1], [-140, -40], [-142, -110], [-118, -168], [-64, -200]])
    neck(b, m, { chin: 195, half: 64 })
    cloth(b, torso(284, { top: 510, open: 84 }), 'light')
    cloth(b, [[288, 488, 1], [284, 528], [310, 552], [360, 560], [410, 552], [436, 528], [432, 488, 1], [400, 512], [360, 518], [320, 512]], 'light')
    for (const s of [SAME, X]) {
      cloth(b, s([[270, 500, 1], [214, 524], [112, 566], [84, 622], [68, FLOOR, 1], [322, FLOOR, 1], [286, 600]]), 'second')
      cloth(b, s([[272, 498, 1], [226, 522], [198, 582, 1], [234, 588, 1], [218, 616, 1], [322, FLOOR, 1], [288, 600]]), 'second')
      b.line(s([[124, 636], [132, 668], [128, FLOOR]]), 5, { to: 1 })
    }
    for (const side of SIDES) ear(b, m, side, 120)
    face(b, m, f)
    h.front([[-117, 34, 1], [-128, -4], [-141, -58], [-134, -128], [-98, -184], [-40, -212], [30, -216], [92, -196], [134, -146], [144, -78], [131, -8], [118, 36, 1], [115, -8], [110, -44], [100, -78], [70, -104], [22, -122], [-34, -160, 1], [-62, -122], [-94, -88], [-108, -46], [-114, -6]], 0.2)
    for (const side of SIDES) {
      brow(b, m, side, { thick: 12, thin: 6, arch: 8, slope: 4, y: -37, from: 26, to: 90 })
      eye(b, m, side, { x: 55, wide: 29, up: 14, down: 10, iris: 13, look: [0, -1], fold: 9 })
    }
    h.strands(0.2, 5.2, [[[-34, -166], [-30, -186], [-10, -204]], [[-16, -156], [34, -134], [82, -112], [114, -72], [124, -30]], [[-8, -174], [46, -156], [96, -130], [130, -84], [133, -40]], [[10, -194], [66, -180], [114, -146], [142, -92]], [[-50, -158], [-82, -122], [-110, -86], [-121, -40]], [[-56, -178], [-96, -144], [-126, -100], [-132, -56]]])
    nose(b, m, { tip: 78, wide: 20, width: 5.5 })
    mouth(b, m, { y: 120, wide: 42, lift: 10, lean: 0 })
    shade(b, m, f, { count: 8, long: 26 })
    if (old) ageLines(b, m)
    return print(b)
  },

  // square, clear-cut face, magnetic eyes, defined lips
  scorpio(old = false) {
    const b = start(83)
    const m = headPlace({ x: 360, y: 254, turn: 0.16, nod: -0.25 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 114, temple: 124, cheek: 124, jaw: 119, jawAt: 128, chin: 56, chinAt: 192 }
    h.back(both([[0, -200], [70, -192], [120, -152], [140, -84], [136, 0], [128, 44], [130, 84], [112, 118, 1], [70, 120, 1]]))
    neck(b, m, { chin: 192, half: 74 })
    cloth(b, torso(284, { top: 510, dip: 64 }), 'second')
    b.line([[274, 512], [306, 556], [360, 574], [414, 556], [446, 512]], 6.5)
    b.line([[260, 520], [298, 574], [360, 594], [422, 574], [460, 520]], 6.5)
    for (const s of [SAME, X]) {
      dark(b, s([[264, 474, 1], [222, 506], [96, 556], [58, 618], [42, FLOOR, 1], [338, FLOOR, 1], [302, 620], [276, 552]]), 14)
      b.cut(s([[250, 498], [262, 566], [292, 638], [322, FLOOR]]), 5, { to: 1 })
      b.cut(s([[228, 512], [240, 572], [268, 640]]), 5)
      b.cut(s([[98, 632], [110, 668], [106, FLOOR]]), 5)
      b.cut(s([[132, 576], [164, 564]]), 4.5)
      b.cut(s([[158, 640], [206, 662]]), 5.5)
    }
    for (const side of SIDES) ear(b, m, side)
    face(b, m, f)
    h.front([[-130, 8, 1], [-144, -60], [-140, -136], [-98, -194], [-16, -220], [72, -212], [128, -164], [148, -84], [130, 8, 1], [122, -40], [112, -84], [84, -120], [40, -134, 1], [0, -122], [-44, -122], [-84, -104], [-112, -60]], 0.3)
    h.strands(0.3, 5.5, [[[30, -138], [18, -166], [-14, -192]], [[12, -132], [-20, -154], [-56, -172]], [[-18, -126], [-56, -138], [-92, -146]], [[-52, -118], [-88, -116], [-118, -106]], [[-88, -96], [-112, -86], [-130, -62]], [[46, -138], [50, -168], [34, -198]], [[60, -130], [80, -156], [84, -186]], [[82, -118], [108, -140], [120, -160]], [[102, -96], [124, -104], [134, -118]], [[118, -60], [130, -70], [138, -88]]])
    for (const side of SIDES) {
      brow(b, m, side, { thick: 14, thin: 6, arch: 10, slope: 0, y: -29, from: 22, to: 94 })
      eye(b, m, side, { x: 56, wide: 30, up: 11.5, down: 9.5, iris: 13.5, look: [1, -0.5], lid: 9, fold: 7, corner: 0 })
    }
    nose(b, m, { tip: 78, wide: 23 })
    const s = (p: P[]) => m(p, 1.15)
    b.line(s([[-38, 114], [-18, 106], [-7, 102], [1, 106], [9, 102], [20, 105], [39, 111]]), 5, { from: 0.4, to: 0.4 })
    b.line(s([[-47, 112], [-24, 117], [-8, 116], [1, 119], [10, 116], [24, 116], [49, 108]]), 7, { from: 0.4, to: 0.4 })
    b.line(s([[-32, 125], [-15, 134], [2, 137], [19, 133], [35, 122]]), 5.4, { from: 0.2, to: 0.2 })
    b.line(s([[53, 103], [57, 110], [54, 117]]), 3.8)
    b.line(s([[-52, 106], [-55, 113], [-52, 120]]), 3.8)
    b.line(m([[-10, 160], [2, 163], [14, 159]], 1.1), 4)
    cheekFold(b, m, 1, { x: 74, from: 74, to: 104, width: 4 })
    shade(b, m, f, { count: 10, long: 30 })
    if (old) ageLines(b, m, { folds: [-1] })
    return print(b)
  },

  // open, smiling, oval face, full hair
  sagittarius(old = false) {
    const b = start(97)
    const m = headPlace({ x: 356, y: 264, turn: -0.34, tilt: 5 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 112, temple: 121, cheek: 119, jaw: 101, jawAt: 116, chin: 44, chinAt: 195 }
    h.back([[-104, 78, 1], [-134, 70], [-148, 40], [-146, 8], [-162, -24], [-158, -66], [-170, -104], [-148, -156], [-96, -192], [-52, -220], [10, -228], [76, -222], [132, -194], [164, -148], [168, -102], [180, -62], [170, -22], [174, 16], [160, 60], [134, 84], [104, 84, 1]])
    neck(b, m, { chin: 195, half: 68, slope: 24 })
    cloth(b, torso(300, { top: 510 }), 'light')
    crew(b, 'light')
    for (const s of [SAME, X]) {
      cloth(b, s([[262, 498, 1], [206, 524], [96, 566], [66, 624], [50, FLOOR, 1], [310, FLOOR, 1], [272, 600]]), 'second')
      dark(b, s([[214, 516, 1], [252, 508, 1], [262, 600], [250, FLOOR, 1], [198, FLOOR, 1], [206, 600]]), 10)
      b.cut(s([[226, 528], [224, 610], [214, FLOOR]]), 4.5, { to: 1 })
      b.light(s([[196, 640, 1], [262, 634, 1], [264, 658, 1], [198, 664, 1]]))
      b.ring(s([[196, 640, 1], [262, 634, 1], [264, 658, 1], [198, 664, 1]]), 6)
      b.line(s([[108, 640], [118, 674], [114, FLOOR]]), 5, { to: 1 })
    }
    face(b, m, f)
    h.front([[-116, 60, 1], [-132, 40], [-130, 6], [-144, -26], [-140, -66], [-152, -102], [-132, -150], [-84, -186], [-46, -210], [10, -218], [72, -212], [122, -184], [152, -142], [156, -100], [166, -62], [156, -22], [158, 14], [142, 50], [120, 62, 1], [130, 28], [118, 2], [126, -30], [106, -56], [78, -66], [58, -96], [30, -108], [12, -138, 1], [-6, -110], [-36, -102], [-52, -76], [-92, -66], [-112, -40], [-108, -10], [-124, 16]], 0.35)
    h.strands(0.35, 5.5, [[[18, -144], [46, -122], [72, -110], [94, -84], [126, -64], [140, -34]], [[24, -166], [62, -150], [92, -130], [116, -98], [142, -80]], [[44, -192], [84, -178], [118, -150], [134, -118]], [[4, -142], [-20, -122], [-50, -110], [-72, -86], [-106, -74]], [[0, -164], [-34, -150], [-66, -124], [-94, -104], [-126, -94]], [[-10, -192], [-52, -176], [-90, -148], [-124, -124]], [[-126, -58], [-130, -36], [-116, -12], [-120, 14]], [[140, -12], [142, 14], [134, 36]]])
    h.strands(0, 5, [[[154, 26], [148, 54], [128, 70]]])
    for (const side of SIDES) {
      brow(b, m, side, { thick: 12, thin: 6, arch: 10, slope: 9, y: -45, from: 28, to: 92 })
      eye(b, m, side, { x: 55, wide: 29, up: 13, down: 8, iris: 13, look: [-3, -1], fold: 0, smile: 4, corner: 4 })
    }
    nose(b, m, { tip: 78, wide: 22, side: 1 })
    grin(b, m, { y: 111, wide: 52, lift: 16, lean: -2, open: 28, teeth: 0.7 })
    for (const side of SIDES) cheekFold(b, m, side, { x: 76, from: 66, to: 100 })
    shade(b, m, f, { count: 8, long: 26 })
    if (old) ageLines(b, m, { folds: [] })
    return print(b)
  },

  // fine, chiseled features, deep-set serious eyes
  capricorn(old = false) {
    const b = start(103)
    const m = headPlace({ x: 362, y: 256, turn: 0.36 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 106, temple: 115, cheek: 114, jaw: 95, jawAt: 122, chin: 42, chinAt: 199 }
    h.back(both([[0, -200], [70, -190], [114, -146], [130, -84], [126, -10], [116, 36, 1]]))
    neck(b, m, { chin: 199, half: 64, slope: 20 })
    dark(b, torso(286, { top: 512 }))
    const roll: P[] = [[288, 474, 1], [278, 516], [288, 548], [324, 566], [364, 570], [402, 564], [436, 546], [444, 514], [434, 474, 1], [402, 498], [360, 506], [320, 498]]
    b.gap([[270, 520], [282, 556], [324, 577], [364, 581], [404, 575], [444, 554], [454, 518]], 10)
    b.ink(roll)
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6
      const [x, dip] = [292 + 138 * t, Math.sin(t * Math.PI)]
      b.cut([[x, 490 + dip * 18], [x + (t - 0.5) * 10, 518 + dip * 16], [x + (t - 0.5) * 4, 540 + dip * 22]], 4.2)
    }
    for (const s of [SAME, X]) {
      const front: P[] = [[270, 508, 1], [212, 526], [110, 568], [80, 624], [64, FLOOR, 1], [308, FLOOR, 1], [276, 600]]
      b.gap(s([[318, FLOOR], [288, 606], [276, 560]]), 12, false)
      b.second(s(front))
      for (const x of [118, 166, 214, 262]) b.line(s([[x + 8, 566 - (x - 118) * 0.3], [x + 2, 636], [x, FLOOR]]), 9, { from: 1, to: 1 })
      for (const y of [606, 654]) b.line(s([[y > 630 ? 74 : 88, y + 8], [180, y], [y > 630 ? 292 : 276, y - 8]]), 9, { from: 1, to: 1 })
      b.ring(s(front), 7.5)
      cloth(b, s([[272, 500, 1], [232, 520], [200, 600, 1], [264, 640, 1], [290, 590]]), 'second')
    }
    for (const side of SIDES) ear(b, m, side, 116)
    face(b, m, f)
    h.front([[-120, 6, 1], [-132, -60], [-126, -128], [-86, -186], [-16, -212], [60, -204], [112, -166], [132, -100], [130, -40], [120, 6, 1], [112, -40], [106, -88, 1], [70, -104], [20, -106], [-36, -120], [-94, -98, 1], [-106, -46]], 0.35)
    h.strands(0.35, 5, [[[-84, -108], [-84, -140], [-60, -172]], [[-52, -122], [-46, -154], [-20, -188]], [[-16, -122], [-2, -156], [26, -190]], [[20, -112], [38, -146], [66, -178]], [[56, -110], [74, -138], [98, -160]], [[90, -104], [104, -124], [118, -132]], [[-114, -56], [-116, -84], [-106, -112]], [[114, -50], [120, -76], [118, -100]]])
    for (const side of SIDES) {
      const s = (p: P[]) => (side === 1 ? p : flip(p))
      b.line(m(s([[25, -23], [20, -12], [21, 0]])), 5, { from: 0.7, to: 0.15 })
      b.line(m(s([[84, -22], [92, -10], [93, 4]])), 3.6, { from: 0.4, to: 0.15 })
      brow(b, m, side, { thick: 13, thin: 6, arch: 7, slope: 4, y: -29, from: 22, to: 91 })
      eye(b, m, side, { x: 54, wide: 27, up: 11, down: 9, iris: 12, look: [3, -0.5], lid: 8, fold: 6, corner: 3, under: true })
    }
    nose(b, m, { tip: 82, wide: 19, width: 6, bridge: 10 })
    mouth(b, m, { y: 124, wide: 43, lift: 8, lean: 2, width: 7 })
    shade(b, m, f, { count: 6, from: 62, to: 128, long: 22, width: 4, side: -1 })
    b.line(m([[1, 170], [3, 183]], 1), 4.6)
    shade(b, m, f, { count: 10, from: 48, long: 32 })
    if (old) ageLines(b, m)
    return print(b)
  },

  // alert, sparkling eyes, full hair
  aquarius(old = false) {
    const b = start(113)
    const m = headPlace({ x: 360, y: 288, turn: 0.26, tilt: 2, size: 0.95 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 110, temple: 121, cheek: 119, jaw: 103, jawAt: 114, chin: 46, chinAt: 190 }
    h.back([[-120, 26, 1], [-134, -30], [-132, -90], [134, -90], [136, -30], [122, 26, 1]])
    neck(b, m, { chin: 190, half: 66 })
    cloth(b, torso(288, { top: 514 }), 'second')
    const zig = (y: number, h: number): P[] => Array.from({ length: 21 }, (_, i): P => [60 + i * 30, y + (i % 2 ? h : 0) + Math.abs(i - 10) * -1.2, 1])
    const inside = (y: number) => zig(y, 26).filter((p) => p[0] > (y < 610 ? 132 : 90) && p[0] < (y < 610 ? 590 : 630))
    b.line(inside(596), 8)
    b.gap(inside(622), 8)
    b.line(inside(648), 8)
    b.ring(torso(288, { top: 514 }), 7.5)
    crew(b, 'second', { top: 512 })
    for (const side of SIDES) ear(b, m, side, 120)
    face(b, m, f)
    h.front([[-126, 14, 1], [-136, -40], [-146, -84], [-164, -108], [-160, -138], [-140, -150, 1], [-152, -178], [-134, -204], [-108, -204, 1], [-104, -234], [-70, -246], [-42, -230, 1], [-22, -256], [22, -262], [48, -240, 1], [76, -258], [112, -244], [116, -212, 1], [148, -210], [166, -180], [152, -152, 1], [172, -128], [164, -96], [144, -66], [126, 14, 1], [118, -30], [106, -66, 1], [70, -72], [30, -92], [-10, -84], [-56, -92], [-108, -62, 1], [-116, -30]], 0.3)
    h.strands(0.3, 5.5, [[[-90, -88], [-104, -118], [-104, -150], [-126, -174]], [[-56, -102], [-74, -138], [-68, -180], [-84, -216]], [[-14, -98], [-32, -140], [-16, -188], [-26, -226]], [[24, -104], [14, -148], [38, -192], [36, -232]], [[56, -92], [58, -138], [86, -176], [90, -222]], [[84, -86], [94, -124], [124, -150], [138, -184]], [[108, -78], [122, -102], [148, -118]], [[-112, -74], [-128, -98], [-142, -124]], [[-34, -112], [-52, -148], [-44, -190]], [[42, -112], [44, -150], [66, -190]], [[-124, -36], [-128, -60], [-128, -80]], [[124, -30], [130, -50], [134, -66]]])
    for (const side of SIDES) {
      brow(b, m, side, { thick: 12, thin: 5, arch: 11, slope: 2, y: -41, from: 26, to: 90 })
      eye(b, m, side, { x: 56, wide: 31, up: 17, down: 13, iris: 16, look: [2, -1], lid: 6.5, fold: 8, spark: 'star' })
    }
    nose(b, m, { tip: 76, wide: 21 })
    mouth(b, m, { y: 117, wide: 46, lift: 12, lean: 5 })
    cheekFold(b, m, -1, { x: 68, from: 72, to: 104 })
    shade(b, m, f, { count: 8, long: 27 })
    if (old) ageLines(b, m, { folds: [1] })
    return print(b)
  },

  // large, dreamy eyes, soft features
  pisces(old = false) {
    const b = start(127)
    const m = headPlace({ x: 356, y: 262, turn: -0.3, tilt: 7, nod: 0.2 })
    const h = hairOf(b, m, old)
    const f: FaceShape = { forehead: 113, temple: 124, cheek: 125, jaw: 111, jawAt: 113, chin: 52, chinAt: 190 }
    h.back([[-100, 60, 1], [-124, 70], [-138, 60], [-134, 10], [-148, -40], [-142, -108], [-98, -174], [-20, -204], [66, -200], [130, -160], [158, -94], [152, -32], [164, 20], [158, 80], [142, 122], [110, 140], [82, 130, 1]])
    neck(b, m, { chin: 190, half: 72, slope: 22 })
    cloth(b, torso(276, { top: 512 }), 'light')
    b.line([[360, 580], [360, FLOOR]], 5, { to: 1 })
    for (const s of [SAME, X]) {
      cloth(b, s([[268, 494, 1], [220, 520], [118, 566], [92, 624], [76, FLOOR, 1], [336, FLOOR, 1], [300, 620]]), 'second')
      cloth(b, s([[272, 484, 1], [222, 524], [214, 604], [262, 672], [330, FLOOR, 1], [352, FLOOR, 1], [316, 620], [290, 550]]), 'second')
      b.line(s([[240, 552], [250, 610], [292, 668]]), 4.4, { from: 0.2, to: 0.2 })
      b.line(s([[130, 636], [140, 668], [136, FLOOR]]), 5, { to: 1 })
    }
    ear(b, m, -1, 122)
    face(b, m, f)
    h.front([[-128, 8, 1], [-140, -44], [-132, -112], [-90, -170], [-16, -200], [74, -194], [132, -148], [154, -80], [146, -20], [156, 30], [148, 82], [128, 118, 1], [132, 70], [122, 16], [120, -34], [84, -90], [28, -130], [-24, -142, 1], [-42, -110], [-80, -78], [-106, -44], [-116, -10]], 0.35)
    h.strands(0.35, 5.5, [[[-20, -146], [-8, -166], [20, -184]], [[-8, -140], [50, -116], [100, -70], [128, -14], [130, 30]], [[10, -158], [74, -134], [120, -86], [140, -26], [140, 20]], [[30, -180], [88, -158], [130, -112], [146, -70]], [[-36, -140], [-62, -104], [-104, -70], [-118, -30]], [[-46, -160], [-88, -128], [-126, -84], [-130, -34]], [[142, 34], [144, 66], [136, 98]]])
    h.strands(0, 5, [[[150, 44], [146, 88], [124, 122]], [[-134, 30], [-128, 50], [-116, 60]]])
    for (const side of SIDES) {
      brow(b, m, side, { thick: 13, thin: 7, arch: 8, slope: 9, y: -46, from: 27, to: 94 })
      eye(b, m, side, { x: 58, wide: 34, up: 13, down: 14, iris: 16.5, look: [-4, -2], lid: 8.5, fold: 14, corner: 7, spark: 'two' })
    }
    nose(b, m, { tip: 74, wide: 19, width: 5.5, side: 1 })
    mouth(b, m, { y: 116, wide: 40, lift: 9, lean: -2, width: 7 })
    shade(b, m, f, { count: 7, from: 66, long: 26 })
    if (old) ageLines(b, m)
    return print(b)
  },
}
