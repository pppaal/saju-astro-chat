// A linocut block for two printing plates, black and one colour, on paper. You draw with points; the
// lines swell, thin and tremble a little like cut lines do, and the result is one small static SVG.
// Pure: the same drawing gives the same file every time.

/** A point. A third value of 1 marks a corner, otherwise the line runs smoothly through it. */
export type P = readonly [number, number] | readonly [number, number, 1]
type Pt = [number, number]

export const BOX_W = 720
const BOX_H = 680

const random = (seed: number) => {
  let s = seed % 2147483647 || 1
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** A smooth line through the points as many short steps. */
function curve(points: readonly P[], closed: boolean, step = 4): Pt[] {
  const n = points.length
  const at = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))])
  const out: Pt[] = [[points[0][0], points[0][1]]]
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const p1: Pt =
      b.length === 3 ? [b[0], b[1]] : [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6]
    const p2: Pt =
      c.length === 3 ? [c[0], c[1]] : [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6]
    const steps = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step))
    for (let k = 1; k <= steps; k++) {
      const t = k / steps
      const u = 1 - t
      const f = (v: 0 | 1) =>
        u * u * u * b[v] + 3 * u * u * t * p1[v] + 3 * u * t * t * p2[v] + t * t * t * c[v]
      out.push([f(0), f(1)])
    }
  }
  return out
}

/** Drops the points nobody would miss, so the file stays small and the edge looks cut with a knife. */
function fewer(p: Pt[], tolerance: number): Pt[] {
  if (p.length < 3) return p
  const keep = new Uint8Array(p.length)
  keep[0] = keep[p.length - 1] = 1
  const stack: Array<[number, number]> = [[0, p.length - 1]]
  while (stack.length) {
    const [from, to] = stack.pop()!
    const [ax, ay] = p[from]
    const [dx, dy] = [p[to][0] - ax, p[to][1] - ay]
    const length = Math.hypot(dx, dy)
    let worst = 0
    let index = 0
    for (let i = from + 1; i < to; i++) {
      const off = length
        ? Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / length
        : Math.hypot(p[i][0] - ax, p[i][1] - ay)
      if (off > worst) [worst, index] = [off, i]
    }
    if (worst > tolerance) {
      keep[index] = 1
      stack.push([from, index], [index, to])
    }
  }
  return p.filter((_, i) => keep[i])
}

/** Units of the file per unit of the box. Whole numbers are the shortest way to write a quarter. */
const FINE = 4

/** Twice the area; the sign says which way round the points run. */
const turning = (p: Pt[]) =>
  p.reduce((sum, [x, y], i) => {
    const [nx, ny] = p[(i + 1) % p.length]
    return sum + x * ny - nx * y
  }, 0)

/** One closed shape. All run the same way round, so shapes that overlap never cut a hole; `hole` does. */
function pathOf(shape: Pt[], tolerance = 0.42, hole = false): string {
  const round = turning(shape) > 0 === hole ? [...shape].reverse() : shape
  const p = fewer(round, tolerance).map(([x, y]) => [Math.round(x * FINE), Math.round(y * FINE)])
  let [x, y] = p[0]
  let d = `M${x} ${y}`
  let first = true
  for (const [nx, ny] of p.slice(1)) {
    if (nx === x && ny === y) continue
    d += `${first ? 'l' : nx - x < 0 ? '' : ' '}${nx - x}${ny - y < 0 ? '' : ' '}${ny - y}`
    first = false
    ;[x, y] = [nx, ny]
  }
  return `${d}z`
}

interface PenEnds {
  /** Width at the first and the last point as a part of the full width. */
  from?: number
  to?: number
  /** Over how many units the line grows to its full width. */
  over?: number
}

type Plate = Array<{ colour: string; d: string }>

export interface PrintColours {
  paper: string
  /** A touch of lighter paper: the white of an eye, teeth, a collar. */
  light: string
  ink: string
  second: string
}

