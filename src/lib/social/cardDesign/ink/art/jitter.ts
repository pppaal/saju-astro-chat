// Hand-drawn tremor, baked into the path coordinates once (at module load / first use) instead of a
// per-render feTurbulence + feDisplacementMap filter. The filter cost resvg 150-330ms per drawing; a
// pre-displaced polyline costs almost nothing to rasterise.
//
// How: every <path>/<circle>/<rect>/<ellipse>/<line> in the ink layer is flattened to points about every
// `step` units, each point is pushed by a smooth seeded noise field (a few low-frequency sine waves), and
// the shape is written back as one "M … L … Z" path. Same seed = same drawing on every render.
import { rng } from './svg'

type Pt = [number, number]
interface Sub {
  pts: Pt[]
  closed: boolean
}

const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi

function tokenize(d: string): Array<string | number> {
  const out: Array<string | number> = []
  const re = /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(d))) out.push(m[1] ? m[1] : parseFloat(m[2]))
  return out
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])

function cubicAt(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ]
}

/** SVG arc (endpoint form) -> sampled points, per SVG spec F.6.5. */
function arcPoints(
  p0: Pt,
  rx: number,
  ry: number,
  rotDeg: number,
  large: number,
  sweep: number,
  p1: Pt,
  step: number
): Pt[] {
  if (rx === 0 || ry === 0) return [p1]
  const phi = (rotDeg * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (p0[0] - p1[0]) / 2
  const dy = (p0[1] - p1[1]) / 2
  const x1 = cos * dx + sin * dy
  const y1 = -sin * dx + cos * dy
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (lam > 1) {
    rx *= Math.sqrt(lam)
    ry *= Math.sqrt(lam)
  }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1
  let co = Math.sqrt(Math.max(0, num / den))
  if (large === sweep) co = -co
  const cx1 = (co * rx * y1) / ry
  const cy1 = (-co * ry * x1) / rx
  const cx = cos * cx1 - sin * cy1 + (p0[0] + p1[0]) / 2
  const cy = sin * cx1 + cos * cy1 + (p0[1] + p1[1]) / 2
  const ang = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
    return a
  }
  const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
  let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && dt > 0) dt -= 2 * Math.PI
  if (sweep && dt < 0) dt += 2 * Math.PI
  const len = Math.abs(dt) * Math.max(rx, ry)
  const n = Math.max(4, Math.ceil(len / step))
  const pts: Pt[] = []
  for (let i = 1; i <= n; i++) {
    const t = t1 + (dt * i) / n
    const ex = rx * Math.cos(t)
    const ey = ry * Math.sin(t)
    pts.push([cos * ex - sin * ey + cx, sin * ex + cos * ey + cy])
  }
  return pts
}

