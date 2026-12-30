// src/lib/social/toon/art/cards/hanged.ts
//
// XII, the Hanged Man: drawn standing, always used upside down (`hangs`): the stage turns him by 180 degrees,
// the rope then leaves through the top edge. Hair and tears fall towards the floor, so here they go "up".

import type { ToonCharacter } from '../../types'
import { FACE_PLAN, type FacePlan } from '../face'
import { INK, PAPER, RED, SAND, bar, both, chain, dot, line, shape, union } from '../kit'
import { personFace, seat, seatHead } from './shared'

const tunic = (): string =>
  shape(
    'M-24 60C-30 74 -64 72 -74 96C-80 130 -70 164 -62 196L-40 186L-20 202L0 188L20 202L40 186L62 196C70 164 80 130 74 96C64 72 30 74 24 60Z',
    SAND
  ) +
  shape('M-67 148L67 148L65 170L-65 170Z', INK) +
  dot(0, 98, 5) +
  dot(0, 122, 5) +
  shape('M-24 52L24 52L18 78L-18 78Z', PAPER, 6)

const body = (): string =>
  seat(
    () =>
      // rope
      bar('M10 322L10 720', INK, 20) +
      bar('M10 326L10 720', SAND, 9) +
      line(
        Array.from({ length: 18 }, (_, i) => `M4 ${352 + i * 20}L16 ${344 + i * 20}`).join(''),
        INK,
        4
      ) +
      // the bent leg behind the straight one: the famous figure four
      shape('M28 252C48 240 82 252 80 276C78 296 44 296 26 286Z', INK) +
      union(
        chain([
          [-96, 238, 19],
          [16, 266, 15],
        ]),
        RED
      ) +
      union(
        chain([
          [-26, 176, 24],
          [-96, 238, 19],
        ]),
        RED
      ) +
      union(
        chain([
          [18, 180, 25],
          [14, 240, 20],
          [10, 304, 17],
        ]),
        RED
      ) +
      shape('M-12 296L32 296C36 320 32 344 10 344C-12 344 -16 320 -12 296Z', INK) +
      line('M-10 316L30 316M-7 328L27 328', SAND, 5) +
      tunic()
  )

/** Hands behind his back, only when the stage draws no arms. */
const restArms = (): string =>
  seat(
    () =>
      both(() =>
        union(
          chain([
            [58, 92, 20],
            [98, 128, 21],
            [60, 166, 18],
          ]),
          SAND
        )
      ) + tunic()
  )

/**
 * Three years of waiting: when he is calm, his eyes stay half open. When he laughs they are wide open, because a
 * closed laughing eye that is upside down looks like a sad one.
 */
const patient = (plan: FacePlan): FacePlan => {
  if (plan.mouth === 'smile') return { ...plan, eyes: ['half', 'half'], brows: ['high', 'high'] }
  return plan.eyes[0] === 'arc' || plan.eyes[0] === 'beam'
    ? { ...plan, eyes: ['open', 'open'] }
    : plan
}

const HAIR =
  'M-50 -2C-66 -38 -62 -66 -66 -100C-54 -94 -46 -86 -40 -78C-38 -100 -30 -116 -14 -126C-9 -110 -3 -100 5 -92C11 -110 22 -120 38 -122C37 -104 39 -92 44 -82C52 -92 58 -98 69 -100C64 -70 66 -38 50 -2C48 -24 46 -44 38 -55C20 -49 -20 -49 -38 -55C-46 -44 -48 -24 -50 -2Z'

const head: ToonCharacter['head'] = (face, look) =>
  seatHead(
    1.14,
    () =>
      both(() => shape('M46 -10C64 -18 66 20 46 20Z', PAPER, 7)) +
      shape('M-48 -22C-54 34 -30 64 0 66C30 64 54 34 48 -22C42 -82 -42 -82 -48 -22Z', PAPER) +
      shape(HAIR, PAPER) +
      line(
        'M-46 -56C-49 -68 -49 -76 -47 -86M-16 -58C-19 -76 -17 -90 -13 -104M16 -58C16 -74 20 -90 27 -104M48 -56C51 -66 51 -74 52 -84',
        INK,
        5
      ) +
      personFace(patient(FACE_PLAN[face]), look, {
        nose: (t) => line(`M${t + 1} 2C${t + 9} 11 ${t + 9} 18 ${t - 3} 18`, INK, 5),
        water: 'up',
        // a small patient beard
        under: (t) =>
          line(`M${t - 9} 57L${t - 7} 64M${t} 58L${t} 66M${t + 9} 57L${t + 7} 64`, INK, 4),
      })
  )

export const hanged: ToonCharacter = {
  body,
  restArms,
  head,
  headBox: { x: -82, y: -236, w: 166, h: 230 },
  mouth: [0, -42],
  shoulder: [58, 20],
  sleeve: SAND,
  skin: PAPER,
  hand: 'hand',
  hangs: true,
}
