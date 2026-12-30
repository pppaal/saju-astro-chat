// src/lib/social/toon/art/cards/fool.ts
//
// 0, the Fool: a cap with a bell and a very long feather, a bundle on a stick, full confidence.
// The small dog behind his shoulder is the only one who has seen the edge.

import type { ToonCharacter } from '../../types'
import { INK, PAPER, RED, SAND, WHITE, at, bar, dot, line, oval, shape, union } from '../kit'
import { personFace, rim, seat, seatHead } from './shared'

/** Bundle on a stick, behind his shoulder. */
const bundle = (): string =>
  bar('M36 250L150 -62', INK, 20) +
  bar('M36 250L150 -62', SAND, 7) +
  shape(
    'M146 -52C118 -46 100 -20 104 12C108 44 138 58 168 52C200 46 214 18 206 -12C200 -36 176 -52 152 -52Z',
    RED
  ) +
  [
    [128, 2],
    [152, -22],
    [180, -8],
    [152, 28],
    [184, 26],
  ]
    .map(([x, y]) => dot(x, y, 7, PAPER))
    .join('') +
  shape('M148 -50C130 -76 108 -78 104 -64C106 -50 126 -44 148 -46Z', RED, 7) +
  shape('M150 -50C160 -80 184 -88 192 -74C194 -58 174 -46 152 -46Z', RED, 7)

/** The dog looks over his shoulder and is worried, always. */
const dog = (): string =>
  at(-116, 30, 1, () => {
    const skull =
      'M-44 6C-46 -30 -26 -48 2 -48C30 -48 46 -28 44 6C44 34 26 50 0 50C-26 50 -44 34 -44 6Z'
    const ear = 'M-30 -40C-52 -54 -70 -40 -68 -10C-66 6 -52 8 -44 -6C-40 -18 -36 -28 -30 -40Z'
    return (
      rim(ear, 9) +
      shape('M-38 30C-50 66 -34 100 6 128L70 128L40 30Z', WHITE) +
      shape(skull, WHITE) +
      shape(ear, INK, 6) +
      shape('M32 -40C52 -54 66 -36 62 -8C58 4 50 4 44 -8C42 -20 38 -30 32 -40Z', WHITE, 7) +
      oval(-16, -10, 11, WHITE, 5, 13) +
      oval(17, -10, 11, WHITE, 5, 13) +
      dot(-13, -5, 4.8) +
      dot(20, -5, 4.8) +
      line('M-33 -22C-27 -31 -19 -36 -11 -39M34 -22C28 -31 20 -36 12 -39', INK, 6) +
      dot(0, 10, 9.5, INK, 7) +
      line('M0 16L0 22M-14 33C-8 23 8 23 14 33', INK, 5)
    )
  })
/** His paws, on the shoulder. */
const paws = (): string =>
  [-100, -72]
    .map(
      (x, i) =>
        shape(
          `M${x - 13} ${92 - i * 8}C${x - 16} ${76 - i * 8} ${x + 12} ${72 - i * 8} ${x + 13} ${88 - i * 8}C${x + 14} ${106 - i * 8} ${x - 10} ${110 - i * 8} ${x - 13} ${92 - i * 8}Z`,
          WHITE,
          7
        ) +
        line(
          `M${x - 3} ${98 - i * 8}L${x - 4} ${91 - i * 8}M${x + 5} ${97 - i * 8}L${x + 4} ${90 - i * 8}`,
          INK,
          4
        )
    )
    .join('')

const body = (): string =>
  seat(
    () =>
      bundle() +
      dog() +
      // tunic with suns and a zigzag collar
      shape(
        'M-30 58C-40 82 -92 82 -110 132C-118 164 -122 230 -124 420L124 420C122 230 118 164 110 132C92 82 40 82 30 58Z',
        PAPER
      ) +
      (
        [
          [-70, 152, 16],
          [66, 146, 15],
          [-18, 206, 17],
          [84, 236, 16],
          [-88, 262, 16],
          [22, 300, 17],
          [-46, 336, 15],
          [96, 344, 15],
        ] as const
      )
        .map(([x, y, r]) => flower(x, y, r))
        .join('') +
      shape('M-25 52L25 52C27 74 16 92 0 98C-16 92 -27 74 -25 52Z', PAPER, 6) +
      shape(
        'M-28 60C-34 78 -54 82 -70 92L-66 122L-44 106L-34 136L-14 112L0 142L14 112L34 136L44 106L66 122L70 92C54 82 34 78 28 60C24 82 14 92 0 96C-14 92 -24 82 -28 60Z',
        SAND
      ) +
      [-1, 1].map((f) => dot(f * 34, 146, 6)).join('') +
      dot(0, 152, 6) +
      paws()
  )

