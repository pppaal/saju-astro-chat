// Drawing helpers for the hand-authored art: smooth outlines through traced points (Catmull-Rom → cubic
// Bézier), tapered brush bands (stripes, tails, feathers) and tapered wedges. Pure string builders, run
// once per drawing at module load; the result is plain SVG path data that satori/resvg rasterise as-is.

/** A traced point. A third value of 1 marks a corner (no smoothing through it). */
export type P = readonly [number, number] | readonly [number, number, 1]

const r1 = (v: number) => Math.round(v * 10) / 10

/** Smooth path through the points (Catmull-Rom, tension `k`). Corner points break the curve. */
export function sm(pts: readonly P[], closed = false, k = 1): string {
  const n = pts.length
  if (n < 2) return ''
  const at = (i: number): P => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))])
  const corner = (p: P) => p.length === 3
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1),
      p1 = at(i),
      p2 = at(i + 1),
      p3 = at(i + 2)
    const c1 = corner(p1)
      ? p1
      : [p1[0] + ((p2[0] - p0[0]) / 6) * k, p1[1] + ((p2[1] - p0[1]) / 6) * k]
    const c2 = corner(p2)
      ? p2
      : [p2[0] - ((p3[0] - p1[0]) / 6) * k, p2[1] - ((p3[1] - p1[1]) / 6) * k]
    d += ` C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`
  }
  return closed ? d + ' Z' : d
}

/** Sample a smooth open curve through `pts` into a polyline (about `per` samples per segment). */
export function sample(pts: readonly P[], per = 10): Array<[number, number]> {
  const out: Array<[number, number]> = []
  const n = pts.length
  const at = (i: number) => pts[Math.max(0, Math.min(n - 1, i))]
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1),
      p1 = at(i),
      p2 = at(i + 1),
      p3 = at(i + 2)
    for (let s = 0; s < per; s++) {
      const t = s / per,
        t2 = t * t,
        t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push([pts[n - 1][0], pts[n - 1][1]])
  return out
}

/**
 * A brush stroke of varying width along a smooth centre line, as a closed outline.
 * `w(u)` is the HALF width at u in [0,1] (0 = first point).
 */
export function band(pts: readonly P[], w: (u: number) => number, per = 8): string {
  const c = sample(pts, per)
  const n = c.length
  const L: Array<[number, number]> = []
  const R: Array<[number, number]> = []
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)],
      b = c[Math.min(n - 1, i + 1)]
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy) || 1
    const nx = -dy / len,
      ny = dx / len
    const v = w(i / (n - 1))
    const hw = Number.isFinite(v) ? Math.max(0.5, v) : 0.5 // a NaN width (pow of a tiny negative) must not drop the point
    L.push([c[i][0] + nx * hw, c[i][1] + ny * hw])
    R.push([c[i][0] - nx * hw, c[i][1] - ny * hw])
  }
  const all = [...L, ...R.reverse()]
  return 'M' + all.map((p) => `${r1(p[0])} ${r1(p[1])}`).join(' L') + ' Z'
}

/** Tapered wedge (a brush stripe): wide at `from`, a point at `to`, bowed sideways by `bow`. */
export function wedge(
  from: readonly [number, number],
  to: readonly [number, number],
  width: number,
  bow = 0
): string {
  const mx = (from[0] + to[0]) / 2,
    my = (from[1] + to[1]) / 2
  const dx = to[0] - from[0],
    dy = to[1] - from[1],
    len = Math.hypot(dx, dy) || 1
  const nx = -dy / len,
    ny = dx / len
  const mid: P = [mx + nx * bow, my + ny * bow]
  return band([from, mid, to], (u) => (width / 2) * Math.pow(1 - u, 0.8) + 0.6, 6)
}

/** Taper helpers for band(). */
export const taper = {
  /** full width at the start, point at the end */
  out:
    (hw: number, p = 1) =>
    (u: number) =>
      hw * Math.pow(1 - u, p) + 0.5,
  /** pointed at both ends */
  both: (hw: number) => (u: number) => hw * Math.sin(Math.PI * Math.min(1, Math.max(0, u))) + 0.5,
  /** constant, rounded off at the very end */
  even: (hw: number) => (u: number) =>
    u > 0.92 ? hw * Math.sqrt(Math.max(0, (1 - u) / 0.08)) : hw,
}