/** Flatten a path "d" into sampled sub-paths. Supports M L H V C S Q T A Z, absolute and relative. */
export function flattenPath(d: string, step: number): Sub[] {
  const tk = tokenize(d)
  const subs: Sub[] = []
  let cur: Pt = [0, 0]
  let start: Pt = [0, 0]
  let sub: Sub | null = null
  let lastC: Pt | null = null // last cubic control (for S)
  let lastQ: Pt | null = null // last quad control (for T)
  let i = 0
  let cmd = ''
  const num = () => tk[i++] as number
  const push = (p: Pt) => sub!.pts.push(p)
  const line = (to: Pt) => {
    const n = Math.max(1, Math.ceil(dist(cur, to) / step))
    for (let k = 1; k <= n; k++) push(lerp(cur, to, k / n))
  }
  const cubic = (c1: Pt, c2: Pt, to: Pt) => {
    const est = dist(cur, c1) + dist(c1, c2) + dist(c2, to)
    const n = Math.max(2, Math.ceil(est / step))
    for (let k = 1; k <= n; k++) push(cubicAt(cur, c1, c2, to, k / n))
  }
  while (i < tk.length) {
    if (typeof tk[i] === 'string') cmd = tk[i++] as string
    else if (cmd === 'M') cmd = 'L'
    else if (cmd === 'm') cmd = 'l'
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    const ox = rel ? cur[0] : 0
    const oy = rel ? cur[1] : 0
    switch (C) {
      case 'M': {
        const p: Pt = [num() + ox, num() + oy]
        sub = { pts: [p], closed: false }
        subs.push(sub)
        cur = p
        start = p
        lastC = lastQ = null
        break
      }
      case 'L': {
        const p: Pt = [num() + ox, num() + oy]
        line(p)
        cur = p
        lastC = lastQ = null
        break
      }
      case 'H': {
        const p: Pt = [num() + (rel ? cur[0] : 0), cur[1]]
        line(p)
        cur = p
        lastC = lastQ = null
        break
      }
      case 'V': {
        const p: Pt = [cur[0], num() + (rel ? cur[1] : 0)]
        line(p)
        cur = p
        lastC = lastQ = null
        break
      }
      case 'C': {
        const c1: Pt = [num() + ox, num() + oy]
        const c2: Pt = [num() + ox, num() + oy]
        const p: Pt = [num() + ox, num() + oy]
        cubic(c1, c2, p)
        cur = p
        lastC = c2
        lastQ = null
        break
      }
      case 'S': {
        const c1: Pt = lastC ? [2 * cur[0] - lastC[0], 2 * cur[1] - lastC[1]] : cur
        const c2: Pt = [num() + ox, num() + oy]
        const p: Pt = [num() + ox, num() + oy]
        cubic(c1, c2, p)
        cur = p
        lastC = c2
        lastQ = null
        break
      }
      case 'Q':
      case 'T': {
        const q: Pt =
          C === 'Q'
            ? [num() + ox, num() + oy]
            : lastQ
              ? [2 * cur[0] - lastQ[0], 2 * cur[1] - lastQ[1]]
              : cur
        const p: Pt = [num() + ox, num() + oy]
        // quadratic -> cubic
        const c1: Pt = [cur[0] + (2 / 3) * (q[0] - cur[0]), cur[1] + (2 / 3) * (q[1] - cur[1])]
        const c2: Pt = [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])]
        cubic(c1, c2, p)
        cur = p
        lastQ = q
        lastC = null
        break
      }
      case 'A': {
        const rx = num()
        const ry = num()
        const rot = num()
        const la = num()
        const sw = num()
        const p: Pt = [num() + ox, num() + oy]
        for (const q of arcPoints(cur, rx, ry, rot, la, sw, p, step)) push(q)
        cur = p
        lastC = lastQ = null
        break
      }
      case 'Z': {
        if (sub) {
          if (dist(cur, start) > 0.01) line(start)
          sub.closed = true
        }
        cur = start
        lastC = lastQ = null
        // a new subpath after Z without M starts at `start`
        sub = { pts: [start], closed: false }
        subs.push(sub)
        break
      }
      default:
        i++ // unknown token, skip
    }
  }
  return subs.filter((s) => s.pts.length > 1)
}

/** A smooth 2D noise field from a few seeded sine waves (wavelength ~ `wl`, amplitude ~ `amp`). */
function field(seed: number, wl: number, amp: number) {
  const r = rng(seed * 7919 + 13)
  const waves = Array.from({ length: 4 }, (_, k) => {
    const a = r() * Math.PI * 2
    const l = wl * [1, 0.55, 0.31, 1.9][k]
    return {
      kx: Math.cos(a) / l,
      ky: Math.sin(a) / l,
      ph: r() * Math.PI * 2,
      ph2: r() * Math.PI * 2,
      w: [0.5, 0.26, 0.1, 0.42][k],
    }
  })
  return (p: Pt): Pt => {
    let dx = 0
    let dy = 0
    for (const v of waves) {
      const t = (p[0] * v.kx + p[1] * v.ky) * Math.PI * 2
      dx += Math.sin(t + v.ph) * v.w
      dy += Math.sin(t * 1.13 + v.ph2) * v.w
    }
    return [p[0] + dx * amp, p[1] + dy * amp]
  }
}

const f1 = (n: number) => (Math.round(n * 10) / 10).toString()

