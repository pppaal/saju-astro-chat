// src/lib/social/toon/art/face.ts
//
// The fourteen faces, shared by everybody in toon/art: eyes, brows, mouth, blush, tears, sweat.
// A character says where its eyes and mouth are and on which colour they sit (`FaceSpec`); this file does the rest.
//
//   const f = faceParts('panic', look, { eyes: { x: 22, y: -8, r: 15 }, mouth: { y: 38, s: 0.8 }, skin: PAPER })
//   f.cheeks + f.eyes + myNose(f.turn) + f.mouth + f.extra
//
// `f.turn` is how far the face slides towards the look; move nose and glasses along with it.
// Characters with a beak, a skull or a lid of their own take `FACE_PLAN` and single parts.

import type { ToonFace } from '../types'
import {
  INK,
  NIGHT,
  PAPER,
  PINK,
  RED,
  WHITE,
  at,
  chain,
  dot,
  drop,
  fill,
  line,
  n,
  oval,
  roundRect,
  shape,
  union,
} from './kit'

export type Look = readonly [number, number]
export type Side = -1 | 1

export type EyeKind =
  | 'open'
  | 'beam'
  | 'arc'
  | 'smug'
  | 'half'
  | 'slit'
  | 'wide'
  | 'mad'
  | 'slant'
  | 'tight'
  | 'shut'
  | 'droop'
  | 'dead'
  | 'heart'
export type BrowKind =
  | 'none'
  | 'soft'
  | 'high'
  | 'flat'
  | 'cocked'
  | 'low'
  | 'sad'
  | 'fear'
  | 'fury'
export type MouthKind =
  | 'none'
  | 'smile'
  | 'laugh'
  | 'grin'
  | 'smirk'
  | 'flat'
  | 'purse'
  | 'wobble'
  | 'scream'
  | 'gasp'
  | 'wail'
  | 'snarl'
  | 'doze'
  | 'numb'
  | 'adore'
export type PupilKind = 'round' | 'slit' | 'goat'

export interface FacePlan {
  /** left eye, right eye (as we see them) */
  eyes: readonly [EyeKind, EyeKind]
  brows: readonly [BrowKind, BrowKind]
  mouth: MouthKind
  /** size of the blush; 0 = pale */
  blush: number
  extra: 'none' | 'sweat' | 'spray' | 'tears'
}

const plan = (
  eyes: EyeKind | readonly [EyeKind, EyeKind],
  brows: BrowKind | readonly [BrowKind, BrowKind],
  mouth: MouthKind,
  blush = 1,
  extra: FacePlan['extra'] = 'none'
): FacePlan => ({
  eyes: typeof eyes === 'string' ? [eyes, eyes] : eyes,
  brows: typeof brows === 'string' ? [brows, brows] : brows,
  mouth,
  blush,
  extra,
})

/** What each face is made of. Copy an entry and change one part for a character with its own habit. */
export const FACE_PLAN: Record<ToonFace, FacePlan> = {
  calm: plan('open', 'soft', 'smile'),
  happy: plan('arc', 'high', 'laugh', 1.25),
  grin: plan('beam', 'high', 'grin', 1.1),
  smug: plan('smug', ['cocked', 'low'], 'smirk'),
  deadpan: plan('half', 'flat', 'flat'),
  suspicious: plan('slit', ['low', 'cocked'], 'purse', 0.8),
  worried: plan('open', 'sad', 'wobble', 0.8, 'sweat'),
  panic: plan('mad', 'fear', 'scream', 0, 'spray'),
  shock: plan('wide', 'high', 'gasp', 0),
  cry: plan('tight', 'sad', 'wail', 1.1, 'tears'),
  angry: plan('slant', 'fury', 'snarl', 1.1),
  sleepy: plan(['shut', 'droop'], ['none', 'high'], 'doze'),
  dead_inside: plan('dead', 'none', 'numb', 0),
  love: plan('heart', 'high', 'adore', 1.35),
}

