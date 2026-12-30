// src/lib/social/toon/art/cards/hermit.ts
//
// IX, the Hermit: black hood, a beard down to the belt, a lantern on a pole. He only wants everybody to go home.

import type { ToonCharacter } from '../../types'
import { hand } from '../arms'
import { FACE_PLAN, type BrowKind, type FacePlan, faceParts } from '../face'
import { INK, PAPER, RED, SAND, at, bar, chain, dot, line, n, shape, union } from '../kit'
import { rim, seat } from './shared'

const HOOD =
  'M-64 84C-108 30 -104 -76 -40 -108C-10 -130 34 -126 60 -98C102 -60 104 34 64 84C40 98 -40 98 -64 84Z'

const lantern = (x: number, y: number, s: number): string =>
  at(
    x,
    y,
    s,
    () =>
      rim('M-40 -46L-18 -68L18 -68L40 -46L46 50L46 66L-46 66L-46 50Z', 9) +
      shape('M-40 -46L-18 -68L18 -68L40 -46Z', INK) +
      shape('M-34 -46L34 -46L38 50L-38 50Z', SAND) +
      shape('M0 -30C16 -10 22 4 20 18C18 34 -18 34 -20 18C-22 4 -12 -2 0 -30Z', RED, 6) +
      dot(0, 20, 8, PAPER) +
      shape('M-46 50L46 50L46 66L-46 66Z', INK)
  )

const body = (): string =>
  seat(
    () =>
      // the lantern hangs on a pole that he holds himself
      bar('M140 420L146 -126', INK, 21) +
      bar('M140 420L146 -126', SAND, 7) +
      lantern(145, -62, 0.86) +
      shape('M-58 60C-104 84 -128 140 -140 420L140 420C128 140 104 84 58 60Z', PAPER) +
      line('M-88 166C-96 240 -100 320 -102 420M88 166C96 240 100 320 102 420', INK, 6) +
      // rope around the waist
      line('M-122 262C-60 282 60 282 122 262', INK, 16) +
      line('M-122 262C-60 282 60 282 122 262', SAND, 6) +
      line('M36 276C40 310 34 340 40 366M50 274C58 304 54 326 62 350', INK, 7) +
      // his arm and his hand around the pole
      union(
        chain(
          [
            [84, 160, 31],
            [112, 232, 29],
            [138, 206, 21],
          ],
          true,
          5
        ),
        PAPER,
        8
      ) +
      shape('M52 130C60 170 70 204 82 232L62 246C50 210 44 170 44 134Z', PAPER, 0) +
      at(143, 186, 0.92, () => hand('hand', 'grip', PAPER), -4)
  )

/** Lift of the bushy brows: inner end, outer end. */
const LIFT: Record<BrowKind, readonly [number, number]> = {
  none: [0, -4],
  soft: [9, -2],
  high: [18, 12],
  flat: [-6, -4],
  cocked: [18, 14],
  low: [-9, 0],
  sad: [17, -6],
  fear: [24, 2],
  fury: [-15, 14],
}

const tired = (plan: FacePlan): FacePlan => ({
  ...plan,
  eyes: plan.mouth === 'smile' ? ['half', 'half'] : plan.eyes,
})

const head: ToonCharacter['head'] = (face, look) => {
  const plan = tired(FACE_PLAN[face])
  const f = faceParts(plan, look, {
    eyes: { x: 23, y: -12, r: 15 },
    mouth: { y: 48, s: 0.5 },
    skin: PAPER,
    cheeks: { x: 38, y: 17, r: 8 },
    edge: 84,
    chin: 74,
  })
  const t = f.turn
  const brows = ([-1, 1] as const)
    .map((side, i) => {
      const [a, b] = LIFT[plan.brows[i]]
      const up = plan.eyes[i] === 'wide' || plan.eyes[i] === 'mad' ? 8 : 0
      return shape(
        `M${n(t + side * 45)} ${-29 - b - up}C${n(t + side * 38)} ${-50 - b - up} ${n(t + side * 17)} ${
          -51 - a - up
        } ${n(t + side * 7)} ${-31 - a - up}C${n(t + side * 18)} ${-33 - a - up} ${n(t + side * 32)} ${
          -31 - b - up
        } ${n(t + side * 45)} ${-29 - b - up}Z`,
        PAPER,
        6
      )
    })
    .join('')
  const bags = plan.eyes[0] === 'open' || plan.eyes[0] === 'smug' || plan.eyes[0] === 'slant'
  return seat(
    () =>
      rim(HOOD) +
      shape(HOOD, INK) +
      line('M-62 54C-84 10 -78 -56 -34 -86C-4 -102 34 -96 52 -74C80 -44 82 14 62 54', PAPER, 5) +
      shape('M-50 -14C-54 34 -30 60 0 60C30 60 54 34 50 -14C46 -76 -46 -76 -50 -14Z', PAPER) +
      f.eyes +
      (bags
        ? line(
            `M${t - 33} 6C${t - 27} 12 ${t - 19} 12 ${t - 13} 7M${t + 13} 7C${t + 19} 12 ${t + 27} 12 ${t + 33} 6`,
            INK,
            4
          )
        : '') +
      // beard
      shape(
        `M-52 6C-68 60 -54 124 -24 164C-12 184 ${n(t - 4)} 204 ${n(t)} 226C12 204 20 184 32 162C58 122 68 60 52 6C44 26 30 34 ${n(
          16 + t
        )} 26C${n(6 + t)} 19 ${n(-6 + t)} 19 ${n(-16 + t)} 26C-30 34 -44 26 -52 6Z`,
        PAPER
      ) +
      line(
        'M-34 74C-32 106 -22 134 -12 158M34 74C32 104 24 132 16 156M0 88C-2 114 0 144 2 172M-50 74C-48 88 -46 98 -42 110M50 74C49 88 46 98 43 108',
        INK,
        5
      ) +
      f.cheeks +
      brows +
      f.mouth +
      // nose
      shape(
        `M${n(t - 7)} -4C${n(t - 21)} 14 ${n(t - 15)} 28 ${n(t)} 28C${n(t + 15)} 28 ${n(t + 21)} 14 ${n(t + 7)} -4`,
        PAPER,
        6
      ) +
      f.extra
  )
}

export const hermit: ToonCharacter = {
  body,
  head,
  headBox: { x: -108, y: -212, w: 216, h: 232 },
  mouth: [0, -28],
  shoulder: [92, 60],
  sleeve: PAPER,
  skin: PAPER,
  hand: 'hand',
  busy: 'right',
  aside: [{ x: 98, y: -202, w: 92, h: 126 }],
}
