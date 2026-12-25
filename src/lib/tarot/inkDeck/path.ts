// src/lib/tarot/inkDeck/path.ts
//
// SVG path 문자열 → 점 목록 + 손떨림. 순수 계산이라 캔버스 없이도 돈다(테스트 · 서버).

export type Point = readonly [x: number, y: number]

export interface SubPath {
  readonly pts: Point[]
  closed: boolean
}

/** 같은 씨앗이면 같은 수열 — 카드는 언제 찍어도 같은 그림이어야 한다. */
export function seededRandom(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

const r1 = (v: number) => Math.round(v * 10) / 10

/** 점들을 지나는 부드러운 선. */
export function smoothLine(p: readonly Point[]): string {
  const at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))]
  let d = `M${r1(p[0][0])} ${r1(p[0][1])}`
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d +=
      ' C' +
      [
        b[0] + (c[0] - a[0]) / 6,
        b[1] + (c[1] - a[1]) / 6,
        c[0] - (e[0] - b[0]) / 6,
        c[1] - (e[1] - b[1]) / 6,
        c[0],
        c[1],
      ]
        .map(r1)
        .join(' ')
  }
  return d
}

const TOKEN_RE = /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g

function tokens(d: string): Array<string | number> {
  const out: Array<string | number> = []
  for (const m of d.matchAll(TOKEN_RE)) out.push(m[1] || parseFloat(m[2]))
  return out
}

const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

function arcPoints(
  p0: Point,
  rx: number,
  ry: number,
  rot: number,
  largeArc: number,
  sweep: number,
  p1: Point,
  step: number
): Point[] {
  if (!rx || !ry) return [p1]
  const phi = (rot * Math.PI) / 180
  const c = Math.cos(phi)
  const s = Math.sin(phi)
  const dx = (p0[0] - p1[0]) / 2
  const dy = (p0[1] - p1[1]) / 2
  const x1 = c * dx + s * dy
  const y1 = -s * dx + c * dy
  const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (lam > 1) {
    rx *= Math.sqrt(lam)
    ry *= Math.sqrt(lam)
  }
  const down = rx * rx * y1 * y1 + ry * ry * x1 * x1
  let co = Math.sqrt(Math.max(0, (rx * rx * ry * ry - down) / down))
  if (largeArc === sweep) co = -co
  const cx1 = (co * rx * y1) / ry
  const cy1 = (-co * ry * x1) / rx
  const cx = c * cx1 - s * cy1 + (p0[0] + p1[0]) / 2
  const cy = s * cx1 + c * cy1 + (p0[1] + p1[1]) / 2
  const ang = (a: number, b: number, e: number, f: number) =>
    Math.atan2(a * f - b * e, a * e + b * f)
  const [ux, uy] = [(x1 - cx1) / rx, (y1 - cy1) / ry]
  const t1 = ang(1, 0, ux, uy)
  let dt = ang(ux, uy, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && dt > 0) dt -= 2 * Math.PI
  if (sweep && dt < 0) dt += 2 * Math.PI
  const n = Math.max(6, Math.ceil((Math.abs(dt) * Math.max(rx, ry)) / step))
  const out: Point[] = []
  for (let i = 1; i <= n; i++) {
    const t = t1 + (dt * i) / n
    const ex = rx * Math.cos(t)
    const ey = ry * Math.sin(t)
    out.push([c * ex - s * ey + cx, s * ex + c * ey + cy])
  }
  return out
}

