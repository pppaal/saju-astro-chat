// src/lib/social/toon/art/cards/tower.ts
//
// XVI, the Tower: it falls over, and it is so sorry. The upper half has slipped again,
// the crown has left the building, bricks everywhere.

import type { ToonCharacter } from '../../types'
import { FACE_PLAN, faceParts } from '../face'
import { INK, PAPER, RED, SAND, WHITE, at, dot, fill, line, roundRect, shape } from '../kit'
import { rim, seat } from './shared'

/** Two courses of bricks here and there, so that the wall stays quiet. */
const bricks = (places: ReadonlyArray<readonly [number, number]>): string =>
  line(
    places
      .map(
        ([x, y]) => `M${x} ${y}h44M${x + 24} ${y}v17M${x - 12} ${y + 17}h40M${x + 2} ${y + 17}v15`
      )
      .join(''),
    INK,
    4
  )

/** One brick in the air. */
const brick = (x: number, y: number, r: number, s = 1): string =>
  at(
    x,
    y,
    s,
    () => shape(roundRect(-22, -13, 44, 26, 4), RED, 7) + line('M-12 -4L6 -4', PAPER, 4),
    r
  )

const body = (): string =>
  seat(
    () =>
      brick(-160, 218, 28) +
      brick(166, 150, -24, 0.9) +
      line(
        'M-170 176C-172 184 -172 190 -170 196M-150 172C-150 180 -150 184 -149 190M158 108C158 116 159 120 160 126M178 106C179 114 178 120 178 126',
        INK,
        6
      ) +
      // the lower half, broken off along a ragged edge
      shape(
        'M-108 104L-84 84L-62 104L-34 78L-8 100L18 80L44 102L70 82L108 100L118 240L132 420L-132 420L-118 240Z',
        SAND
      ) +
      bricks([
        [-84, 140],
        [34, 168],
        [-92, 268],
        [58, 268],
        [-98, 352],
        [58, 346],
      ]) +
      // a plaster on the oldest crack
      line('M96 136L72 168L88 192L66 226', INK, 6) +
      at(
        -52,
        214,
        1,
        () =>
          shape(roundRect(-36, -13, 72, 26, 12), WHITE, 6) +
          line('M-12 -12L-12 12M12 -12L12 12', INK, 4) +
          dot(-4, -3, 2) +
          dot(4, 4, 2),
        -24
      ) +
      // small red door, a bit open
      shape('M-30 420L-30 348C-30 312 30 312 30 348L30 420Z', RED) +
      dot(18, 372, 5, PAPER)
  )

const CROWN = 'M-44 22L-54 -24L-26 -4L0 -36L26 -4L54 -24L44 22C16 30 -16 30 -44 22Z'

const head: ToonCharacter['head'] = (face, look) => {
  const f = faceParts(FACE_PLAN[face], look, {
    eyes: { x: 38, y: -3, r: 22 },
    mouth: { y: 47, s: 0.88 },
    skin: SAND,
    lid: PAPER,
    cheeks: { x: 68, y: 30, r: 11 },
    edge: 108,
    chin: 74,
    turn: 8,
    brow: { k: 1.15 },
  })
  return seat(() =>
    at(
      0,
      70,
      1,
      () =>
        at(0, -70, 1, () => {
          return (
            // flames behind the battlements
            shape(
              'M-66 -104C-78 -132 -62 -146 -58 -168C-40 -152 -36 -136 -38 -124C-30 -130 -26 -138 -26 -146C-10 -128 -10 -112 -16 -96Z',
              RED
            ) +
            fill('M-54 -106C-58 -122 -50 -130 -48 -138C-38 -126 -36 -116 -40 -104Z', SAND) +
            // the crown has left
            at(
              62,
              -172,
              1,
              () =>
                rim(CROWN, 11) +
                shape(CROWN, RED) +
                line('M-42 8C-16 16 16 16 42 8', PAPER, 5) +
                dot(-54, -28, 7) +
                dot(0, -41, 7) +
                dot(54, -28, 7),
              22
            ) +
            line('M22 -140C24 -134 26 -130 30 -126M48 -132C48 -128 48 -124 50 -120', INK, 6) +
            // walls
            shape('M-94 -88L-94 62L-70 80L-44 62L-18 84L8 64L36 84L62 64L94 78L94 -88Z', SAND) +
            // battlements
            shape(
              'M-112 -124L-74 -124L-74 -106L-38 -106L-38 -124L0 -124L0 -106L38 -106L38 -124L74 -124L74 -106L112 -124L112 -74L94 -62L-94 -62L-112 -74Z',
              SAND
            ) +
            line('M-94 -62L94 -62', INK, 6) +
            line(
              'M-92 52h20M-80 52v14M92 48h-22M78 48v16M-92 -28h14M-82 -28v18M92 -38h-13M83 -38v16',
              INK,
              4
            ) +
            // a crack from the top
            line('M8 -106L18 -92L4 -80L12 -64', INK, 6) +
            f.cheeks +
            f.eyes +
            f.brows +
            f.mouth +
            f.extra
          )
        }),
      -5
    )
  )
}

export const tower: ToonCharacter = {
  body,
  head,
  headBox: { x: -136, y: -304, w: 250, h: 312 },
  mouth: [0, -31],
  shoulder: [98, 66],
  sleeve: SAND,
  skin: WHITE,
  hand: 'glove',
}
