// src/lib/social/toon/art/max.ts
//
// Max, 31. Hair that has given up, a short beard, a hoodie with a Wi-Fi sign on it.
// He did it himself. He says it was Mercury.

import type { ToonCharacter, ToonFace } from '../types'
import { FACE_PLAN, faceParts } from './face'
import type { FacePlan, Look } from './face'
import { at, both, dot, GREEN, INK, line, n, PAPER, RED, shape } from './kit'

const TORSO =
  'M-40 -14C-46 20 -92 14 -110 66C-117 98 -118 140 -118 360L118 360C118 140 117 98 110 66C92 14 46 20 40 -14Z'

const body = (): string =>
  // the hood, thrown back
  shape('M-84 56C-128 18 -116 -42 -60 -50L60 -50C116 -42 128 18 84 56Z', GREEN) +
  line('M-98 -2C-94 -18 -86 -26 -76 -30M98 -2C94 -18 86 -26 76 -30', INK, 5) +
  shape(TORSO, GREEN) +
  shape('M-46 -20C-60 6 -40 44 0 66C40 44 60 6 46 -20C24 0 -24 0 -46 -20Z', GREEN, 7) +
  shape('M-34 -16C-34 12 -20 30 0 38C20 30 34 12 34 -16Z', PAPER, 6) +
  // strings of unequal length
  line('M-26 50C-30 78 -28 96 -30 116M26 50C30 70 28 78 31 92', PAPER, 9) +
  line('M-31 112L-30 122M31 88L32 98', INK, 9) +
  // Wi-Fi, chest print
  line('M-44 158C-18 134 18 134 44 158M-26 178C-10 164 10 164 26 178', RED, 11) +
  dot(0, 196, 9, RED) +
  shape('M-70 258L70 258L92 330L92 360L-92 360L-92 330Z', GREEN, 6)

const FACE = 'M-73 -104C-78 -24 -46 16 0 20C46 16 78 -24 73 -104C68 -198 -68 -198 -73 -104Z'
const BEARD =
  'M-75 -88C-82 -20 -48 22 0 24C48 22 82 -20 75 -88L67 -86C67 -60 58 -42 42 -38C26 -44 10 -44 0 -39C-10 -44 -26 -44 -42 -38C-58 -42 -67 -60 -67 -86Z'
const HAIR =
  'M-75 -88C-92 -116 -96 -156 -74 -182C-88 -188 -96 -200 -98 -214C-82 -206 -70 -206 -58 -208C-62 -222 -58 -234 -48 -244C-42 -228 -32 -220 -16 -218C-6 -234 14 -244 38 -238C28 -232 24 -224 26 -218C48 -224 68 -214 78 -198C70 -198 66 -194 66 -188C94 -166 94 -118 75 -88C74 -116 68 -142 56 -158C42 -150 22 -154 10 -162C-6 -152 -26 -152 -42 -160C-58 -144 -72 -114 -75 -88Z'

/** Guilty is his resting state. */
const PLAN: Record<ToonFace, FacePlan> = {
  ...FACE_PLAN,
  calm: { ...FACE_PLAN.calm, brows: ['soft', 'soft'] },
}

const SIZE = 1.18
const face = (mood: ToonFace, look: Look): string => {
  const f = faceParts(PLAN[mood], look, {
    eyes: { x: 32, y: -88, r: 21 },
    mouth: { y: -14, s: 0.78, on: INK },
    skin: PAPER,
    brow: { k: 1.35, w: 1.05, dy: 2 },
    cheeks: { x: 50, y: -56, r: 9 },
    edge: 84,
    chin: 14,
    turn: 6,
  })
  const t = f.turn
  return (
    // a paper edge, so that black hair stays readable on dark grounds
    line(HAIR + BEARD, PAPER, 22) +
    both(
      () =>
        shape('M66 -104C97 -122 99 -54 66 -62Z', PAPER) +
        line('M78 -92C86 -92 86 -78 78 -76', INK, 5)
    ) +
    shape(FACE, PAPER) +
    shape(BEARD, INK) +
    f.cheeks +
    f.eyes +
    line(`M${n(t + 1)} -76C${n(t + 13)} -62 ${n(t + 11)} -50 ${n(t - 5)} -51`, INK, 6) +
    f.mouth +
    shape(HAIR, INK) +
    line(
      'M-66 -158C-60 -170 -50 -178 -38 -180M-10 -186C2 -194 16 -194 28 -188M50 -170C60 -162 66 -150 66 -138',
      PAPER,
      5
    ) +
    f.brows +
    f.extra
  )
}

const head = (mood: ToonFace, look: Look): string => at(0, 6, SIZE, () => face(mood, look))

export const MAX: ToonCharacter = {
  body,
  head,
  headBox: { x: -128, y: -294, w: 246, h: 340 },
  mouth: [0, -10],
  shoulder: [88, 68],
  sleeve: GREEN,
  skin: PAPER,
  hand: 'hand',
}