export class Block {
  private readonly black: Plate = []
  private readonly colour: Plate = []
  private readonly warp: (p: Pt) => Pt
  private readonly seed: number

  constructor(seed: number, tremor = 1.5) {
    this.seed = seed
    const r = random(seed * 7919 + 13)
    const waves = [118, 64, 37, 210].map((length, k) => {
      const a = r() * Math.PI * 2
      return {
        x: Math.cos(a) / length,
        y: Math.sin(a) / length,
        p: r() * 6.283,
        q: r() * 6.283,
        weight: [0.5, 0.28, 0.12, 0.4][k],
      }
    })
    this.warp = ([x, y]) => {
      let [dx, dy] = [0, 0]
      for (const w of waves) {
        const t = (x * w.x + y * w.y) * 6.283
        dx += Math.sin(t + w.p) * w.weight
        dy += Math.sin(t * 1.13 + w.q) * w.weight
      }
      return [x + dx * tremor, y + dy * tremor]
    }
  }

  private put(plate: Plate, colour: string, d: string) {
    const last = plate[plate.length - 1]
    if (last?.colour === colour) last.d += d
    else plate.push({ colour, d })
  }

  private area(points: readonly P[]): string {
    return pathOf(curve(points, true).map(this.warp))
  }

  private stroke(
    points: readonly P[],
    width: number,
    { from = 0.55, to = 0.55, over = 14 }: PenEnds,
    closed = false
  ): string {
    const line = curve(points, closed, 3).map(this.warp)
    const n = line.length
    const phase = points[0][0] * 0.13 + points[0][1] * 0.07 + this.seed
    let run = 0
    const lengths = line.map(
      (p, i) => (run += i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0)
    )
    const reach = Math.min(over, run / 2) || 1
    const left: Pt[] = []
    const right: Pt[] = []
    line.forEach((p, i) => {
      const a = line[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]
      const b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, ny] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length]
      const s = lengths[i]
      let w = width * (1 + 0.1 * Math.sin(s / 21 + phase) + 0.05 * Math.sin(s / 9 + phase * 2))
      if (!closed) {
        const start = Math.min(1, s / reach)
        const end = Math.min(1, (run - s) / reach)
        w *=
          (from + (1 - from) * Math.sin((start * Math.PI) / 2)) *
          (to + (1 - to) * Math.sin((end * Math.PI) / 2))
      }
      left.push([p[0] + (nx * w) / 2, p[1] + (ny * w) / 2])
      right.push([p[0] - (nx * w) / 2, p[1] - (ny * w) / 2])
    })
    if (closed) {
      const [outer, inner] =
        Math.abs(turning(left)) > Math.abs(turning(right)) ? [left, right] : [right, left]
      return pathOf(outer, 0.35) + pathOf(inner, 0.35, true)
    }
    // blunt ends get a small nose, so a line never looks sawn off
    const cap = (i: number, away: number): Pt => {
      const other = line[i + away] ?? line[i]
      const length = Math.hypot(line[i][0] - other[0], line[i][1] - other[1]) || 1
      const w = Math.hypot(left[i][0] - right[i][0], left[i][1] - right[i][1])
      return [
        line[i][0] + ((line[i][0] - other[0]) / length) * w * 0.42,
        line[i][1] + ((line[i][1] - other[1]) / length) * w * 0.42,
      ]
    }
    return pathOf([cap(0, 1), ...left, cap(n - 1, -1), ...right.reverse()], 0.35)
  }

  /** Bare paper: nothing is printed here. */
  paper(points: readonly P[]) {
    const d = this.area(points)
    this.put(this.black, '#000', d)
    this.put(this.colour, 'paper', d)
    return this
  }
  /** Flat black on bare paper, so what is cut out of it is paper. */
  ink(points: readonly P[]) {
    const d = this.area(points)
    this.put(this.black, '#fff', d)
    this.put(this.colour, 'paper', d)
    return this
  }
  /** Flat black over what the colour plate already holds: a cut shows that colour. */
  over(points: readonly P[]) {
    this.put(this.black, '#fff', this.area(points))
    return this
  }
  /** Lighter paper. */
  light(points: readonly P[]) {
    const d = this.area(points)
    this.put(this.black, '#000', d)
    this.put(this.colour, 'light', d)
    return this
  }
  /** Flat second colour, with no black left on it. */
  second(points: readonly P[]) {
    const d = this.area(points)
    this.put(this.black, '#000', d)
    this.put(this.colour, 'second', d)
    return this
  }
  /** A black line. */
  line(points: readonly P[], width = 7, ends: PenEnds = {}) {
    this.put(this.black, '#fff', this.stroke(points, width, ends))
    return this
  }
  /** A black line that closes. */
  ring(points: readonly P[], width = 7) {
    this.put(this.black, '#fff', this.stroke(points, width, {}, true))
    return this
  }
  /** A line cut out of the black: it runs thin at both ends like the gouge does. */
  cut(points: readonly P[], width = 5, ends: PenEnds = {}) {
    this.put(
      this.black,
      '#000',
      this.stroke(points, width, { from: 0.15, to: 0.15, over: 26, ...ends })
    )
    return this
  }
  /** Paper line through both plates, to keep two dark things apart. */
  gap(points: readonly P[], width = 8, closed = false) {
    const d = this.stroke(points, width, { from: 1, to: 1 }, closed)
    this.put(this.black, '#000', d)
    this.put(this.colour, 'paper', d)
    return this
  }

  /** The finished print. Without `ground` only the drawn shapes are there, to lay over another print. */
  svg({ paper, light, ink, second }: PrintColours, { ground = true } = {}): string {
    const r = random(this.seed * 31 + 5)
    const [w, h] = [BOX_W * FINE, BOX_H * FINE]
    const speck = (x: number, y: number, size: number) => {
      const s = Math.max(2, Math.round(size * FINE))
      return `M${Math.round(x * FINE)} ${Math.round(y * FINE)}h${s}l${-Math.round(s / 3)} ${s}h${-Math.round(s / 2)}z`
    }
    // where the ink did not take: a few larger specks, and a fine grain that repeats
    let specks = ''
    for (let i = 0; i < 90; i++) specks += speck(r() * BOX_W, r() * BOX_H, 0.8 + r() ** 3 * 2.6)
    let grain = ''
    const TILE = 150
    for (let i = 0; i < 170; i++)
      grain += speck(r() * (TILE - 2), r() * (TILE - 2), 0.6 + r() * 0.9)
    const colours: Record<string, string> = { paper, light, second }
    const paths = (plate: Plate, colour: (c: string) => string) =>
      plate.map((p) => `<path fill="${colour(p.colour)}" d="${p.d}"/>`).join('')
    const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${BOX_W}" height="${BOX_H}" viewBox="0 0 ${w} ${h}">`
    const mask = `<mask id="k" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">${paths(this.black, (c) => c)}`
    const colourPlate = `<g transform="translate(14 11)">${paths(this.colour, (c) => colours[c])}</g>`
    const blackPlate = `<rect width="${w}" height="${h}" fill="${ink}" mask="url(#k)"/></svg>`
    if (!ground) return `${open}<defs>${mask}</mask></defs>${colourPlate}${blackPlate}`
    return (
      `${open}<defs><pattern id="g" width="${TILE * FINE}" height="${TILE * FINE}" patternUnits="userSpaceOnUse"><path d="${grain}"/></pattern>` +
      `${mask}<rect width="${w}" height="${h}" fill="url(#g)" opacity=".3"/><path d="${specks}"/></mask></defs>` +
      `<rect width="${w}" height="${h}" fill="${paper}"/>${colourPlate}` +
      `<path fill="${paper}" opacity=".7" d="${specks}"/>${blackPlate}`
    )
  }
}
