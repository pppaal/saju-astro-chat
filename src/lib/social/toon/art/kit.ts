// src/lib/social/toon/art/kit.ts
//
// The pen of the comics: three inks, one line width, shapes as SVG strings. Every drawing in toon/art is made
// of these few functions, so all characters look like they come from one hand.
//
// A line keeps its printed weight at any scale: `at()` remembers the scale it draws in and divides the stroke
// width by it. That state lives only during one synchronous drawing call.

export const INK = '#1e1a16'
export const PAPER = '#f8f3e8'
export const RED = '#b8382a'
export const SAND = '#ecdcb6'
export const WHITE = '#fffdf6'
export const PINK = '#eccfc4'
export const GREEN = '#cfd8bf'
export const NIGHT = '#23303a'

export type Pt = readonly [number, number]
/** x, y, radius */
export type Knot = readonly [number, number, number]

let scale = 1
let weight = 1

/** One decimal is enough for a 1080 px picture and keeps the SVG small. */
export const n = (v: number): number => Math.round(v * 10) / 10
export const strokeWidth = (v: number): number => n((v * weight) / scale)

/** Draw with thinner or thicker lines (small pictures need thinner ones). */
export function withWeight(factor: number, draw: () => string): string {
  const before = weight
  weight = before * factor
  try {
    return draw()
  } finally {
    weight = before
  }
}

/** Place a drawing: move, turn, scale, mirror. */
export function at(
  x: number,
  y: number,
  s: number,
  draw: () => string,
  rotate = 0,
  flip: 1 | -1 = 1
): string {
  const before = scale
  scale = before * s
  try {
    return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rotate)}) scale(${
      Math.round(s * flip * 1000) / 1000
    } ${Math.round(s * 1000) / 1000})">${draw()}</g>`
  } finally {
    scale = before
  }
}

/** The same drawing on both sides of the middle axis. */
export const both = (draw: (side: 1 | -1) => string): string =>
  ([-1, 1] as const).map((f) => at(0, 0, 1, () => draw(f), 0, f)).join('')

/** Shape with an outline. */
export const shape = (d: string, fill: string = PAPER, k = 8): string =>
  `<path d="${d}" fill="${fill}"${
    k > 0
      ? ` stroke="${INK}" stroke-width="${strokeWidth(k)}" stroke-linejoin="round" stroke-linecap="round"`
      : ''
  }/>`

/** Open line. */
export const line = (d: string, color: string = INK, k = 6): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${strokeWidth(k)}" stroke-linejoin="round" stroke-linecap="round"/>`

/** A bar whose width belongs to the thing (a handle, a stick): it grows with the drawing. */
export const bar = (d: string, color: string = INK, k = 16): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(k)}" stroke-linejoin="round" stroke-linecap="round"/>`

export const fill = (d: string, color: string = INK): string => `<path d="${d}" fill="${color}"/>`

export const oval = (x: number, y: number, rx: number, f = PAPER, k = 8, ry = rx): string =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}" stroke="${INK}" stroke-width="${strokeWidth(k)}"/>`

export const dot = (x: number, y: number, rx: number, f = INK, ry = rx): string =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}"/>`

/** Path of a rectangle with round corners. */
export const roundRect = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}q${r} 0 ${r} ${r}v${n(h - 2 * r)}q0 ${r} ${-r} ${r}h${n(
    -(w - 2 * r)
  )}q${-r} 0 ${-r} ${-r}v${n(-(h - 2 * r))}q0 ${-r} ${r} ${-r}z`

/** Points along a chain of knots, softly bent. */
export function along(p: readonly Knot[], step = 5): Knot[] {
  const out: Knot[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i]
    const b = p[i]
    const c = p[i + 1]
    const d = p[i + 2] ?? p[i + 1]
    for (let j = 0; j < step; j++) {
      const t = j / step
      const t2 = t * t
      const t3 = t2 * t
      const xy = ([0, 1] as const).map((m) => {
        const m1 = (c[m] - a[m]) * 0.5
        const m2 = (d[m] - b[m]) * 0.5
        return (
          (2 * t3 - 3 * t2 + 1) * b[m] +
          (t3 - 2 * t2 + t) * m1 +
          (-2 * t3 + 3 * t2) * c[m] +
          (t3 - t2) * m2
        )
      })
      out.push([xy[0], xy[1], b[2] + (c[2] - b[2]) * t * t * (3 - 2 * t)])
    }
  }
  out.push(p[p.length - 1])
  return out
}

/** A chain of knots with radii becomes one tapered shape: a limb, a horn, a tail. */
export function chain(p: readonly Knot[], soft = true, step = 5): string {
  const q = soft && p.length > 2 ? along(p, step) : p
  const circle = (x: number, y: number, r: number): string =>
    `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 1 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-2 * r)} 0z`
  let d = ''
  q.forEach((a, i) => {
    d += circle(a[0], a[1], a[2])
    const b = q[i + 1]
    if (!b) return
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    const nx = -dy / l
    const ny = dx / l
    d +=
      `M${n(a[0] - nx * a[2])} ${n(a[1] - ny * a[2])}L${n(b[0] - nx * b[2])} ${n(b[1] - ny * b[2])}` +
      `L${n(b[0] + nx * b[2])} ${n(b[1] + ny * b[2])}L${n(a[0] + nx * a[2])} ${n(a[1] + ny * a[2])}Z`
  })
  return d
}

/** Several shapes with one common outline. gap > 0: a paper line around it, for black on black. */
export function union(ds: string | readonly string[], f: string = PAPER, k = 8, gap = 0): string {
  const all = typeof ds === 'string' ? [ds] : ds
  const outline = (color: string, w: number): string =>
    all
      .map(
        (d) =>
          `<path d="${d}" fill="${color}" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
      )
      .join('')
  return (
    (gap > 0 ? outline(PAPER, strokeWidth(2 * (k + gap))) : '') +
    (k > 0 ? outline(INK, strokeWidth(2 * k)) : '') +
    all.map((d) => `<path d="${d}" fill="${f}"/>`).join('')
  )
}

/** Rings across a chain (horns, tails). */
export function ridges(p: readonly Knot[], every: number, color: string, k = 5, from = 2): string {
  const q = along(p, 6)
  let d = ''
  for (let i = from; i < q.length - 2; i += every) {
    const a = q[i - 1] ?? q[i]
    const b = q[i + 1]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    const r = q[i][2] * 0.92
    const nx = (-dy / l) * r
    const ny = (dx / l) * r
    d +=
      `M${n(q[i][0] - nx)} ${n(q[i][1] - ny)}Q${n(q[i][0] + (dx / l) * r * 0.5)} ${n(
        q[i][1] + (dy / l) * r * 0.5
      )} ` + `${n(q[i][0] + nx)} ${n(q[i][1] + ny)}`
  }
  return line(d, color, k)
}

/** A drop: sweat or a tear. */
export const drop = (x: number, y: number, s = 1, rotate = 0): string =>
  at(
    x,
    y,
    s,
    () => shape('M0 -20C10 -4 14 4 10 14C4 22 -8 22 -11 12C-13 4 -8 -6 0 -20Z', WHITE, 5),
    rotate
  )
