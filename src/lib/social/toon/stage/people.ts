// src/lib/social/toon/stage/people.ts
//
// All arrangements of one to three people that are worth trying in a panel.
import type { Box, ToonActor } from '../types'
import { armsOf, figure, headBox, type Figure } from './actors'
import { peoplePrice, type Setup } from './layout'
import { bottom, common } from './geometry'

const ONE_SIDED: ReadonlySet<string> = new Set([
  'point',
  'wave',
  'facepalm',
  'hold',
  'phone',
  'drink',
])

/** Where somebody stands: x as a part of the width, lift in field units (up is negative). */
type Spot = readonly [number, number]

const SPOTS: Record<1 | 2 | 3, readonly Spot[][]> = {
  1: [[[0.5, 0]], [[0.38, 0]], [[0.62, 0]], [[0.29, 0]], [[0.71, 0]]],
  2: [
    [
      [0.27, 0],
      [0.73, 0],
    ],
    [
      [0.27, -70],
      [0.73, 40],
    ],
    [
      [0.27, 40],
      [0.73, -70],
    ],
    [
      [0.25, -150],
      [0.72, 70],
    ],
    [
      [0.28, 70],
      [0.75, -150],
    ],
  ],
  3: [
    [
      [0.18, -20],
      [0.5, 60],
      [0.82, -20],
    ],
    [
      [0.18, 40],
      [0.5, -70],
      [0.82, 40],
    ],
    [
      [0.18, -90],
      [0.5, 40],
      [0.82, -20],
    ],
    [
      [0.18, 50],
      [0.5, 10],
      [0.82, -100],
    ],
  ],
}

const SCALES: Record<1 | 2 | 3, readonly number[]> = {
  1: [2.15, 2, 1.85, 1.7, 1.55, 1.42, 1.28, 1.14],
  2: [1.5, 1.38, 1.26, 1.15, 1.04, 0.94],
  3: [1.08, 0.98, 0.9, 0.82, 0.74],
}
/** Distance of the neck from the lower edge. */
const SEATS: Record<1 | 2 | 3, readonly number[]> = {
  1: [130, 200, 270, 350],
  2: [170, 240, 310],
  3: [170, 230, 290],
}
/** Distance of the neck from the upper edge for somebody who hangs. */
const HANG = [30, 80, 140]
/** Under a hook he hangs as a whole, by the foot: a head alone, upside down, is no joke. */
const WHOLE = 338
/** From this distance on there is a hook between the upper edge and the people. */
const HOOK = 60

export interface PeopleOptions {
  /** one face that fills the picture */
  close?: boolean
  scales?: readonly number[]
  seats?: readonly number[]
  spots?: readonly Spot[][]
  blocked?: Box[]
  /** upper edge of the picture, where somebody hangs from */
  ceiling?: number
  /** the first picture: only the faces count */
  poster?: boolean
}

/** Which hand somebody uses: first the one towards the others, then also the other one. */
function handSides(actors: readonly ToonActor[]): Array<Array<1 | -1>> {
  const list = actors.slice(0, 3)
  const usual = list.map((_, i): 1 | -1 => (i > 0 && i === list.length - 1 ? -1 : 1))
  const out: Array<Array<1 | -1>> = [usual]
  list.forEach((a, i) => {
    if (!ONE_SIDED.has(a.arms ?? 'rest')) return
    // two people point at each other, never away
    if (list.length === 2 && a.arms === 'point') return
    for (const row of [...out]) out.push(row.map((v, j) => (j === i ? (v === 1 ? -1 : 1) : v)))
  })
  return out
}

export function peopleSetups(
  actors: readonly ToonActor[],
  area: Box,
  options: PeopleOptions = {}
): Setup[] {
  const count = Math.min(3, Math.max(1, actors.length)) as 1 | 2 | 3
  const scales =
    options.scales ?? (options.close ? [2.9, 2.7, 2.5, 2.3, 2.1, 1.9, 1.7] : SCALES[count])
  const seats = options.seats ?? (options.close ? [40, 90, 150, 220] : SEATS[count])
  const spots = options.spots ?? SPOTS[count]
  const want = scales[0]
  const blocked = options.blocked ?? []
  const ceiling = options.ceiling ?? area.y
  const whole = area.y - ceiling > HOOK
  const out: Setup[] = []
  for (const s of scales)
    for (const [v, row] of spots.entries())
      for (const seat of seats)
        for (const hang of !actors.some((a) => figure(a, 0, 0, 1).art.hangs)
          ? [0]
          : whole
            ? [WHOLE]
            : HANG) {
          for (const sides of handSides(actors)) {
            const figures: Figure[] = actors.slice(0, 3).map((a, i) => {
              const [fx, lift] = row[i]
              const x = area.x + fx * area.w
              const f = figure(a, x, 0, s, sides[i])
              f.y = f.art.hangs ? (whole ? area.y : ceiling) + hang * s : bottom(area) - seat + lift
              // the head stays in the middle of its place even when the mouth or a horn is off-centre
              return f
            })
            let price =
              peoplePrice(figures, area, want, options.poster) +
              (count === 1 ? Math.abs(row[0][0] - 0.5) * 22 : v * 1.5) +
              (count > 1 && sides[0] === -1 ? 6 : 0)
            for (const f of figures) {
              const h = headBox(f)
              for (const b of blocked) price += (common(h, b) / (h.w * h.h)) * 900
              // a body that ends in the air
              if (!f.art.hangs && f.y + 338 * f.s < bottom(area)) price += 500
            }
            if (price < 420) out.push({ figures, blocked, price })
          }
        }
  if (out.length) return out
  // nothing pleasant: one small, safe arrangement
  const s = scales[scales.length - 1]
  const figures = actors.slice(0, 3).map((a, i) => {
    const f = figure(a, area.x + spots[0][i][0] * area.w, bottom(area) - seats[0], s, i ? -1 : 1)
    if (f.art.hangs) f.y = whole ? area.y + WHOLE * s : ceiling + 60
    return f
  })
  return [{ figures, blocked, price: 420 }]
}