export interface FaceSpec {
  /** eye centres at (-x, y) and (x, y), radius r of the white */
  eyes: { x: number; y: number; r: number }
  /** s = 1 draws a mouth about 60 wide; `on` = the colour it sits on, when that is not the skin */
  mouth: { y: number; s: number; x?: number; on?: string }
  /** colour under the eyes; a pair when one eye sits on a patch */
  skin: string | readonly [string, string]
  /** colour of the eyelids, default: the skin */
  lid?: string
  pupil?: PupilKind
  /** false = no lines under tired eyes (glasses sit there) */
  bags?: boolean
  brow?: {
    dx?: number
    dy?: number
    w?: number
    color?: string | readonly [string, string]
    k?: number
  }
  cheeks?: { x: number; y: number; r: number }
  /** half width of the head at eye height: sweat flies from here */
  edge?: number
  /** where the tears drip off */
  chin?: number
  /** how far the face slides when looking sideways, default 5 */
  turn?: number
}

export const isDark = (color: string): boolean => color === INK || color === NIGHT
/** Colour of a line on the given ground. */
export const inkOn = (ground: string): string => (isDark(ground) ? PAPER : INK)
/** A shape whose outline can be seen on dark skin too. */
const edged = (d: string, inside: string, on: string, k = 6): string =>
  isDark(on) ? fill(d, inside) + line(d, PAPER, k * 0.75) : shape(d, inside, k)

/* ------------------------------------------------------------------ eyes, drawn with radius 20 */

const HEART =
  'M0 27C-42 -2 -32 -30 -14 -28C-5 -27 -1 -20 0 -15C1 -20 5 -27 14 -28C32 -30 42 -2 0 27Z'

/** The part of a circle above (or below) a slanted cut: an eyelid. */
function lidPath(r: number, inner: number, outer: number, below = false): string {
  const xi = -Math.sqrt(Math.max(0, r * r - inner * inner))
  const xo = Math.sqrt(Math.max(0, r * r - outer * outer))
  const large = below === inner + outer < 0 ? 1 : 0
  return `M${n(xi)} ${n(inner)}A${r} ${r} 0 ${large} ${below ? 0 : 1} ${n(xo)} ${n(outer)}Z`
}

export interface EyeOptions {
  skin: string
  lid?: string
  pupil?: PupilKind
  bags?: boolean
}

