// Head, neck and features as parts, in measures of one head: 0,0 is the middle between the eyes, the
// face is about 250 wide, the chin at 190, the top of the head at -190. Light comes from the left.
import type { Block, P } from './block'
import { flip } from './look'

export type Place = (points: readonly P[], depth?: number) => P[]

interface HeadPlace {
  x: number
  y: number
  size?: number
  /** Degrees; positive leans to the right of the picture. */
  tilt?: number
  /** -1 to 1: how far the face looks to the left or the right of the picture. */
  turn?: number
  /** -1 to 1: chin down or up. */
  nod?: number
}

/** Puts head points into the picture. A turned head moves what is in front more than what is at the edge. */
export function headPlace({ x, y, size = 1, tilt = 0, turn = 0, nod = 0 }: HeadPlace): Place {
  const a = (tilt * Math.PI) / 180
  const [cos, sin] = [Math.cos(a) * size, Math.sin(a) * size]
  return (points, depth = 1) =>
    points.map((p) => {
      const front = Math.sqrt(Math.max(0, 1 - (p[0] / 138) ** 2)) * depth
      const px = p[0] + turn * 30 * front
      const py = p[1] - nod * 22 * front
      const q: [number, number] = [
        x + px * cos - (py - 60) * sin,
        y + px * sin + (py - 60) * cos + 60 * size,
      ]
      return p.length === 3 ? [q[0], q[1], 1] : q
    })
}

/** A closed outline from its right half, top to bottom. */
export const both = (half: readonly P[]): P[] => [...half, ...flip(half).reverse()]

/** Half the width of the face at each height. */
export interface FaceShape {
  forehead: number
  temple: number
  cheek: number
  jaw: number
  /** Height of the corner of the jaw. */
  jawAt: number
  chin: number
  chinAt: number
}

/** The right half of the face from the top of the head to the point of the chin. */
function faceHalf(f: FaceShape): P[] {
  return [
    [0, -150],
    [f.forehead * 0.62, -138],
    [f.forehead, -88],
    [f.temple, -24],
    [f.cheek, 44],
    [f.jaw, f.jawAt],
    [(f.jaw + f.chin) / 2 + 3, (f.jawAt + f.chinAt) / 2 + 8],
    [f.chin, f.chinAt - 8],
    [f.chin * 0.42, f.chinAt],
  ]
}

interface Brow {
  /** Height over the eye line at the inner end. */
  y?: number
  /** Thickness at the inner end and at the outer end. */
  thick?: number
  thin?: number
  /** How much the middle rises, and how much lower or higher the outer end is. */
  arch?: number
  slope?: number
  from?: number
  to?: number
}

export function brow(b: Block, m: Place, side: 1 | -1, o: Brow = {}) {
  const { y = -34, thick = 13, thin = 5, arch = 9, slope = 3, from = 25, to = 90 } = o
  const mid = from + (to - from) * 0.52
  const shape: P[] = [
    [from, y - thick / 2, 1],
    [(from + mid) / 2, y - thick / 2 - arch * 0.75],
    [mid, y - thick / 2 - arch],
    [to, y + slope, 1],
    [mid + 4, y - arch + thin + (thick - thin) * 0.32],
    [from + 1, y + thick / 2, 1],
  ]
  b.ink(m(side === 1 ? shape : flip(shape)))
}

interface Eye {
  /** Middle of the eye from the middle of the face. */
  x?: number
  y?: number
  /** Half its width. */
  wide?: number
  /** How far the upper lid rises over and the lower lid sinks under the eye line. */
  up?: number
  down?: number
  /** The iris: its size and where it looks. */
  iris?: number
  look?: readonly [number, number]
  lid?: number
  /** Distance of the fold over the lid; 0 leaves it out. */
  fold?: number
  /** Outer corner higher (minus) or lower (plus). */
  corner?: number
  spark?: 'dot' | 'two' | 'star'
  /** Smiling eyes: the lower lid pushes up. */
  smile?: number
  /** A short fold under the eye, as grown-ups have it. */
  under?: boolean
}

