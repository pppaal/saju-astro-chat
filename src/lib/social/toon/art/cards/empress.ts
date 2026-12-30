// src/lib/social/toon/art/cards/empress.ts
//
// III, the Empress: everybody's mother. Round hair with a garden in it, a crown of stars, an apron
// and a wooden spoon where other people wear a hairpin. Have you eaten?

import type { ToonCharacter } from '../../types'
import { FACE_PLAN, type FacePlan } from '../face'
import {
  GREEN,
  INK,
  PAPER,
  RED,
  SAND,
  WHITE,
  at,
  bar,
  both,
  dot,
  fill,
  line,
  n,
  oval,
  shape,
  union,
} from '../kit'
import { personFace, rim, seat, seatHead, starPath } from './shared'

const ball = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`

const HAIR = [
  ball(-72, 8, 34),
  ball(-88, -38, 34),
  ball(-70, -84, 34),
  ball(-28, -106, 34),
  ball(28, -106, 34),
  ball(70, -84, 34),
  ball(88, -38, 34),
  ball(72, 8, 34),
  ball(0, -44, 74),
]

/** One pomegranate, the pattern of her dress. */
const fruit = (x: number, y: number, s: number, r = 0): string =>
  at(
    x,
    y,
    s,
    () =>
      shape(
        'M-7 -20L-10 -34L-2 -28L3 -36L6 -27L13 -32L8 -19C26 -14 26 20 0 22C-26 20 -26 -14 -7 -20Z',
        RED,
        6
      ) + line('M-8 -2C-6 8 2 12 10 8', INK, 4),
    r
  )

const leaf = (x: number, y: number, s: number, r: number): string =>
  at(
    x,
    y,
    s,
    () =>
      shape('M0 0C-20 -14 -20 -44 0 -62C20 -44 20 -14 0 0Z', GREEN, 6) +
      line('M0 -4L0 -44', INK, 4),
    r
  )

const blossom = (x: number, y: number, s: number): string =>
  at(x, y, s, () => {
    let petals = ''
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2
      petals += ball(n(14 * Math.cos(a)), n(14 * Math.sin(a)), 11)
    }
    return union(petals, RED, 5) + dot(0, 0, 7, WHITE)
  })

const body = (): string =>
  seat(
    () =>
      shape(
        'M-36 66C-92 74 -134 92 -142 150C-150 220 -148 320 -150 420L150 420C148 320 150 220 142 150C134 92 92 74 36 66Z',
        GREEN
      ) +
      fruit(-112, 170, 0.8, -12) +
      fruit(112, 170, 0.8, 12) +
      fruit(-120, 262, 0.8, 8) +
      fruit(120, 262, 0.8, -8) +
      fruit(-118, 356, 0.8, -10) +
      fruit(118, 356, 0.8, 10) +
      shape('M-28 48L28 48C30 76 18 92 0 98C-18 92 -30 76 -28 48Z', PAPER, 6) +
      line('M-12 70C-4 74 6 74 14 70', INK, 4) +
      // apron: two frilled straps, a bib, a pocket
      shape('M-60 72C-70 90 -74 120 -72 152L-46 158C-48 124 -46 96 -40 70Z', WHITE) +
      shape('M60 72C70 90 74 120 72 152L46 158C48 124 46 96 40 70Z', WHITE) +
      shape(
        'M-74 150C-40 138 40 138 74 150C76 190 80 214 96 236C88 300 88 360 90 420L-90 420C-88 360 -88 300 -96 236C-80 214 -76 190 -74 150Z',
        WHITE
      ) +
      line('M-92 240C-40 256 40 256 92 240', INK, 6) +
      shape('M-46 286L46 286L42 350C20 362 -20 362 -42 350Z', WHITE, 6) +
      line('M-46 300L46 300', RED, 6) +
      // a heart instead of a label
      fill(
        'M0 214C-30 192 -22 172 -10 174C-4 175 -1 179 0 183C1 179 4 175 10 174C22 172 30 192 0 214Z',
        RED
      ) +
      leaf(20, 290, 0.62, 14) +
      leaf(2, 290, 0.7, -10) +
      line('M-46 300L46 300', RED, 6)
  )

const spoon = (): string =>
  at(
    70,
    -96,
    1,
    () =>
      bar('M-50 60L38 -46', INK, 19) +
      bar('M-50 60L38 -46', SAND, 6) +
      shape('M30 -34C22 -56 34 -86 58 -92C80 -92 84 -66 72 -48C62 -34 44 -24 30 -34Z', SAND) +
      line('M46 -46C44 -58 50 -70 60 -76', INK, 4)
  )

/** Motherly: her quiet face already smiles. */
const warm = (plan: FacePlan): FacePlan => ({
  ...plan,
  brows: plan.brows[0] === 'soft' ? ['high', 'high'] : plan.brows,
})

const STARS = [-58, -30, 0, 30, 58] as const
const starY = (x: number): number => -154 + (x * x) / 56

const head: ToonCharacter['head'] = (face, look) =>
  seatHead(
    1.08,
    () =>
      spoon() +
      STARS.map((x) => rim(starPath(n(x * 1.24), n(starY(x)), 22), 13)).join('') +
      rim(HAIR.join(''), 13) +
      union(HAIR, INK, 6) +
      line(
        'M-96 -52C-92 -66 -84 -72 -74 -74M-82 -2C-90 -8 -92 -16 -92 -24M96 -52C92 -66 84 -72 74 -74M82 -2C90 -8 92 -16 92 -24M-46 -102C-38 -112 -28 -116 -18 -116M46 -102C38 -112 28 -116 18 -116',
        PAPER,
        5
      ) +
      // ears with large rings
      both(
        () =>
          shape('M46 -10C64 -18 66 22 46 20Z', PAPER, 7) +
          oval(60, 38, 14, SAND, 7) +
          dot(60, 38, 6, INK)
      ) +
      shape('M-52 -22C-58 30 -40 64 0 68C40 64 58 30 52 -22C46 -80 -46 -80 -52 -22Z', PAPER) +
      personFace(warm(FACE_PLAN[face]), look, {
        eyes: { x: 24, y: -8, r: 16.5 },
        mouth: { y: 41, s: 0.76 },
        cheeks: { x: 39, y: 20, r: 11 },
        lashes: true,
        nose: (t) =>
          line(
            `M${t - 9} 13C${t - 14} 20 ${t - 5} 25 ${t} 20C${t + 5} 25 ${t + 14} 20 ${t + 9} 13`,
            INK,
            5
          ),
        // laugh lines
        under: (t) =>
          line(
            `M${t - 29} 26C${t - 32} 33 ${t - 32} 40 ${t - 28} 46M${t + 29} 26C${t + 32} 33 ${t + 32} 40 ${t + 28} 46`,
            INK,
            4
          ),
      }) +
      // crown of stars on a band
      shape('M-54 -48C-36 -76 36 -76 54 -48L56 -66C36 -94 -36 -94 -56 -66Z', SAND, 7) +
      STARS.map(
        (x) =>
          line(
            `M${n(x * 0.86)} ${n(-80 + (x * x) / 160)}L${n(x * 1.18)} ${n(starY(x) + 8)}`,
            PAPER,
            7
          ) + shape(starPath(n(x * 1.24), n(starY(x)), 22), SAND, 7)
      ).join('') +
      // the garden
      leaf(-66, -42, 0.62, -74) +
      leaf(-66, -42, 0.62, -24) +
      blossom(-68, -44, 0.95) +
      leaf(74, -38, 0.6, 60) +
      blossom(72, -36, 0.75)
  )

export const empress: ToonCharacter = {
  body,
  head,
  headBox: { x: -146, y: -290, w: 312, h: 286 },
  mouth: [0, -37],
  shoulder: [114, 66],
  sleeve: GREEN,
  skin: PAPER,
  hand: 'hand',
}
