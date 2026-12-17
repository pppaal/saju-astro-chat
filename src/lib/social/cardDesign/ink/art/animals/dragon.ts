// Dragon: the long East Asian dragon, side view. Antlered head with an open jaw, brow ridge and whiskers,
// a serpent body that rises and dips with a row of spines down the back and plates along the belly,
// clawed fore- and hind legs, and a flame-like tuft at the tail. Spines + antlers + legs keep it from
// reading as a snake at thumbnail size.
import { band, sample, sm, wedge, type P } from '../draw'
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const r1 = (v: number) => Math.round(v * 10) / 10
const SPINE: P[] = [
  [206, 192],
  [246, 230],
  [266, 290],
  [296, 342],
  [346, 362],
  [394, 336],
  [424, 286],
  [464, 254],
  [512, 262],
  [542, 306],
  [542, 362],
  [516, 402],
  [478, 412],
]
const width = (u: number) =>
  u < 0.7
    ? 25 + 3 * Math.sin(u * Math.PI)
    : 26 * Math.pow(Math.max(0, 1 - (u - 0.7) / 0.3), 0.8) + 5
const OUT = band(SPINE, width, 10)
const pts = sample(SPINE, 10)
function frame(i: number) {
  const a = pts[Math.max(0, i - 1)],
    b = pts[Math.min(pts.length - 1, i + 1)]
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L = Math.hypot(dx, dy) || 1
  return { c: pts[i], tx: dx / L, ty: dy / L, nx: -dy / L, ny: dx / L, u: i / (pts.length - 1) }
}
// spines on the back (the -n side), plates across the belly (the +n side)
let spines = ''
let plates = ''
for (let i = 4; i < pts.length - 8; i += 6) {
  const { c, tx, ty, nx, ny, u } = frame(i)
  const w = width(u)
  const bx = c[0] - nx * (w - 2),
    by = c[1] - ny * (w - 2)
  const h = 16 + 6 * Math.sin(u * Math.PI)
  spines += `M${r1(bx - tx * 9)} ${r1(by - ty * 9)} L${r1(bx - nx * h + tx * 6)} ${r1(by - ny * h + ty * 6)} L${r1(bx + tx * 9)} ${r1(by + ty * 9)} `
  if (i % 12 === 4) {
    const px = c[0] + nx * w,
      py = c[1] + ny * w
    plates += `M${r1(px)} ${r1(py)} L${r1(px - nx * w * 0.7 + tx * 4)} ${r1(py - ny * w * 0.7 + ty * 4)} `
  }
}
// scales: small arcs on the flank
let scales = ''
for (let i = 9; i < pts.length * 0.72; i += 12) {
  const { c, tx, ty, nx, ny } = frame(i)
  const q = (a: number, b: number) => `${r1(c[0] + tx * a + nx * b)} ${r1(c[1] + ty * a + ny * b)}`
  scales += `M${q(-8, -4)} Q${q(0, 8)} ${q(8, -4)} `
}
const HEAD: P[] = [
  [56, 168],
  [68, 150],
  [98, 144],
  [134, 130],
  [172, 126],
  [208, 144],
  [222, 176],
  [208, 206],
  [172, 216],
  [122, 214],
  [88, 212],
  [72, 206],
  [80, 196, 1],
  [120, 192],
  [150, 190, 1],
  [116, 184],
  [80, 180],
  [58, 178],
]
const leg = (pts: P[]) => sm(pts)
const FORE: P[] = [
  [236, 296],
  [208, 318],
  [190, 352],
  [178, 382],
]
const HIND: P[] = [
  [378, 352],
  [392, 386],
  [392, 420],
  [380, 444],
]
const claws = (x: number, y: number, dir: number) =>
  [-0.5, 0, 0.5]
    .map((k) => wedge([x, y], [x + Math.cos(dir + k) * 28, y + Math.sin(dir + k) * 28], 10, 3))
    .join(' ')

export const DRAGON: AnimalArt = {
  seed: 10,
  accent: [OUT, sm(HEAD, true), band(FORE, (u) => 12 - u * 4), band(HIND, (u) => 12 - u * 4)]
    .map((d) => `<path d="${d}"/>`)
    .join(''),
  ink: [
    `<path d="${spines}" fill="${C_DARK}" stroke-width="5"/>`,
    `<path d="${band(FORE, (u) => 12 - u * 4)}" stroke-width="7"/>`,
    `<path d="${band(HIND, (u) => 12 - u * 4)}" stroke-width="7"/>`,
    `<path d="${claws(178, 386, 2.2)} ${claws(378, 448, 2.0)}" fill="${C_DARK}" stroke-width="4"/>`,
    `<path d="${OUT}"/>`,
    `<path d="${plates}" stroke-width="5"/>`,
    `<path d="${scales}" stroke-width="4"/>`,
    // tail tuft, flame-like
    `<path d="${wedge([482, 410], [430, 386], 22, -8)} ${wedge([482, 412], [428, 430], 20, 8)} ${wedge([486, 414], [452, 452], 16, 6)}" fill="${C_DARK}" stroke-width="4"/>`,
    // mane: flicks streaming back from the head
    `<path d="${wedge([212, 150], [262, 150], 14, -6)} ${wedge([220, 172], [270, 182], 14, -6)} ${wedge([216, 196], [258, 214], 12, -6)}" fill="${C_DARK}" stroke-width="4"/>`,
    `<path d="${sm(HEAD, true)}"/>`,
    // antlers: two branched horns sweeping back
    `<path d="${sm([
      [170, 128],
      [196, 96],
      [232, 76],
      [272, 70],
    ])} ${sm([
      [200, 92],
      [198, 64],
    ])} ${sm([
      [234, 76],
      [246, 52],
    ])}"/>`,
    `<path d="${sm([
      [192, 134],
      [224, 110],
      [262, 102],
      [292, 106],
    ])} ${sm([
      [228, 108],
      [236, 86],
    ])}" stroke-width="7"/>`,
    // eye under a heavy brow, nostril curl, fang
    `<path d="${sm([
      [110, 158],
      [120, 150],
      [136, 150],
      [144, 156, 1],
      [130, 162],
      [110, 158, 1],
    ])}" stroke-width="5"/>`,
    `<circle cx="130" cy="156" r="5" fill="${C_DARK}" stroke="none"/>`,
    `<path d="${sm([
      [104, 144],
      [126, 136],
      [152, 140],
    ])}" stroke-width="6"/>`,
    `<path d="${sm([
      [78, 162],
      [72, 152],
      [82, 148],
      [88, 156],
    ])}" stroke-width="5"/>`,
    `<path d="M100 188 L104 202 L110 189" fill="${C_DARK}" stroke-width="3"/>`,
    // whiskers (barbels) streaming down and back
    `<path d="${sm([
      [70, 180],
      [48, 214],
      [54, 254],
      [84, 270],
    ])}" stroke-width="5"/>`,
    `<path d="${sm([
      [92, 214],
      [100, 246],
      [132, 262],
      [150, 290],
    ])}" stroke-width="4"/>`,
  ].join(''),
}
