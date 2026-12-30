// src/lib/social/toon/art/animals/mood.ts
//
// What a face does to the rest of an animal: ears, jaw, the tilt of the head. The same mood therefore looks
// different on everybody (long ears hang, a comb falls over, a jaw drops), and that is where the jokes are.

import type { ToonFace } from '../../types'
import { INK, PAPER, WHITE, at, chain, fill, line, n, shape, union, type Knot } from '../kit'
import type { MouthKind } from '../face'

export interface Mood {
  /** ears, whiskers, comb: 1 = straight up, -1 = hanging */
  ear: number
  /** how far the chin drops */
  jaw: number
  /** degrees the head leans to our right */
  tilt: number
}

const mood = (ear: number, jaw: number, tilt: number): Mood => ({ ear, jaw, tilt })

export const MOOD: Record<ToonFace, Mood> = {
  calm: mood(0.2, 0, 0),
  happy: mood(0.7, 8, 4),
  grin: mood(0.6, 9, 0),
  smug: mood(0.1, 0, -7),
  deadpan: mood(-0.2, 0, 0),
  suspicious: mood(0.3, 0, 6),
  worried: mood(-0.6, 2, -3),
  panic: mood(1, 26, 0),
  shock: mood(1, 22, 0),
  cry: mood(-1, 16, 0),
  angry: mood(-0.4, 8, 0),
  sleepy: mood(-0.7, 5, 10),
  dead_inside: mood(-1, 0, -4),
  love: mood(0.6, 8, 5),
}

const OPEN: ReadonlySet<MouthKind> = new Set<MouthKind>([
  'laugh',
  'grin',
  'scream',
  'gasp',
  'wail',
  'snarl',
  'adore',
  'doze',
])
export const isOpen = (m: MouthKind): boolean => OPEN.has(m)

/** A paper edge under a black shape, so that it stays readable on dark grounds and on dark clothes. */
export const edge = (d: string): string => line(d, PAPER, 18)

/** Two hairs that sprang loose: somebody who has given up. */
export const frizz = (x: number, y: number, s = 1, color = INK): string =>
  at(x, y, s, () =>
    line('M-10 4C-16 -14 -4 -20 -8 -36M4 4C2 -12 18 -14 12 -30C10 -38 20 -40 24 -34', color, 5)
  )

/** Upper teeth that stick out of a closed mouth. */
export const buckTeeth = (x: number, y: number, s = 1): string =>
  at(
    x,
    y,
    s,
    () => shape('M-11 0L11 0L10 17Q5 20 0 17Q-5 20 -10 17Z', WHITE, 5) + line('M0 1L0 16', INK, 4)
  )

/** Two pointed teeth, `gap` apart. */
export const fangs = (x: number, y: number, gap: number, s = 1): string =>
  ([-1, 1] as const)
    .map((f) => at(x + f * gap, y, s, () => shape('M-7 -1L7 -1L1 17Z', WHITE, 4), 0, f))
    .join('')

/** The inside of an ear: the same bend, thinner and a little shorter. */
export function inside(p: readonly Knot[], k = 0.48): Knot[] {
  const mix = (a: Knot, b: Knot, t: number): Knot => [
    n(a[0] + (b[0] - a[0]) * t),
    n(a[1] + (b[1] - a[1]) * t),
    n((a[2] + (b[2] - a[2]) * t) * k),
  ]
  return p.map((q, i) =>
    i === 0
      ? mix(q, p[1], 0.4)
      : i === p.length - 1
        ? mix(q, p[i - 1], 0.18)
        : ([q[0], q[1], n(q[2] * k)] as const)
  )
}

/** A small sparkle for people who love themselves. */
export const sparkle = (x: number, y: number, s = 1): string =>
  at(x, y, s, () =>
    shape('M0 -26C3 -8 8 -3 24 0C8 3 3 8 0 26C-3 8 -8 3 -24 0C-8 -3 -3 -8 0 -26Z', WHITE, 5)
  )

/** A puff of steam that leaves to our right. */
export const puff = (x: number, y: number, s = 1): string =>
  at(x, y, s, () =>
    union(
      [
        chain(
          [
            [0, 0, 7],
            [16, -4, 11],
          ],
          false
        ),
        chain(
          [
            [34, -14, 15],
            [52, 0, 13],
          ],
          false
        ),
        chain(
          [
            [36, 8, 10],
            [40, 6, 10],
          ],
          false
        ),
      ],
      WHITE,
      5
    )
  )