/** One eye around (0, 0). Inside, +x points away from the nose. */
export function eye(
  kind: EyeKind,
  x: number,
  y: number,
  r: number,
  side: Side,
  look: Look,
  o: EyeOptions
): string {
  const c = inkOn(o.skin)
  const lx = look[0] * side
  const ly = look[1]
  const lidColor = o.lid ?? o.skin
  const pupil = (px: number, py: number, size: number): string => {
    if (o.pupil === 'goat')
      return fill(
        roundRect(
          px - size * 1.25,
          py - size * 0.62,
          size * 2.5,
          size * 1.24,
          Math.min(4, size / 2)
        )
      )
    if (o.pupil === 'slit') return dot(px, py, size * 0.5, INK, size * 1.35)
    return dot(px, py, size, INK, size * 1.12)
  }
  const lid = (inner: number, outer: number, size = 20): string =>
    isDark(o.skin) && !o.lid
      ? fill(lidPath(size + 1, inner, outer), o.skin) +
        line(lidPath(size, inner, outer).slice(0, -1), PAPER, 3.5)
      : shape(lidPath(size, inner, outer), lidColor, 6)
  const bag = (dy: number): string =>
    o.bags === false ? '' : line(`M-15 ${dy}Q0 ${dy + 10} 15 ${dy}`, c, 4)
  const draw = (): string => {
    switch (kind) {
      case 'open':
        return oval(0, 0, 20, WHITE, 6) + pupil(lx * 9, ly * 8, 9.5)
      case 'beam':
        return (
          oval(0, 0, 22, WHITE, 6) +
          pupil(lx * 8, ly * 5 - 3, 11.5) +
          (isDark(o.skin)
            ? fill(lidPath(23, 10, 7, true), o.skin)
            : shape(lidPath(22, 10, 7, true), o.skin, 6))
        )
      case 'smug':
        return (
          oval(0, 0, 21, WHITE, 6) +
          pupil((look[0] === 0 ? side : lx) * 9, Math.max(ly * 6, 6), 9) +
          lid(1, -3, 21) +
          (isDark(o.skin) ? '' : shape(lidPath(21, 15, 13, true), lidColor, 5))
        )
      case 'half':
        return (
          oval(0, 0, 20, WHITE, 6) + pupil(lx * 9, Math.max(ly * 8, 4), 8.5) + lid(-3, -3) + bag(28)
        )
      case 'slit': {
        const h = side > 0 ? 14 : 9
        const d = `M-24 1Q0 ${-h - 6} 25 -3Q0 ${h + 6} -24 1Z`
        return (
          (isDark(o.skin) ? fill(d, WHITE) : shape(d, WHITE, 7)) +
          pupil((look[0] === 0 ? side : lx) * 10, 0, o.pupil === 'goat' ? 5 : h * 0.62) +
          (o.bags === false ? '' : line('M-14 20Q2 25 16 17', c, 4))
        )
      }
      case 'wide':
        return oval(0, -2, 27, WHITE, 6, 29) + pupil(lx * 13, ly * 13 - 2, 5)
      case 'mad':
        return side < 0
          ? oval(-1, -3, 29, WHITE, 6, 30) + pupil(lx * 12 - 3, ly * 12 + 3, 4.5)
          : oval(1, 1, 21, WHITE, 6, 23) + pupil(lx * 8 + 2, ly * 8 - 5, 4)
      case 'slant':
        return (
          oval(0, 0, 21, WHITE, 6) + pupil(lx * 7 - 2, Math.max(ly * 7, 4), 6.5) + lid(7, -13, 21)
        )
      case 'tight':
        return line('M18 -15L-14 0L18 14', c, 8)
      case 'arc':
        return line('M-21 9C-13 -19 13 -19 21 9', c, 8)
      case 'shut':
        return line('M-20 -1C-12 14 12 14 20 -1', c, 8) + line('M12 9L17 15M0 11L0 19', c, 4)
      case 'droop':
        return oval(0, 0, 20, WHITE, 6) + pupil(lx * 8, 10, 8) + lid(8, 6) + bag(28)
      case 'dead':
        return oval(0, 0, 23, WHITE, 6) + pupil(lx * 10, ly * 10, 3.6) + bag(30) + bag(39)
      case 'heart':
        if (isDark(o.skin)) return line(HEART, PAPER, 9) + fill(HEART, RED)
        return o.skin === RED
          ? line(HEART, INK, 17) + line(HEART, PAPER, 8) + fill(HEART, RED)
          : shape(HEART, RED, 7)
    }
  }
  return at(x, y, r / 20, draw, 0, side)
}

/* ------------------------------------------------------------------ brows, same box as the eye */

/** One brow over an eye at (x, y) with radius r. `lift` raises it (wide eyes need room). */
export function brow(
  kind: BrowKind,
  x: number,
  y: number,
  r: number,
  side: Side,
  o: { color: string; lift?: number; w?: number; k?: number }
): string {
  if (kind === 'none') return ''
  const w = o.w ?? 1
  const X = (v: number): number => n(v * w)
  const k = o.k ?? 1
  const shapes: Record<Exclude<BrowKind, 'none'>, readonly [string, number]> = {
    soft: [`M${X(-15)} -31Q0 -38 ${X(16)} -30`, 7],
    high: [`M${X(-17)} -35Q0 -52 ${X(18)} -34`, 7],
    flat: [`M${X(-20)} -29L${X(20)} -29`, 9],
    cocked: [`M${X(-18)} -34Q${X(2)} -58 ${X(20)} -36`, 8],
    low: [`M${X(-20)} -23L${X(20)} -29`, 9],
    sad: [`M${X(-18)} -44Q${X(4)} -38 ${X(21)} -24`, 8],
    fear: [`M${X(-13)} -50Q${X(4)} -48 ${X(18)} -36`, 8],
    fury: [`M${X(-25)} -8L${X(22)} -32`, 11],
  }
  const [d, weight] = shapes[kind]
  return at(x, y - (o.lift ?? 0) * (r / 20), r / 20, () => line(d, o.color, weight * k), 0, side)
}

/* ------------------------------------------------------------------ mouth, about 60 wide */

