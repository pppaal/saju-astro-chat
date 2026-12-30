// src/lib/social/toon/art/jess.ts
//
// Jess, 29: a messy knot with a red tie, loose strands, red pajamas with moons. She asks the cards one more
// time at 2 AM. The worse the news, the more hair stands up.

import type { ToonCharacter, ToonFace } from '../types'
import { INK, PAPER, RED, WHITE, dot, line, shape } from './kit'
import { crescent, personFace, rim, seat, seatHead, wisp } from './cards/shared'

const MESSY: readonly ToonFace[] = ['panic', 'shock', 'cry', 'angry', 'dead_inside', 'sleepy']

const KNOT =
  'M-30 -96C-52 -104 -48 -136 -26 -136C-20 -154 12 -156 22 -140C44 -142 52 -112 32 -98C16 -86 -14 -86 -30 -96Z'
const HAIR =
  'M-54 2C-72 -62 -44 -92 0 -92C44 -92 72 -62 54 2C50 -16 50 -40 42 -58C32 -55 18 -61 8 -74C4 -65 -4 -59 -13 -59C-11 -63 -11 -68 -12 -73C-22 -61 -34 -55 -42 -55C-49 -36 -49 -14 -54 2Z'

const knot = (messy: boolean): string =>
  wisp(18, -138, 32, -158, 52, -154) +
  wisp(-32, -122, -52, -132, -62, -116) +
  (messy ? wisp(-8, -144, -14, -166, 2, -178) + wisp(36, -112, 58, -118, 68, -102) : '') +
  shape(KNOT, INK) +
  line('M-24 -112C-22 -124 -10 -130 0 -126M10 -132C20 -132 28 -124 28 -114', PAPER, 5) +
  shape('M-24 -98C-10 -104 12 -104 26 -98L24 -84C10 -88 -10 -88 -22 -84Z', RED, 6)

const head: ToonCharacter['head'] = (face, look) => {
  const messy = MESSY.includes(face)
  return seatHead(
    1.12,
    () =>
      rim(KNOT + HAIR, 11) +
      knot(messy) +
      shape('M-46 -18C-66 -28 -68 16 -46 16Z', PAPER, 7) +
      shape('M46 -18C66 -28 68 16 46 16Z', PAPER, 7) +
      shape('M-50 -26C-54 34 -30 66 0 68C30 66 54 34 50 -26C46 -98 -46 -98 -50 -26Z', PAPER) +
      shape(HAIR, INK) +
      line('M-46 -56C-40 -70 -26 -80 -12 -82M18 -82C32 -80 42 -72 47 -62', PAPER, 5) +
      wisp(-54, -14, -68, 12, -60, 42, 10) +
      wisp(54, -14, 69, 10, 64, 40, 10) +
      (messy ? wisp(-57, -48, -76, -56, -86, -40) + wisp(57, -52, 76, -62, 88, -46) : '') +
      personFace(face, look, {
        eyes: { x: 23, y: -8, r: 15.5 },
        mouth: { y: 38, s: 0.64 },
        lashes: true,
        nose: (t) => {
          const f = t < 0 ? -1 : 1
          return line(`M${t + f} 4C${t + f * 9} 12 ${t + f * 9} 19 ${t - f * 3} 19`, INK, 5)
        },
      })
  )
}

const MOONS: ReadonlyArray<readonly [number, number, number]> = [
  [-74, 142, 10],
  [-44, 198, 60],
  [-88, 252, -20],
  [62, 152, 40],
  [88, 214, -10],
  [48, 262, 20],
  [-52, 316, 30],
  [92, 322, 50],
  [-94, 366, -10],
  [44, 372, 0],
]

const body = (): string =>
  seat(
    () =>
      shape(
        'M-28 58C-34 80 -96 78 -112 130C-118 160 -122 200 -124 420L124 420C122 200 118 160 112 130C96 78 34 80 28 58Z',
        RED
      ) +
      shape('M-24 56L24 56C24 74 14 88 0 96C-14 88 -24 74 -24 56Z', PAPER, 6) +
      shape('M-30 58C-40 66 -46 76 -46 88L-10 116L0 94C-14 86 -26 74 -30 58Z', WHITE, 6) +
      shape('M30 58C40 66 46 76 46 88L10 116L0 94C14 86 26 74 30 58Z', WHITE, 6) +
      MOONS.map(([x, y, r]) => crescent(x, y, 11, r)).join('') +
      line('M0 100L0 420', INK, 6) +
      [146, 206, 266, 326].map((y) => dot(12, y, 5.5, WHITE)).join('')
  )

export const JESS: ToonCharacter = {
  body,
  head,
  headBox: { x: -98, y: -284, w: 196, h: 280 },
  mouth: [0, -42],
  shoulder: [92, 58],
  sleeve: RED,
  skin: PAPER,
  hand: 'hand',
}
