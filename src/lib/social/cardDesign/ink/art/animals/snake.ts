// Snake: forepart raised in an S, head held level, the rest of the body in a loose coil on the ground.
// One even band around a traced centre line, a row of diamonds down the spine and a belly line along the
// underside (reads as snake skin, not worm segments); a long head with a brow scale and a forked tongue.
import { band, sample, sm, type P } from '../draw'
import { C_DARK } from '../svg'
import type { AnimalArt } from './types'

const SPINE: P[] = [
  [168, 204],
  [204, 222],
  [228, 262],
  [224, 314],
  [190, 360],
  [176, 410],
  [206, 450],
  [290, 470],
  [392, 468],
  [464, 440],
  [486, 394],
  [460, 354],
  [408, 352],
  [374, 382],
  [382, 414],
  [410, 418],
]
const width = (u: number) =>
  u < 0.08
    ? 16 + u * 80
    : u < 0.55
      ? 23
      : 23 * Math.pow(Math.max(0, 1 - (u - 0.55) / 0.45), 0.9) + 1.5
const OUT = band(SPINE, width, 10)

const pts = sample(SPINE, 10)
const r1 = (v: number) => Math.round(v * 10) / 10
function along(i: number) {
  const a = pts[Math.max(0, i - 1)],
    b = pts[Math.min(pts.length - 1, i + 1)]
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L = Math.hypot(dx, dy) || 1
  return { c: pts[i], tx: dx / L, ty: dy / L, nx: -dy / L, ny: dx / L, u: i / (pts.length - 1) }
}
let diamonds = ''
for (let i = 6; i < pts.length * 0.86; i += 7) {
  const { c, tx, ty, nx, ny, u } = along(i)
  const s = Math.min(1, width(u) / 23)
  const q = (a: number, b: number) =>
    `${r1(c[0] + tx * a * s + nx * b * s)} ${r1(c[1] + ty * a * s + ny * b * s)}`
  diamonds += `M${q(-13, 0)} L${q(0, 9)} L${q(13, 0)} L${q(0, -9)} Z `
}
// belly line: a stroke along the inside edge of the band
const belly = sm(
  pts
    .filter((_, i) => i % 3 === 0 && i > 3 && i < pts.length * 0.8)
    .map((p, k, arr) => {
      const i = pts.indexOf(p)
      const { nx, ny, u } = along(i)
      const off = -width(u) * 0.55
      return [p[0] + nx * off, p[1] + ny * off] as const
    })
)
const HEAD: P[] = [
  [80, 204],
  [88, 190],
  [110, 180],
  [144, 180],
  [166, 190],
  [172, 206],
  [160, 218],
  [130, 222],
  [100, 218],
  [84, 212],
]

export const SNAKE: AnimalArt = {
  seed: 11,
  accent: [OUT, sm(HEAD, true)].map((d) => `<path d="${d}"/>`).join(''),
  ink: [
    `<path d="${OUT}"/>`,
    `<path d="${diamonds}" fill="${C_DARK}" stroke="none"/>`,
    `<path d="${belly}" stroke-width="4"/>`,
    `<path d="${sm(HEAD, true)}"/>`,
    // brow scale over the eye, eye, mouth line
    `<path d="${sm([
      [110, 188],
      [124, 182],
      [140, 186],
    ])}" stroke-width="5"/>`,
    `<circle cx="124" cy="195" r="6" fill="${C_DARK}" stroke="none"/>`,
    `<path d="${sm([
      [86, 208],
      [116, 210],
      [150, 206],
    ])}" stroke-width="4"/>`,
    // forked tongue
    `<path d="M80 206 L52 208 L38 196 M52 208 L40 222" stroke-width="4"/>`,
  ].join(''),
}