export function eye(b: Block, m: Place, side: 1 | -1, o: Eye = {}) {
  const {
    x = 56,
    y = 0,
    wide = 29,
    up = 15,
    down = 11,
    iris = 13,
    look = [0, 0],
    lid = 7,
    fold = 10,
    corner = 1,
    spark = 'dot',
    smile = 0,
    under = false,
  } = o
  const s = (points: P[]) => m(side === 1 ? points : flip(points))
  const at = (dx: number, dy: number): P => [x + dx, y + dy]
  const lidLine: P[] = [
    at(-wide, 6),
    at(-wide * 0.62, -up * 0.62),
    at(-wide * 0.08, -up),
    at(wide * 0.55, -up * 0.72),
    at(wide, corner),
  ]
  const low: P[] = [
    at(wide, corner),
    at(wide * 0.5, down * 0.82 - smile),
    at(-wide * 0.1, down - smile),
    at(-wide * 0.68, down * 0.8 - smile * 0.4),
    at(-wide, 6),
  ]
  b.light(
    s([...lidLine.map((p, i): P => (i === 0 || i === 4 ? [p[0], p[1], 1] : p)), ...low.slice(1, 4)])
  )
  // the iris is round in the picture, so it is not mirrored but placed
  const cx = side * x + look[0]
  const cy = y + look[1]
  const ring = (r: number, ox = 0, oy = 0, squash = 1): P[] =>
    Array.from({ length: 10 }, (_, i): P => {
      const t = (i / 10) * Math.PI * 2
      return [cx + ox + Math.cos(t) * r * squash, cy + oy + Math.sin(t) * r]
    })
  const top = y - up + lid * 0.2
  const bottom = y + down - smile + 1.5
  b.ink(m(ring(iris, 0, 0, 0.94).map((p): P => [p[0], Math.min(bottom, Math.max(p[1], top))])))
  const light = iris * 0.3
  if (spark === 'star') {
    const [sx, sy, r] = [cx - iris * 0.2, cy - iris * 0.24, iris * 0.8]
    b.light(
      m(
        Array.from({ length: 8 }, (_, i): P => {
          const t = (i / 8) * Math.PI * 2 - Math.PI / 2
          const q = i % 2 ? r * 0.36 : r
          return [sx + Math.cos(t) * q, sy + Math.sin(t) * q, 1]
        })
      )
    )
    b.light(m(ring(light * 0.62, iris * 0.42, iris * 0.42)))
  } else {
    b.light(m(ring(light, -iris * 0.34, -iris * 0.32)))
    if (spark === 'two') b.light(m(ring(light * 0.62, iris * 0.4, iris * 0.4)))
  }
  b.line(s(lidLine), lid, { from: 0.45, to: 0.7, over: 22 })
  b.line(s(low.slice(0, 4)), 3.4, { from: 0.5, to: 0.2, over: 20 })
  if (under)
    b.line(
      s([at(-wide * 0.55, down + 9), at(-wide * 0.05, down + 12), at(wide * 0.45, down + 9)]),
      2.8,
      { from: 0.2, to: 0.2, over: 14 }
    )
  if (fold) {
    b.line(
      s([
        at(-wide * 0.72, -up * 0.5 - fold),
        at(-wide * 0.05, -up - fold),
        at(wide * 0.62, -up * 0.66 - fold),
        at(wide * 0.98, -fold * 0.55),
      ]),
      3.2,
      { from: 0.3, to: 0.2, over: 20 }
    )
  }
}

interface Nose {
  /** Where the line on the bridge starts and how strong the bridge is. */
  top?: number
  bridge?: number
  tip?: number
  wide?: number
  width?: number
  side?: 1 | -1
}

/** The nose: one line down the shaded side of the bridge, the tip, and the two wings. */
export function nose(b: Block, m: Place, o: Nose = {}) {
  const { top = -14, bridge = 11, tip = 78, wide = 21, width = 6, side = -1 } = o
  const s = (points: P[], depth = 1.35) => m(side === -1 ? points : flip(points), depth)
  b.line(
    s([
      [-bridge - 3, top],
      [-bridge + 2, top + (tip - top) * 0.36],
      [-bridge - 3, top + (tip - top) * 0.68],
      [-wide, tip - 12],
      [-wide + 3, tip + 1],
      [-wide * 0.45, tip + 1],
      [0, tip + 8],
      [wide * 0.5, tip + 3],
    ]),
    width,
    { from: 0.25, to: 0.45, over: 30 }
  )
  b.line(
    s([
      [wide * 0.86, tip - 13],
      [wide * 1.02, tip - 4],
      [wide * 0.72, tip + 3],
    ]),
    width * 0.78,
    { over: 8 }
  )
}

