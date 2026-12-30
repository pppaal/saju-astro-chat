// src/lib/social/toon/art/cards/queen.ts
//
// The Queen of Swords: silver hair pulled back hard, a crown like a fence, a collar like a wall.
// The sword stands straight up in her fist and never moves. One sentence, no warm-up.

import type { ToonCharacter } from '../../types'
import { FACE_PLAN, type FacePlan } from '../face'
import { INK, PAPER, RED, SAND, WHITE, dot, fill, line, n, oval, roundRect, shape } from '../kit'
import { personFace, rim, seat, seatHead } from './shared'

const SWORD_X = -146

/** Blade up, held still. */
const sword = (): string =>
  shape(
    `M${SWORD_X - 13} 96L${SWORD_X - 13} -150L${SWORD_X} -182L${SWORD_X + 13} -150L${SWORD_X + 13} 96Z`,
    WHITE
  ) +
  line(`M${SWORD_X} -146L${SWORD_X} 84`, INK, 4) +
  shape(roundRect(SWORD_X - 46, 90, 92, 20, 9), SAND) +
  shape(roundRect(SWORD_X - 9, 108, 18, 84, 6), INK, 6) +
  oval(SWORD_X, 200, 14, RED, 7)

const ARM = 'M-60 236C-96 200 -118 182 -136 178L-134 122C-120 124 -84 140 -60 176Z'
const FIST =
  'M-170 128C-176 118 -168 110 -158 112L-128 114C-116 116 -112 126 -116 136C-110 146 -112 156 -118 160C-114 172 -122 182 -134 182L-156 180C-170 178 -174 168 -168 160C-176 152 -176 140 -168 136Z'

/** Her glove around the grip, the arm comes out of the cloak. */
const fist = (): string =>
  rim(ARM + FIST, 10) +
  shape(ARM, INK) +
  shape(FIST, INK) +
  line('M-164 134L-142 136M-164 154L-142 156', PAPER, 4)

const cloud = (x: number, y: number, s: number): string =>
  line(
    `M${n(x - 26 * s)} ${n(y)}C${n(x - 40 * s)} ${n(y - 2 * s)} ${n(x - 36 * s)} ${n(y - 22 * s)} ${n(
      x - 20 * s
    )} ${n(y - 18 * s)}C${n(x - 14 * s)} ${n(y - 34 * s)} ${n(x + 10 * s)} ${n(y - 32 * s)} ${n(
      x + 12 * s
    )} ${n(y - 16 * s)}C${n(x + 32 * s)} ${n(y - 20 * s)} ${n(x + 34 * s)} ${n(y)} ${n(x + 20 * s)} ${n(y)}Z`,
    INK,
    5
  )

const body = (): string =>
  seat(
    () =>
      sword() +
      fist() +
      // cloak
      shape(
        'M-46 70C-88 80 -112 104 -118 150C-124 220 -128 300 -130 420L130 420C128 300 124 220 118 150C112 104 88 80 46 70Z',
        SAND
      ) +
      cloud(-84, 246, 0.72) +
      cloud(84, 206, 0.78) +
      cloud(-88, 346, 0.8) +
      cloud(88, 306, 0.78) +
      // dress in the opening of the cloak
      shape('M-34 84C-46 180 -50 300 -50 420L50 420C50 300 46 180 34 84Z', INK) +
      line('M0 120L0 420', PAPER, 4) +
      [150, 204, 258, 312].map((y) => dot(0, y, 6, PAPER)).join('') +
      shape('M-22 46L22 46C24 70 14 88 0 96C-14 88 -24 70 -22 46Z', PAPER, 6) +
      // clasp
      shape('M-42 92C-24 112 24 112 42 92L48 110C26 132 -26 132 -48 110Z', RED, 7) +
      oval(0, 116, 13, SAND, 6)
  )

/** She has no soft brows and no smile: a straight face is her friendly face. */
const strict = (plan: FacePlan): FacePlan =>
  plan.mouth === 'smile' ? { ...plan, brows: ['flat', 'flat'], mouth: 'none' } : plan

const head: ToonCharacter['head'] = (face, look) =>
  seatHead(
    1.15,
    () =>
      // the collar stands behind the head
      shape(
        'M-38 92C-78 78 -104 30 -118 -46C-84 -38 -62 -22 -48 4L48 4C62 -22 84 -38 118 -46C104 30 78 78 38 92Z',
        RED
      ) +
      line('M-98 -22C-88 24 -70 58 -46 76M98 -22C88 24 70 58 46 76', INK, 5) +
      // short silver hair, one hard wave to the side
      shape(
        'M-46 -30C-70 -10 -74 22 -60 48C-46 42 -40 24 -40 0ZM46 -30C70 -10 74 22 60 48C46 42 40 24 40 0Z',
        WHITE
      ) +
      shape(
        'M-46 -26C-48 22 -34 52 -14 68C-6 74 6 74 14 68C34 52 48 22 46 -26C42 -80 -42 -80 -46 -26Z',
        PAPER
      ) +
      shape(
        'M22 -84C52 -84 72 -46 58 6C50 -4 46 -20 44 -44C24 -44 -12 -44 -33 -60C-42 -40 -46 -14 -58 6C-76 -44 -52 -94 -4 -94C6 -94 16 -90 22 -84Z',
        WHITE
      ) +
      line(
        'M22 -82C6 -85 -14 -80 -32 -64M-50 -20C-54 -40 -44 -62 -28 -76M50 -14C54 -32 50 -50 40 -62M-6 -54C8 -55 20 -62 25 -74M-63 22C-60 30 -58 36 -57 42M63 22C60 30 58 36 57 42',
        INK,
        4
      ) +
      oval(-52, 38, 7.5, RED, 5) +
      oval(52, 38, 7.5, RED, 5) +
      personFace(strict(FACE_PLAN[face]), look, {
        eyes: { x: 22, y: -8, r: 15 },
        mouth: { y: 43, s: 0.6 },
        cheeks: { x: 33, y: 18, r: 7 },
        brow: { k: 1.1 },
        lashes: true,
        chin: 60,
        nose: (t) => line(`M${t - 3} -8L${t + 9} 20L${t - 4} 22`, INK, 5),
        under: (t, plan) =>
          line(`M${t - 36} 30L${t - 29} 40M${t + 36} 30L${t + 29} 40`, INK, 4) +
          (plan.mouth === 'none'
            ? line(`M${t - 13} 45C${t - 6} 39 ${t + 6} 39 ${t + 13} 45`, INK, 7)
            : ''),
      }) +
      // crown
      shape(
        'M-50 -78L-62 -140L-36 -112L-26 -164L-8 -118L0 -178L8 -118L26 -164L36 -112L62 -140L50 -78C20 -92 -20 -92 -50 -78Z',
        SAND
      ) +
      line('M-50 -92C-20 -106 20 -106 50 -92', INK, 5) +
      [
        [-62, -143],
        [-26, -168],
        [0, -182],
        [26, -168],
        [62, -143],
      ]
        .map(([x, y]) => oval(x, y, 7.5, RED, 5))
        .join('') +
      fill('M0 -112L9 -100L0 -88L-9 -100Z', RED)
  )

export const queen: ToonCharacter = {
  body,
  head,
  headBox: { x: -142, y: -308, w: 284, h: 306 },
  mouth: [0, -37],
  shoulder: [98, 60],
  sleeve: SAND,
  skin: INK,
  hand: 'glove',
  busy: 'left',
  aside: [{ x: SWORD_X - 46, y: -258, w: 92, h: 300 }],
}