/** One of the printed flowers on his tunic. */
function flower(x: number, y: number, r: number): string {
  let s = ''
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2
    s += dot(x + r * 0.62 * Math.cos(a), y + r * 0.62 * Math.sin(a), r * 0.44, RED)
  }
  return s + dot(x, y, r * 0.3, PAPER)
}

const CAP = 'M-60 -56C-62 -96 -36 -124 6 -124C44 -124 64 -96 62 -58C24 -72 -24 -72 -60 -56Z'
const TIP =
  'M-14 -122C-50 -136 -92 -122 -104 -78C-106 -66 -94 -62 -90 -72C-80 -92 -62 -92 -46 -84C-30 -92 -14 -106 -14 -122Z'

const head: ToonCharacter['head'] = (face, look) =>
  seatHead(
    1.16,
    () =>
      rim(CAP + TIP, 11) +
      // the feather stands behind the cap
      shape(
        'M30 -84C24 -124 44 -172 102 -196C104 -170 102 -154 94 -140C104 -142 108 -140 112 -136C102 -108 80 -90 54 -78Z',
        RED
      ) +
      line('M42 -88C48 -120 62 -150 88 -178M58 -122L80 -130M50 -104L76 -107', INK, 5) +
      // curls behind the ears
      union([curl(-55, -28, 17), curl(-60, -4, 15), curl(55, -28, 17), curl(60, -4, 15)], SAND, 8) +
      shape('M-46 -6C-66 -14 -68 24 -46 24Z', PAPER, 7) +
      shape('M46 -6C66 -14 68 24 46 24Z', PAPER, 7) +
      shape(
        'M-50 -24C-54 28 -40 56 -16 66C-6 71 6 71 16 66C40 56 54 28 50 -24C46 -88 -46 -88 -50 -24Z',
        PAPER
      ) +
      union(
        [
          curl(-45, -50, 15),
          curl(-26, -58, 17),
          curl(-2, -60, 17),
          curl(22, -60, 17),
          curl(44, -50, 15),
        ],
        SAND,
        8
      ) +
      personFace(face, look, {
        eyes: { x: 24, y: -6, r: 16.5 },
        mouth: { y: 40, s: 0.72 },
        nose: (t) => line(`M${t - 7} 14C${t - 5} 5 ${t + 5} 5 ${t + 7} 14`, INK, 5),
        under: (t) =>
          [-1, 1]
            .map((f) =>
              [0, 1, 2].map((i) => dot(t + f * (22 + i * 9), 9 + (i % 2) * 6, 2.2)).join('')
            )
            .join(''),
      }) +
      // cap: the tip falls to the left, with a bell
      shape(CAP, INK) +
      shape(TIP, INK) +
      line('M-34 -112C-54 -118 -74 -112 -84 -98M22 -112C36 -108 46 -98 48 -86', PAPER, 5) +
      shape('M-66 -52C-28 -72 28 -72 66 -54L62 -76C26 -92 -26 -92 -64 -76Z', RED, 7) +
      oval(-97, -58, 14, SAND, 7) +
      line('M-105 -56L-89 -56M-97 -56L-97 -48', INK, 5)
  )

function curl(x: number, y: number, r: number): string {
  return `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`
}

export const fool: ToonCharacter = {
  body,
  head,
  headBox: { x: -134, y: -320, w: 268, h: 316 },
  mouth: [0, -40],
  shoulder: [92, 56],
  sleeve: PAPER,
  skin: PAPER,
  hand: 'hand',
  aside: [
    { x: -188, y: -106, w: 128, h: 150 },
    { x: 100, y: -164, w: 110, h: 146 },
  ],
}