/** The nose and the mouth of a face stand on the skin a little in front of the eyes. */
const MOUTH_DEPTH = 1.15

interface Mouth {
  y?: number
  /** Half its width. */
  wide?: number
  /** How far the corners stand over the middle. */
  lift?: number
  /** One corner higher than the other, for a smile that is not a mask. */
  lean?: number
  width?: number
  lip?: boolean
}

/** A closed mouth: one line, a small fold at each corner, the shadow under the lower lip. */
export function mouth(b: Block, m: Place, o: Mouth = {}) {
  const { y = 120, wide = 50, lift = 10, lean = 3, width = 7.5, lip = true } = o
  const s = (p: P[]) => m(p, MOUTH_DEPTH)
  b.line(
    s([
      [-wide, y - lift + lean],
      [-wide * 0.55, y - lift * 0.16],
      [-wide * 0.16, y + 1],
      [0, y - 0.5],
      [wide * 0.16, y + 1],
      [wide * 0.55, y - lift * 0.2 - lean * 0.4],
      [wide, y - lift - lean],
    ]),
    width,
    { from: 0.4, to: 0.4, over: 26 }
  )
  b.line(
    s([
      [-wide - 6, y - lift - 6 + lean],
      [-wide - 7, y - lift + 3 + lean],
      [-wide - 2, y - lift + 9 + lean],
    ]),
    3.8
  )
  b.line(
    s([
      [wide + 6, y - lift - 7 - lean],
      [wide + 8, y - lift + 2 - lean],
      [wide + 3, y - lift + 9 - lean],
    ]),
    3.8
  )
  if (lip)
    b.line(
      s([
        [-wide * 0.42, y + 20],
        [0, y + 25],
        [wide * 0.42, y + 19],
      ]),
      width * 0.66,
      { from: 0.2, to: 0.2, over: 20 }
    )
}

interface Grin extends Mouth {
  /** How far the mouth is open. */
  open?: number
  /** How much of the opening the upper teeth fill. */
  teeth?: number
}

/** An open smile: the upper row of teeth as one white band, no single teeth. */
export function grin(b: Block, m: Place, o: Grin = {}) {
  const { y = 108, wide = 60, lift = 14, lean = 2, open = 34, teeth = 0.62 } = o
  const s = (p: P[]) => m(p, MOUTH_DEPTH)
  const [l, r] = [y - lift + lean, y - lift - lean]
  const upper: P[] = [
    [-wide, l, 1],
    [-wide * 0.5, y - lift * 0.22],
    [0, y + 2],
    [wide * 0.5, y - lift * 0.26],
    [wide, r, 1],
  ]
  const lower: P[] = [
    [wide * 0.72, y + open * 0.55],
    [wide * 0.34, y + open * 0.94],
    [0, y + open],
    [-wide * 0.34, y + open * 0.94],
    [-wide * 0.72, y + open * 0.55],
  ]
  b.ink(s([...upper, ...lower]))
  const d = open * teeth
  b.light(
    s([
      [-wide * 0.86, l + 5, 1],
      [-wide * 0.45, y - lift * 0.1 + 3],
      [0, y + 6],
      [wide * 0.45, y - lift * 0.14 + 3],
      [wide * 0.86, r + 5, 1],
      [wide * 0.62, y + d * 0.62],
      [wide * 0.3, y + d * 0.96],
      [0, y + d + 1],
      [-wide * 0.3, y + d * 0.96],
      [-wide * 0.62, y + d * 0.62],
    ])
  )
  b.line(s(upper), 5.5, { from: 0.6, to: 0.6 })
  b.line(
    s([
      [-wide - 8, l - 10],
      [-wide - 10, l + 2],
      [-wide - 3, l + 12],
    ]),
    4.4
  )
  b.line(
    s([
      [wide + 8, r - 10],
      [wide + 10, r + 2],
      [wide + 3, r + 12],
    ]),
    4.4
  )
  b.line(
    s([
      [-wide * 0.3, y + open + 14],
      [0, y + open + 18],
      [wide * 0.3, y + open + 13],
    ]),
    4.6,
    { from: 0.2, to: 0.2, over: 16 }
  )
}