/** One mouth around (0, 0). `on` = the colour it sits on. */
export function mouth(kind: MouthKind, x: number, y: number, s: number, on: string): string {
  const c = inkOn(on)
  const dark = isDark(on)
  const hole = dark ? RED : INK
  const tongue = dark ? PINK : RED
  const draw = (): string => {
    switch (kind) {
      case 'none':
        return ''
      case 'smile':
        return line('M-24 -4Q0 18 24 -4', c, 7)
      case 'laugh':
        return (
          edged('M-36 -10C-16 -2 16 -2 36 -10C38 38 -38 38 -36 -10Z', RED, on, 6) +
          fill('M-31 -6C-14 0 14 0 31 -6L29 4C14 9 -14 9 -29 4Z', WHITE)
        )
      case 'grin':
        // clean teeth: a line for every tooth looks like a skull, one across like a mask
        return (
          edged(
            'M-48 -16C-22 0 22 0 48 -16C50 22 24 32 0 32C-24 32 -50 22 -48 -16Z',
            WHITE,
            on,
            6
          ) + line('M0 -3L0 9M-19 -6L-18 4M19 -6L18 4', INK, 3)
        )
      case 'smirk':
        return line('M-24 3Q8 20 30 -11', c, 7) + line('M22 -19Q34 -15 36 -4', c, 5)
      case 'flat':
        return line('M-20 1L20 1', c, 8)
      case 'purse':
        return line('M-6 6C0 -5 14 -7 24 1', c, 8) + line('M6 14L15 13', c, 4)
      case 'wobble':
        return line('M-30 5Q-22 -10 -15 3T0 3T15 3T30 2', c, 7)
      case 'scream':
        return (
          edged(
            'M-38 -20C-26 -28 -13 -16 0 -23C13 -16 26 -28 38 -20C50 2 46 32 34 42C22 48 12 36 0 42C-12 36 -22 48 -34 42C-46 32 -50 2 -38 -20Z',
            hole,
            on,
            6
          ) +
          fill(
            'M-31 -16C-22 -20 -12 -10 0 -16C12 -10 22 -20 31 -16L33 -5C20 -10 12 -1 0 -6C-12 -1 -20 -10 -33 -5Z',
            WHITE
          ) +
          fill(
            'M-24 31C-20 10 -6 12 0 19C6 12 20 10 24 31C14 32 8 30 0 34C-8 30 -14 32 -24 31Z',
            tongue
          )
        )
      case 'gasp':
        return (
          edged('M0 -18C24 -18 24 42 0 42C-24 42 -24 -18 0 -18Z', hole, on, 6) +
          fill('M-11 30C-9 18 9 18 11 30C7 39 -7 39 -11 30Z', tongue)
        )
      case 'wail':
        return (
          edged(
            'M-38 26C-46 -30 46 -30 38 26C24 12 14 24 0 16C-14 24 -24 12 -38 26Z',
            hole,
            on,
            6
          ) + fill('M-20 13C-14 0 14 0 20 13C12 13 8 14 0 11C-8 14 -12 13 -20 13Z', tongue)
        )
      case 'snarl':
        return (
          edged('M-40 20C-44 -24 44 -24 40 20C20 8 -20 8 -40 20Z', WHITE, on, 7) +
          line('M-20 -9L-21 11M0 -12L0 9M20 -9L21 11M-38 3L-20 -1L0 -2L20 -1L38 3', INK, 4)
        )
      case 'doze':
        return (
          edged('M2 -8C15 -8 15 14 2 14C-11 14 -11 -8 2 -8Z', hole, on, 6) +
          edged('M11 8C22 10 24 26 22 38C20 48 8 46 9 36C10 26 6 18 11 8Z', WHITE, on, 5)
        )
      case 'numb':
        return line('M-28 0L18 0Q27 0 30 9', c, 7)
      case 'adore':
        return (
          edged('M-28 -8C-12 0 12 0 28 -8C30 30 -30 30 -28 -8Z', hole, on, 6) +
          fill('M-16 12C-12 2 12 2 16 12C10 22 -10 22 -16 12Z', tongue)
        )
    }
  }
  return at(x, y, s, draw)
}

/* ------------------------------------------------------------------ water */

/** Two streams from the eyes to the chin, with drops flying off. */
export function tears(x: number, y: number, r: number, chin: number, turn = 0): string {
  const w = r * 0.36
  return ([-1, 1] as const)
    .map(
      (f) =>
        union(
          chain([
            [turn + f * (x + r * 0.25), y + r * 0.55, w * 0.8],
            [turn + f * (x + r * 0.45), y + (chin - y) * 0.45, w],
            [turn + f * (x + r * 0.32), y + (chin - y) * 0.75, w * 1.05],
            [turn + f * (x + r * 0.42), chin, w * 1.45],
          ]),
          WHITE,
          5
        ) + drop(turn + f * (x + r * 2.2), y - r * 0.1, r / 26, f * 250)
    )
    .join('')
}

