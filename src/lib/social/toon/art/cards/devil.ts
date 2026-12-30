// src/lib/social/toon/art/cards/devil.ts
//
// XV, the Devil: the best dressed man in the room. Small horns, big smile, he has an offer for you.

import type { ToonCharacter } from '../../types'
import { FACE_PLAN, type FacePlan } from '../face'
import { INK, PAPER, RED, SAND, WHITE, chain, dot, fill, line, ridges, shape, union } from '../kit'
import type { Knot } from '../kit'
import { personFace, rim, seat, seatHead } from './shared'

const TAIL: readonly Knot[] = [
  [96, 330, 13],
  [158, 262, 12],
  [128, 184, 11],
  [166, 112, 10],
  [150, 52, 9],
]

const SUIT =
  'M-34 66C-84 76 -118 92 -126 146C-132 220 -134 320 -134 420L134 420C134 320 132 220 126 146C118 92 84 76 34 66Z'

const body = (): string =>
  seat(
    () =>
      // the tail looks over his shoulder
      union(chain(TAIL, true, 14), RED, 8, 5) +
      shape(
        'M150 56C132 44 124 24 130 8C142 14 146 6 148 -14C160 2 168 8 178 4C182 22 174 44 150 56Z',
        RED
      ) +
      rim(SUIT) +
      shape(SUIT, INK) +
      // shirt, tie, lapels
      shape('M-34 70L0 214L34 70Z', WHITE, 6) +
      shape('M-24 50L24 50C26 72 14 90 0 96C-14 90 -26 72 -24 50Z', RED, 6) +
      shape('M-14 98L14 98L10 118L-10 118Z', SAND, 6) +
      shape('M-10 118L10 118L19 176L0 204L-19 176Z', SAND, 6) +
      line('M-13 146L6 126M-17 172L13 142M-6 192L17 168', INK, 5) +
      shape('M-28 62C-38 70 -44 80 -44 92L-14 116L0 98C-14 90 -24 78 -28 62Z', WHITE, 6) +
      shape('M28 62C38 70 44 80 44 92L14 116L0 98C14 90 24 78 28 62Z', WHITE, 6) +
      line(
        'M-46 82L-74 128L-50 136L-64 152L-4 224M46 82L74 128L50 136L64 152L4 224M0 226L0 420',
        PAPER,
        5
      ) +
      dot(16, 258, 6, PAPER) +
      dot(16, 312, 6, PAPER) +
      line('M-108 176C-112 240 -114 310 -114 420M108 176C112 240 114 310 114 420', PAPER, 4) +
      // pocket square and a badge that says nothing good
      shape('M62 192L70 168L82 182L94 164L100 190Z', RED, 5) +
      line('M58 192L104 190', PAPER, 5)
  )

const HAIR =
  'M-52 -4C-66 -40 -64 -84 -28 -100C-4 -110 34 -108 50 -86C66 -66 62 -34 52 -4C51 -26 49 -46 42 -62C28 -64 12 -58 0 -42C-12 -58 -28 -64 -42 -62C-49 -46 -51 -26 -52 -4Z'

const HORN: readonly Knot[] = [
  [30, -78, 14],
  [46, -108, 11],
  [50, -124, 7],
  [44, -138, 2.5],
]
const mirror = (p: readonly Knot[]): Knot[] => p.map(([x, y, r]) => [-x, y, r])

/** He sells even when he smiles quietly: one brow is always up. */
const charming = (plan: FacePlan): FacePlan => ({
  ...plan,
  eyes: plan.eyes[0] === 'open' && plan.extra === 'none' ? ['beam', 'beam'] : plan.eyes,
  brows: plan.brows[0] === 'soft' ? ['low', 'cocked'] : plan.brows,
  mouth: plan.mouth === 'smile' ? 'smirk' : plan.mouth,
})

const head: ToonCharacter['head'] = (face, look) =>
  seatHead(
    1.14,
    () =>
      union(chain(HORN), PAPER, 7) +
      union(chain(mirror(HORN)), PAPER, 7) +
      ridges(HORN, 4, INK, 4, 3) +
      ridges(mirror(HORN), 4, INK, 4, 3) +
      // pointed ears
      shape('M-46 -20C-62 -36 -78 -40 -86 -38C-82 -14 -68 14 -46 16Z', RED, 7) +
      shape('M46 -20C62 -36 78 -40 86 -38C82 -14 68 14 46 16Z', RED, 7) +
      line('M-72 -24C-66 -12 -60 -4 -52 0M72 -24C66 -12 60 -4 52 0', INK, 4) +
      shape(
        'M-48 -24C-52 28 -36 56 -14 70C-6 76 6 76 14 70C36 56 52 28 48 -24C44 -86 -44 -86 -48 -24Z',
        RED
      ) +
      shape(HAIR, INK) +
      line(
        'M-32 -92C-40 -86 -46 -78 -50 -66M-10 -98C-18 -90 -21 -80 -21 -70M10 -98C18 -90 21 -80 21 -70M34 -92C42 -86 48 -78 52 -66',
        PAPER,
        4
      ) +
      personFace(charming(FACE_PLAN[face]), look, {
        skin: RED,
        eyes: { x: 23, y: -5, r: 16 },
        mouth: { y: 38, s: 0.7 },
        cheeks: undefined,
        brow: { k: 1.3 },
        nose: (t) => line(`M${t + 1} 4C${t + 11} 13 ${t + 10} 20 ${t - 3} 19`, INK, 5),
        // moustache like two commas, a small beard
        under: (t) =>
          fill(
            `M${t} 62C${t - 9} 60 ${t - 14} 56 ${t - 15} 52C${t - 6} 56 ${t + 6} 56 ${t + 15} 52C${t + 14} 60 ${t + 8} 76 ${t} 84C${t - 8} 76 ${t - 14} 68 ${t - 15} 52Z`
          ),
      })
  )

export const devil: ToonCharacter = {
  body,
  head,
  headBox: { x: -104, y: -255, w: 208, h: 254 },
  mouth: [0, -42],
  shoulder: [102, 66],
  sleeve: INK,
  skin: RED,
  hand: 'hand',
}
