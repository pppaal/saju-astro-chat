// What all drawings of the reports share: the colours, the lower edge, and a few shapes.
import { INK, PAPER_SHADE, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import { BOX_W, type Block, type P, type PrintColours } from './block'

/** Two flat colours on paper. `light` is --site-sheet, the others are the ink colours of the site. */
export const COLOURS: PrintColours = {
  paper: PAPER_SHADE,
  light: '#f8f3e8',
  ink: INK,
  second: SEAL,
}

/** Clothes and tables run out of the picture down here. */
export const FLOOR = 704

/** Mirrors points about an upright line. */
export const flip = (points: readonly P[], axis = 0): P[] =>
  points.map((p) => (p.length === 3 ? [2 * axis - p[0], p[1], 1] : [2 * axis - p[0], p[1]]))

/** The same shape on the other side of the picture. */
export const across = (points: readonly P[]): P[] => flip(points, BOX_W / 2)

/** A circle or an oval, or a part of one, in degrees clockwise from the right. */
export function oval(x: number, y: number, rx: number, ry = rx, from = 0, to = 360, n = 14): P[] {
  const whole = to - from === 360
  return Array.from({ length: whole ? n : n + 1 }, (_, i): P => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]
  })
}

/** The pocket the thing looks out of. Drawn last, so it covers the lower end. */
export function pocket(b: Block) {
  const p: P[] = [
    [488, 634, 1],
    [604, 628, 1],
    [608, 706, 1],
    [488, 706, 1],
  ]
  b.gap(p, 12, true)
  b.second(p)
  b.ring(p, 7)
  b.line(
    [
      [489, 651],
      [548, 647],
      [605, 645],
    ],
    5,
    { from: 1, to: 1 }
  )
}
/** A shape with a rim of paper, so that it stays clear of the clothes under it. */
export const piece = (
  b: Block,
  shape: readonly P[],
  kind: 'light' | 'second' | 'ink',
  line = 6.5
) => {
  b.gap(shape, kind === 'ink' ? 11 : 11 + line, true)
  b[kind](shape)
  if (kind !== 'ink') b.ring(shape, line)
}