/** path 문자열을 대략 step 간격의 점으로 편다. */
export function flattenPath(d: string, step: number): SubPath[] {
  const tk = tokens(d)
  const subs: SubPath[] = []
  let i = 0
  let cmd = ''
  let cur: Point = [0, 0]
  let start: Point = [0, 0]
  let sub: SubPath = { pts: [], closed: false }
  let lastCubic: Point | null = null
  let lastQuad: Point | null = null

  const num = () => tk[i++] as number
  const open = (p: Point) => {
    sub = { pts: [p], closed: false }
    subs.push(sub)
  }
  const lineTo = (to: Point) => {
    const n = Math.max(1, Math.ceil(dist(cur, to) / step))
    for (let k = 1; k <= n; k++) {
      sub.pts.push([cur[0] + ((to[0] - cur[0]) * k) / n, cur[1] + ((to[1] - cur[1]) * k) / n])
    }
  }
  const cubicTo = (a: Point, b: Point, to: Point) => {
    const n = Math.max(2, Math.ceil((dist(cur, a) + dist(a, b) + dist(b, to)) / step))
    const at = (axis: 0 | 1, t: number, u: number) =>
      u * u * u * cur[axis] +
      3 * u * u * t * a[axis] +
      3 * u * t * t * b[axis] +
      t * t * t * to[axis]
    for (let k = 1; k <= n; k++) sub.pts.push([at(0, k / n, 1 - k / n), at(1, k / n, 1 - k / n)])
  }
  const reflect = (p: Point | null): Point => (p ? [2 * cur[0] - p[0], 2 * cur[1] - p[1]] : cur)

  while (i < tk.length) {
    const next = tk[i]
    if (typeof next === 'string') {
      cmd = next
      i++
    } else if (cmd === 'M') cmd = 'L'
    else if (cmd === 'm') cmd = 'l'
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    const ox = rel ? cur[0] : 0
    const oy = rel ? cur[1] : 0
    const point = (): Point => [num() + ox, num() + oy]
    let cubic: Point | null = null
    let quad: Point | null = null

    if (C === 'M') {
      cur = point()
      start = cur
      open(cur)
    } else if (C === 'L' || C === 'H' || C === 'V') {
      const p: Point = C === 'L' ? point() : C === 'H' ? [num() + ox, cur[1]] : [cur[0], num() + oy]
      lineTo(p)
      cur = p
    } else if (C === 'C' || C === 'S') {
      const a = C === 'C' ? point() : reflect(lastCubic)
      const b = point()
      const p = point()
      cubicTo(a, b, p)
      cur = p
      cubic = b
    } else if (C === 'Q' || C === 'T') {
      const q: Point = C === 'Q' ? point() : reflect(lastQuad)
      const p = point()
      cubicTo(
        [cur[0] + (2 / 3) * (q[0] - cur[0]), cur[1] + (2 / 3) * (q[1] - cur[1])],
        [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])],
        p
      )
      cur = p
      quad = q
    } else if (C === 'A') {
      const [rx, ry, rot, large, sweep] = [num(), num(), num(), num(), num()]
      const p = point()
      sub.pts.push(...arcPoints(cur, rx, ry, rot, large, sweep, p, step))
      cur = p
    } else if (C === 'Z') {
      if (dist(cur, start) > 0.01) lineTo(start)
      sub.closed = true
      cur = start
      open(start)
    } else {
      i++ // 앞에 명령이 없는 숫자 — 건너뛴다
    }
    lastCubic = cubic
    lastQuad = quad
  }
  return subs.filter((s) => s.pts.length > 1)
}

/** 손으로 판 듯한 완만한 흔들림. 가까운 점끼리는 같이 움직인다. */
export function tremorField(seed: number, wavelength: number, amount: number): (p: Point) => Point {
  const r = seededRandom(seed * 7919 + 13)
  const waves = [0, 1, 2, 3].map((k) => {
    const a = r() * Math.PI * 2
    const l = wavelength * [1, 0.55, 0.31, 1.9][k]
    return {
      kx: Math.cos(a) / l,
      ky: Math.sin(a) / l,
      p: r() * 6.283,
      q: r() * 6.283,
      w: [0.5, 0.26, 0.1, 0.42][k],
    }
  })
  return (pt) => {
    let dx = 0
    let dy = 0
    for (const v of waves) {
      const t = (pt[0] * v.kx + pt[1] * v.ky) * 6.283
      dx += Math.sin(t + v.p) * v.w
      dy += Math.sin(t * 1.13 + v.q) * v.w
    }
    return [pt[0] + dx * amount, pt[1] + dy * amount]
  }
}