function subsToD(subs: Sub[]): string {
  return subs
    .map((s) => {
      const [h, ...rest] = s.pts
      return (
        `M${f1(h[0])} ${f1(h[1])}` +
        rest.map((p) => `L${f1(p[0])} ${f1(p[1])}`).join('') +
        (s.closed ? 'Z' : '')
      )
    })
    .join('')
}

const attr = (tag: string, name: string): number | null => {
  const m = tag.match(new RegExp(`\\s${name}="(${NUM.source})"`, 'i'))
  return m ? parseFloat(m[1]) : null
}
const stripGeom = (tag: string, names: string[]) =>
  names.reduce((t, n) => t.replace(new RegExp(`\\s${n}="[^"]*"`, 'g'), ''), tag)

function ellipseD(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`
}

/**
 * Bake a hand-drawn tremor into every shape of an SVG fragment (the ink layer of a plate).
 * `amp` is the push in viewBox units (about 1.5-2.5 for a 600-unit drawing); `wl` the wavelength.
 */
export function jitterMarkup(
  markup: string,
  opts: { seed: number; amp: number; wl: number; step?: number }
): string {
  const step = opts.step ?? Math.max(2, opts.wl / 9)
  const warp = field(opts.seed, opts.wl, opts.amp)
  return markup.replace(
    /<(path|circle|rect|ellipse|line)\b([^>]*?)(\/?)>/g,
    (whole, name: string, rest: string, selfClose: string) => {
      let d: string
      let keep = rest
      if (name === 'path') {
        const m = rest.match(/\sd="([^"]*)"/)
        if (!m) return whole
        d = m[1]
        keep = stripGeom(rest, ['d'])
      } else if (name === 'circle') {
        const cx = attr(rest, 'cx') ?? 0
        const cy = attr(rest, 'cy') ?? 0
        const r = attr(rest, 'r') ?? 0
        if (r < opts.amp * 2) return whole // tiny dots stay round
        d = ellipseD(cx, cy, r, r)
        keep = stripGeom(rest, ['cx', 'cy', 'r'])
      } else if (name === 'ellipse') {
        const cx = attr(rest, 'cx') ?? 0
        const cy = attr(rest, 'cy') ?? 0
        d = ellipseD(cx, cy, attr(rest, 'rx') ?? 0, attr(rest, 'ry') ?? 0)
        keep = stripGeom(rest, ['cx', 'cy', 'rx', 'ry'])
      } else if (name === 'rect') {
        const x = attr(rest, 'x') ?? 0
        const y = attr(rest, 'y') ?? 0
        const w = attr(rest, 'width') ?? 0
        const h = attr(rest, 'height') ?? 0
        if (attr(rest, 'rx')) return whole // rounded card frames keep their exact corners
        d = `M${x} ${y} L${x + w} ${y} L${x + w} ${y + h} L${x} ${y + h} Z`
        keep = stripGeom(rest, ['x', 'y', 'width', 'height'])
      } else {
        d = `M${attr(rest, 'x1') ?? 0} ${attr(rest, 'y1') ?? 0} L${attr(rest, 'x2') ?? 0} ${attr(rest, 'y2') ?? 0}`
        keep = stripGeom(rest, ['x1', 'y1', 'x2', 'y2'])
      }
      const subs = flattenPath(d, step).map((s) => ({ ...s, pts: s.pts.map(warp) }))
      return `<path d="${subsToD(subs)}"${keep}${selfClose ? '/' : ''}>`
    }
  )
}

const cache = new Map<string, string>()
/**
 * Memoised per process. The key is the whole (colour-free) markup plus the tremor settings, so two
 * drawings can never share an entry, and the same drawing is baked once whatever page tone it is
 * printed in (colours are substituted after the bake, see art/svg.ts plate()).
 */
export function jitterCached(
  markup: string,
  opts: { seed: number; amp: number; wl: number; step?: number }
): string {
  const k = `${opts.seed}|${opts.amp}|${opts.wl}|${opts.step ?? ''}|${markup}`
  let v = cache.get(k)
  if (v === undefined) {
    v = jitterMarkup(markup, opts)
    cache.set(k, v)
  }
  return v
}
