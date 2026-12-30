// src/lib/social/toon/art/cards/priestess.ts
//
// II, the High Priestess: a long veil, the full moon between two horns on her head, long braids.
// She knows. She will not say it. The scroll is sealed.

import type { ToonCharacter } from '../../types'
import { FACE_PLAN, type FacePlan } from '../face'
import {
  INK,
  NIGHT,
  PAPER,
  RED,
  SAND,
  WHITE,
  both,
  chain,
  dot,
  line,
  n,
  oval,
  roundRect,
  shape,
  union,
} from '../kit'
import type { Knot } from '../kit'
import { crescent, personFace, rim, seat, seatHead, sparkle } from './shared'

const ROBE =
  'M-32 66C-66 74 -100 92 -108 142C-116 220 -120 320 -122 420L122 420C120 320 116 220 108 142C100 92 66 74 32 66Z'

/** One braid from (x, y0) down to y1, with a red bead at the end. */
function braid(x0: number, y0: number, x1: number, y1: number): string {
  const p: readonly Knot[] = [
    [x0, y0, 12],
    [(x0 + x1) / 2 + (x1 > 0 ? 7 : -7), (y0 + y1) / 2, 12],
    [x1, y1, 9],
  ]
  let marks = ''
  for (let y = y0 + 14; y < y1 - 12; y += 19) {
    const t = (y - y0) / (y1 - y0)
    const x = x0 + (x1 - x0) * t + (x1 > 0 ? 1 : -1) * 28 * t * (1 - t)
    marks += `M${n(x - 8)} ${n(y - 5)}L${n(x)} ${n(y + 5)}L${n(x + 8)} ${n(y - 5)}`
  }
  return (
    union(chain(p), INK, 5) +
    line(marks, PAPER, 4) +
    shape(
      `M${x1 - 7} ${y1 + 8}L${x1 + 7} ${y1 + 8}L${x1 + 10} ${y1 + 30}L${x1 - 10} ${y1 + 30}Z`,
      INK,
      4
    ) +
    shape(roundRect(x1 - 11, y1 - 4, 22, 13, 6), RED, 6)
  )
}

const body = (): string =>
  seat(
    () =>
      // the veil falls behind her like a tent
      shape(
        'M-40 -86C-78 -60 -84 10 -96 80C-112 170 -150 280 -172 420L172 420C150 280 112 170 96 80C84 10 78 -60 40 -86Z',
        WHITE
      ) +
      line('M-86 100C-100 200 -130 310 -146 420M86 100C100 200 130 310 146 420', INK, 5) +
      rim(ROBE, 10) +
      shape(ROBE, NIGHT) +
      sparkle(-74, 262, 13) +
      sparkle(78, 246, 11) +
      sparkle(40, 372, 12) +
      sparkle(-34, 392, 9) +
      dot(-92, 336, 4, PAPER) +
      dot(92, 318, 4, PAPER) +
      dot(64, 172, 4, PAPER) +
      dot(-58, 178, 4, PAPER) +
      crescent(0, 292, 34, 45, SAND) +
      shape('M-24 50L24 50C26 72 14 88 0 96C-14 88 -26 72 -24 50Z', PAPER, 6) +
      // collar of three rows
      shape(
        'M-32 64C-26 92 -12 104 0 104C12 104 26 92 32 64L62 78C54 128 24 150 0 150C-24 150 -54 128 -62 78Z',
        SAND
      ) +
      line('M-46 70C-38 112 -18 126 0 126C18 126 38 112 46 70', INK, 5) +
      [-40, -20, 0, 20, 40].map((x) => dot(x, 139 - (x * x) / 60, 4.5, RED)).join('')
  )

/** Half shut eyes and a closed mouth: she knows, and it amuses her. */
const knowing = (plan: FacePlan): FacePlan => ({
  ...plan,
  eyes: plan.eyes[0] === 'open' && plan.extra === 'none' ? ['smug', 'smug'] : plan.eyes,
  brows: plan.mouth === 'smile' ? ['high', 'high'] : plan.brows,
})

const head: ToonCharacter['head'] = (face, look) =>
  seatHead(
    1.15,
    () =>
      // horns and moon
      both(() => shape('M22 -92C52 -96 72 -124 66 -176C92 -140 84 -92 40 -74Z', SAND)) +
      oval(0, -140, 38, WHITE, 8) +
      dot(-12, -148, 6, SAND) +
      dot(12, -132, 8, SAND) +
      dot(8, -156, 4, SAND) +
      // hair and face
      shape('M-56 40C-70 -30 -60 -96 0 -96C60 -96 70 -30 56 40Z', INK) +
      shape('M-47 -22C-50 28 -32 62 0 68C32 62 50 28 47 -22C44 -82 -44 -82 -47 -22Z', PAPER) +
      shape(
        'M-54 6C-68 -46 -50 -92 0 -92C50 -92 68 -46 54 6C50 -20 44 -42 30 -52C20 -58 8 -62 0 -72C-8 -62 -20 -58 -30 -52C-44 -42 -50 -20 -54 6Z',
        INK
      ) +
      line(
        'M-6 -76C-20 -66 -36 -60 -46 -40M6 -76C20 -66 36 -60 46 -40M-14 -84C-32 -78 -48 -64 -55 -40M14 -84C32 -78 48 -64 55 -40',
        PAPER,
        3.5
      ) +
      personFace(knowing(FACE_PLAN[face]), look, {
        eyes: { x: 23, y: -6, r: 16 },
        mouth: { y: 42, s: 0.64 },
        lashes: true,
        nose: (t) =>
          line(
            `M${t - 9} 13C${t - 14} 20 ${t - 5} 25 ${t} 20C${t + 5} 25 ${t + 14} 20 ${t + 9} 13`,
            INK,
            5
          ),
      }) +
      // the band that holds the moon
      shape('M-52 -66C-30 -92 30 -92 52 -66L48 -54C28 -78 -28 -78 -48 -54Z', SAND, 7) +
      braid(-55, 24, -64, 158) +
      braid(-38, 60, -34, 190) +
      braid(55, 24, 64, 158) +
      braid(38, 60, 34, 190)
  )

export const priestess: ToonCharacter = {
  body,
  head,
  headBox: { x: -98, y: -296, w: 196, h: 294 },
  mouth: [0, -38],
  shoulder: [88, 64],
  sleeve: NIGHT,
  skin: PAPER,
  hand: 'hand',
}