/** The fold from the nose to the corner of the mouth, one side or both. */
export function cheekFold(
  b: Block,
  m: Place,
  side: 1 | -1,
  o: { x?: number; from?: number; to?: number; width?: number } = {}
) {
  const { x = 60, from = 72, to = 108, width = 4 } = o
  const p: P[] = [
    [x - 18, from],
    [x + 4, (from + to) / 2 - 2],
    [x + 9, to],
  ]
  b.line(m(side === 1 ? p : flip(p), MOUTH_DEPTH), width, { from: 0.2, to: 0.2, over: 22 })
}

export function ear(b: Block, m: Place, side: 1 | -1, x = 124, y = 8) {
  const s = (p: P[]) => m(side === 1 ? p : flip(p), 0)
  const shell: P[] = [
    [x - 12, y - 24],
    [x + 6, y - 38],
    [x + 21, y - 26],
    [x + 20, y - 2],
    [x + 10, y + 20],
    [x + 2, y + 36],
    [x - 12, y + 32],
  ]
  b.paper(s(shell))
  b.ring(s(shell), 6)
  b.line(
    s([
      [x + 2, y - 22],
      [x + 11, y - 20],
      [x + 10, y - 4],
      [x + 2, y + 8],
      [x + 1, y + 18],
    ]),
    3.8
  )
}

interface Neck {
  half?: number
  chin: number
  /** Where the neck ends behind the clothes, and how long the throat is. */
  to?: number
  slope?: number
}

/** The neck with the shadow the chin throws on it. */
export function neck(b: Block, m: Place, { half = 66, chin, to = 380, slope = 40 }: Neck) {
  const right: P[] = [
    [half + 2, chin - 80, 1],
    [half - 1, chin + 6],
    [half + 5, chin + 34],
    [half + slope * 0.5, chin + 58],
    [half + slope, chin + 74, 1],
    [half + slope, to, 1],
  ]
  b.paper(m([...right, ...flip(right).reverse()], 0))
  b.ink(
    m(
      [
        [-half + 1, chin - 70, 1],
        [-half + 3, chin - 2],
        [-half * 0.5, chin + 16],
        [half * 0.1, chin + 27],
        [half * 0.62, chin + 42],
        [half + 10, chin + 56, 1],
        [half + 3, chin + 30],
        [half - 1, chin + 6],
        [half + 2, chin - 70, 1],
      ],
      0
    )
  )
  for (const s of [right, flip(right)])
    b.line(
      m(
        s.slice(0, 5).map((p): P => [p[0], p[1]]),
        0
      ),
      7
    )
}

/** The face itself: bare paper with a line round it. */
export function face(b: Block, m: Place, f: FaceShape, width = 7.5) {
  const outline = m(both(faceHalf(f)), 0)
  b.paper(outline)
  b.ring(outline, width)
}

/** Half the width of the face at a height, read from its outline. */
function edgeAt(f: FaceShape, y: number): number {
  const half = faceHalf(f)
  for (let i = 1; i < half.length; i++) {
    const [[x0, y0], [x1, y1]] = [half[i - 1], half[i]]
    if (y >= y0 && y <= y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0 || 1)
  }
  return half[half.length - 1][0]
}

/** The side of the face that lies in the shade: cuts from its edge towards the middle. */
export function shade(
  b: Block,
  m: Place,
  f: FaceShape,
  o: {
    from?: number
    to?: number
    count?: number
    long?: number
    width?: number
    side?: 1 | -1
  } = {}
) {
  const { from = 58, to = f.chinAt - 18, count = 9, long = 32, width = 4.4, side = 1 } = o
  for (let i = 0; i < count; i++) {
    const y = from + ((to - from) * i) / (count - 1)
    const x = edgeAt(f, y) - 1
    const l = long * (0.72 + 0.4 * Math.sin((Math.PI * (i + 0.6)) / count))
    const p: P[] = [
      [x, y],
      [x - l * 0.5, y + 7],
      [x - l, y + 13],
    ]
    b.line(m(side === 1 ? p : flip(p), 0), width, { from: 0.9, to: 0.12, over: 26 })
  }
}

/** Cuts in dark hair or cloth. */
export function cuts(
  b: Block,
  m: Place,
  depth: number,
  width: number,
  lines: readonly (readonly P[])[]
) {
  for (const l of lines) b.cut(m(l, depth), width)
}