/** One drop on the temple. */
export const sweat = (edge: number, y: number, r: number): string =>
  drop(edge, y - r * 0.9, Math.max(0.8, r / 17), -8)

/** Sweat that flies off on both sides, round end first. */
export const spray = (edge: number, y: number, r: number): string => {
  const s = Math.max(0.75, r / 20)
  return ([-1, 1] as const)
    .map(
      (f) =>
        drop(f * (edge + r * 0.15), y - r * 2.5, s * 0.9, f * 215) +
        drop(f * (edge + r * 1.05), y - r * 1, s * 1.15, f * 250) +
        drop(f * (edge + r * 0.7), y + r * 0.9, s * 0.8, f * 280)
    )
    .join('')
}

/* ------------------------------------------------------------------ all together */

export interface FaceParts {
  /** how far nose, glasses and the like move with the look */
  turn: number
  cheeks: string
  eyes: string
  brows: string
  mouth: string
  /** tears and sweat, on top of everything */
  extra: string
}

/** Hearts and slits are wider than an eye; the two must not touch. */
const eyeSize = (kind: EyeKind, x: number, r: number): number =>
  kind === 'heart' ? Math.min(r, x * 0.62) : kind === 'slit' ? Math.min(r, x * 0.68) : r

/** The single layers, so that a character can put its nose between them. `eyes` does not contain the brows. */
export function faceParts(face: ToonFace | FacePlan, look: Look, spec: FaceSpec): FaceParts {
  const p = typeof face === 'string' ? FACE_PLAN[face] : face
  const { x, y, r } = spec.eyes
  const turn = look[0] * (spec.turn ?? 5)
  const skins = typeof spec.skin === 'string' ? ([spec.skin, spec.skin] as const) : spec.skin
  const edge = spec.edge ?? x + r * 2
  const blush = spec.cheeks
  const sides = [-1, 1] as const
  return {
    turn,
    cheeks:
      blush && p.blush > 0
        ? sides
            .map((f) =>
              dot(
                turn * 0.6 + f * blush.x,
                blush.y,
                blush.r * p.blush,
                RED,
                blush.r * p.blush * 0.9
              )
            )
            .join('')
        : '',
    eyes: sides
      .map((f, i) =>
        eye(p.eyes[i], turn + f * x, y, eyeSize(p.eyes[i], x, r), f, look, {
          skin: skins[i],
          lid: spec.lid,
          pupil: spec.pupil,
          bags: spec.bags,
        })
      )
      .join(''),
    brows: sides
      .map((f, i) => {
        const up = ['wide', 'mad', 'heart', 'tight'].includes(p.eyes[i])
        return brow(
          p.brows[i],
          turn + f * (x + (spec.brow?.dx ?? 0)),
          y + (spec.brow?.dy ?? 0),
          r,
          f,
          {
            color:
              (typeof spec.brow?.color === 'string' ? spec.brow.color : spec.brow?.color?.[i]) ??
              inkOn(skins[i]),
            w: spec.brow?.w,
            k: spec.brow?.k,
            lift: up ? 6 : 0,
          }
        )
      })
      .join(''),
    mouth: mouth(
      p.mouth,
      turn + (spec.mouth.x ?? 0),
      spec.mouth.y,
      spec.mouth.s,
      spec.mouth.on ?? skins[0]
    ),
    extra:
      p.extra === 'tears'
        ? tears(x, y, r, spec.chin ?? spec.mouth.y + 12, turn)
        : p.extra === 'sweat'
          ? sweat(edge, y, r)
          : p.extra === 'spray'
            ? spray(edge, y, r)
            : '',
  }
}

/** Everything in the usual order, for a face without anything in between. */
export function drawFace(face: ToonFace | FacePlan, look: Look, spec: FaceSpec): string {
  const f = faceParts(face, look, spec)
  return f.cheeks + f.eyes + f.brows + f.mouth + f.extra
}
