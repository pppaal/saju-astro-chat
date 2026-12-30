// src/lib/social/toon/art/cards/shared.ts
//
// Small things that several people of the cards share: where a head sits, stars, moons, loose hair.

import type { ToonFace } from '../../types'
import {
  FACE_PLAN,
  type EyeKind,
  type FacePlan,
  type FaceSpec,
  type Look,
  faceParts,
} from '../face'
import { INK, PAPER, at, fill, line, n, shape } from '../kit'

/**
 * All people are drawn around the middle of the face (0,0; the chin is near y = 68).
 * The contract wants the base of the neck as origin: that is this much further down.
 */
export const NECK = 76

/** From "middle of the face" to "base of the neck". */
export const seat = (draw: () => string): string => at(0, -NECK, 1, draw)

/** The same for a head, a little larger than life; the chin stays where it is. */
export const seatHead = (s: number, draw: () => string): string =>
  at(0, 68 - NECK - 68 * s, s, draw)

/** A black (or coloured) shape that keeps a paper line around it, so that it does not drown in a dark ground. */
export const rim = (d: string, k = 12): string =>
  `<path d="${d}" fill="${PAPER}" stroke="${PAPER}" stroke-width="${2 * k}" stroke-linejoin="round"/>`

/** A four-pointed star. */
export const sparkle = (x: number, y: number, r: number, color: string = PAPER): string =>
  fill(
    `M${n(x)} ${n(y - r)}L${n(x + r * 0.24)} ${n(y - r * 0.24)}L${n(x + r)} ${n(y)}L${n(
      x + r * 0.24
    )} ${n(y + r * 0.24)}L${n(x)} ${n(y + r)}L${n(x - r * 0.24)} ${n(y + r * 0.24)}L${n(
      x - r
    )} ${n(y)}L${n(x - r * 0.24)} ${n(y - r * 0.24)}Z`,
    color
  )

/** Path of a five-pointed star. */
export function starPath(x: number, y: number, r: number, inner = 0.48): string {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * i) / 5 - Math.PI / 2
    const q = i % 2 ? r * inner : r
    d += `${i ? 'L' : 'M'}${n(x + q * Math.cos(a))} ${n(y + q * Math.sin(a))}`
  }
  return d + 'Z'
}

/** A thin moon, printed. */
export const crescent = (
  x: number,
  y: number,
  r: number,
  rotate = 0,
  color: string = PAPER
): string =>
  at(
    x,
    y,
    1,
    () =>
      fill(
        `M${n(-r * 0.2)} ${n(-r)}A${n(r)} ${n(r)} 0 1 0 ${n(r * 0.98)} ${n(r * 0.2)}A${n(
          r * 0.86
        )} ${n(r * 0.86)} 0 0 1 ${n(-r * 0.2)} ${n(-r)}Z`,
        color
      ),
    rotate
  )

/** One loose hair: thick at the root, thin at the end. */
export function wisp(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  w = 8
): string {
  const dx = x1 - x0
  const dy = y1 - y0
  const l = Math.hypot(dx, dy) || 1
  const a = ((-dy / l) * w) / 2
  const b = ((dx / l) * w) / 2
  return shape(
    `M${n(x0 - a)} ${n(y0 - b)}Q${n(cx - a * 0.7)} ${n(cy - b * 0.7)} ${x1} ${y1}Q${n(
      cx + a * 0.7
    )} ${n(cy + b * 0.7)} ${n(x0 + a)} ${n(y0 + b)}Z`,
    INK,
    3.5
  )
}

/** Where the lashes grow, seen from the middle of the eye (radius 20); shut and heart eyes have none. */
const LASH: Partial<Record<EyeKind, string>> = {
  open: 'M17 -11L28 -19M20 -3L32 -6',
  beam: 'M19 -13L30 -22M22 -4L34 -8',
  smug: 'M20 -5L33 -13M20 -2L34 -2',
  half: 'M19 -5L33 -12M19 -3L34 -2',
  slit: 'M22 -2L34 -9',
  wide: 'M24 -18L35 -27M28 -6L41 -10',
  mad: 'M22 -16L33 -25M24 -5L37 -9',
  slant: 'M16 -14L27 -22M20 -8L32 -12',
  arc: 'M19 3L31 -1',
  shut: 'M19 3L31 7',
  droop: 'M19 7L32 5',
  dead: 'M20 -13L31 -21',
}

export interface PersonSpec extends Partial<FaceSpec> {
  /** the nose, drawn between eyes and mouth; `turn` = how far the face slides */
  nose: (turn: number) => string
  lashes?: boolean
  /** 'up' for somebody who hangs upside down: tears and sweat run towards the hair */
  water?: 'down' | 'up'
  /** anything else on the skin that slides with the face: freckles, wrinkles, a small beard */
  under?: (turn: number, plan: FacePlan) => string
}

/** A face with skin around (0, 0), chin near y = 68: the shared parts plus a nose and lashes. */
export function personFace(face: ToonFace | FacePlan, look: Look, spec: PersonSpec): string {
  const { nose, lashes, under, water, ...rest } = spec
  const plan = typeof face === 'string' ? FACE_PLAN[face] : face
  const full: FaceSpec = {
    eyes: { x: 23.5, y: -9, r: 16 },
    mouth: { y: 38, s: 0.7 },
    skin: PAPER,
    cheeks: { x: 37, y: 20, r: 8.5 },
    edge: 66,
    chin: 62,
    ...rest,
  }
  // the scream is wide: a bit smaller, so that chin and jaw stay visible around it
  if (plan.mouth === 'scream') {
    full.mouth = { y: full.mouth.y - 5, s: full.mouth.s * 0.84 }
  }
  const f = faceParts(plan, look, full)
  const { x, y, r } = full.eyes
  const lash = lashes
    ? ([-1, 1] as const)
        .map((side, i) => {
          const d = LASH[plan.eyes[i]]
          return d ? at(f.turn + side * x, y, r / 20, () => line(d, INK, 5), 0, side) : ''
        })
        .join('')
    : ''
  const extra = water === 'up' ? at(0, 2 * y, 1, () => f.extra, 180, -1) : f.extra
  return (
    (under ? under(f.turn, plan) : '') +
    f.cheeks +
    lash +
    f.eyes +
    f.brows +
    nose(f.turn) +
    f.mouth +
    extra
  )
}
