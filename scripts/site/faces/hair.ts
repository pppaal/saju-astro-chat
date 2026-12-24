// Hair, black or grey, and the lines of a face over fifty. The twelve portraits are drawn once: for an
// older reader the same shapes are printed as light hair with ink strands, and a few lines are added.
import type { Block, P } from './block'
import { flip } from './look'
import { cheekFold, cuts, type Place } from './parts'

export interface Hair {
  /** What hangs or stands behind the head. */
  back(shape: readonly P[]): void
  /** What lies on the forehead; `depth` as in headPlace. */
  front(shape: readonly P[], depth: number): void
  strands(depth: number, width: number, lines: readonly (readonly P[])[]): void
}

/** Half way between two strands, when they run side by side. */
function between(a: readonly P[], b: readonly P[]): P[] | null {
  if (a.length !== b.length) return null
  const near = a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < 52)
  return near ? a.map((p, i): P => [(p[0] + b[i][0]) / 2, (p[1] + b[i][1]) / 2]) : null
}

export function hairOf(b: Block, m: Place, grey: boolean): Hair {
  if (!grey)
    return {
      back: (shape) => {
        b.gap(m(shape, 0), 12, true)
        b.ink(m(shape, 0))
      },
      front: (shape, depth) => void b.ink(m(shape, depth)),
      strands: (depth, width, lines) => cuts(b, m, depth, width, lines),
    }
  const light = (shape: P[]) => {
    b.light(shape)
    b.ring(shape, 7)
  }
  return {
    back: (shape) => light(m(shape, 0)),
    front: (shape, depth) => light(m(shape, depth)),
    strands: (depth, width, lines) => {
      const more = lines.slice(1).map((line, i) => between(lines[i], line))
      const ends = { from: 0.2, to: 0.1, over: 30 }
      for (const line of lines) b.line(m(line, depth), width, ends)
      for (const line of more) if (line) b.line(m(line, depth), width * 0.62, ends)
    },
  }
}

interface AgeLines {
  /** False when the hair hides the forehead. */
  forehead?: boolean
  /** On which sides the portrait does not have the fold beside the mouth yet. */
  folds?: readonly (1 | -1)[]
}

/** Forehead, corners of the eyes, under the eyes, beside the mouth. */
export function ageLines(b: Block, m: Place, { forehead = true, folds = [1, -1] }: AgeLines = {}) {
  const line = (points: P[], width: number) =>
    b.line(m(points), width, { from: 0.15, to: 0.15, over: 24 })
  if (forehead) {
    line(
      [
        [-44, -66],
        [-16, -71],
        [14, -69],
        [42, -65],
      ],
      3.6
    )
    line(
      [
        [-28, -82],
        [0, -85],
        [28, -81],
      ],
      3.2
    )
  }
  for (const side of [1, -1] as const) {
    const s = (p: P[]) => (side === 1 ? p : flip(p))
    line(
      s([
        [92, -4],
        [100, -9],
        [107, -11],
      ]),
      3.2
    )
    line(
      s([
        [92, 5],
        [101, 7],
        [108, 11],
      ]),
      3.2
    )
    line(
      s([
        [38, 23],
        [56, 29],
        [76, 24],
      ]),
      3.2
    )
  }
  for (const side of folds) cheekFold(b, m, side, { x: 68, from: 70, to: 116, width: 4.2 })
}
