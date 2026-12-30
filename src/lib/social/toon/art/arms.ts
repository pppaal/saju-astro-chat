// src/lib/social/toon/art/arms.ts
//
// Arms and hands. The stage draws them over the body (and, for a hand on the face, over the head).
// All numbers are in the units of the characters: origin at the base of the neck.
import type { ToonArms, ToonCharacter, ToonProp } from '../types'
import {
  INK,
  NIGHT,
  PAPER,
  PINK,
  at,
  chain,
  dot,
  fill,
  line,
  roundRect,
  shape,
  union,
  type Knot,
} from './kit'
import { PROPS, phoneBack } from './props'

type HandKind = ToonCharacter['hand']
export type HandPose = 'open' | 'fist' | 'point' | 'grip'

const isDark = (c: string): boolean => c === INK || c === NIGHT
const thin = (c: string): string => (isDark(c) ? PAPER : INK)

/* ------------------------------------------------------------------ hands; origin = middle of the palm */

function person(pose: HandPose, skin: string): string {
  if (pose === 'open')
    return (
      union(
        [
          roundRect(-26, -12, 54, 54, 20),
          roundRect(-28, -48, 15, 56, 7),
          roundRect(-12, -64, 15, 70, 7),
          roundRect(4, -60, 15, 66, 7),
          roundRect(19, -44, 14, 52, 7),
          'M22 26C36 20 42 6 46 -8C50 -18 62 -14 60 -2C56 18 46 36 24 42Z',
        ],
        skin,
        7,
        isDark(skin) ? 4 : 0
      ) + line('M-13 -8L-13 -2M3 -10L3 -2M18 -8L18 -2', thin(skin), 4)
    )
  if (pose === 'point')
    return (
      union(
        [
          roundRect(-28, -24, 50, 50, 20),
          roundRect(0, -24, 78, 19, 9),
          'M-8 -22C-10 -44 8 -50 14 -40C18 -32 10 -22 6 -14Z',
        ],
        skin,
        7,
        isDark(skin) ? 4 : 0
      ) + line('M18 -4L4 -4M18 10L2 10', thin(skin), 4)
    )
  return (
    union([roundRect(-28, -28, 56, 56, 22)], skin, 7, isDark(skin) ? 4 : 0) +
    line(
      pose === 'grip'
        ? 'M-24 -12L10 -12M-26 2L12 2M-24 15L10 15'
        : 'M-9 -26L-9 -6M5 -27L5 -6M17 -22L17 -4M-20 8C-8 2 8 4 14 12',
      thin(skin),
      4
    )
  )
}

function glove(pose: HandPose, skin: string): string {
  return person(pose, skin) + (pose === 'open' ? line('M-8 14L-8 30M8 14L8 30', thin(skin), 4) : '')
}

function paw(pose: HandPose, skin: string): string {
  const toes =
    pose === 'open'
      ? [
          [-24, -24],
          [-8, -34],
          [10, -34],
          [26, -24],
        ]
      : pose === 'point'
        ? [
            [30, -16],
            [36, 0],
            [30, 16],
          ]
        : [
            [-20, -14],
            [0, -20],
            [20, -14],
          ]
  const pads =
    pose === 'open'
      ? dot(0, 12, 14, PINK, 11) +
        [-22, -7, 9, 24].map((x, i) => dot(x, [-24, -34, -34, -24][i], 5, PINK)).join('')
      : line('M-9 -26L-9 -10M9 -26L9 -10', thin(skin), 5)
  return (
    union(
      [
        'M-32 6a32 30 0 1 1 64 0a32 30 0 1 1 -64 0z',
        ...toes.map(([x, y]) => `M${x - 13} ${y}a13 14 0 1 1 26 0a13 14 0 1 1 -26 0z`),
      ],
      skin,
      7,
      isDark(skin) ? 4 : 0
    ) + (pose === 'point' ? line('M16 -8L32 -8M16 8L32 8', thin(skin), 5) : pads)
  )
}

/** Drawn with its flat end up (open) or forward (point). */
function hoof(pose: HandPose, skin: string): string {
  const turn = pose === 'open' ? 0 : pose === 'point' ? 90 : 180
  return at(
    0,
    0,
    1,
    () =>
      shape(
        'M-24 34C-28 10 -36 -14 -38 -34L38 -34C36 -14 28 10 24 34Z',
        skin === INK ? INK : INK,
        7
      ) +
      line('M0 -30L0 -4', PAPER, 7) +
      line('M-24 14L24 14', PAPER, 4),
    turn
  )
}

function wing(pose: HandPose, skin: string): string {
  const fan: Knot[][] =
    pose === 'open'
      ? [
          [
            [0, 26, 18],
            [-26, -20, 15],
            [-46, -52, 5],
          ],
          [
            [4, 24, 18],
            [-2, -30, 16],
            [-10, -74, 5],
          ],
          [
            [8, 26, 18],
            [22, -24, 15],
            [26, -66, 5],
          ],
          [
            [12, 28, 16],
            [44, -6, 13],
            [58, -38, 5],
          ],
        ]
      : pose === 'point'
        ? [
            [
              [-14, 0, 24],
              [30, -10, 16],
              [80, -18, 5],
            ],
            [
              [-12, 6, 20],
              [24, 12, 14],
              [60, 12, 5],
            ],
          ]
        : [
            [
              [16, -20, 13],
              [-10, -20, 13],
              [-34, -14, 5],
            ],
            [
              [18, 0, 14],
              [-10, 2, 13],
              [-38, 6, 5],
            ],
            [
              [14, 20, 13],
              [-10, 22, 12],
              [-32, 26, 5],
            ],
          ]
  return union(
    fan.map((k) => chain(k, true, 4)),
    skin,
    7,
    isDark(skin) ? 4 : 0
  )
}

function bone(pose: HandPose, skin: string): string {
  const finger = (x: number, y: number, w: number, r: number): string =>
    at(
      x,
      y,
      1,
      () =>
        shape(roundRect(0, -8, w, 16, 8), skin, 6) + line(`M${w * 0.45} -5L${w * 0.45} 5`, INK, 4),
      r
    )
  const palm = shape(
    'M-24 -16C-6 -28 20 -22 24 -4C28 18 16 32 -4 32C-22 30 -30 4 -24 -16Z',
    skin,
    6
  )
  if (pose === 'open')
    return (
      finger(-20, -10, 52, -112) +
      finger(-7, -16, 62, -96) +
      finger(8, -16, 58, -80) +
      finger(20, -8, 48, -62) +
      palm +
      finger(16, 14, 42, -24)
    )
  if (pose === 'point')
    return palm + finger(6, -12, 74, -6) + finger(10, 6, 22, 10) + finger(8, 20, 20, 16)
  return palm + finger(-24, -14, 46, 0) + finger(-26, 2, 48, 0) + finger(-24, 18, 44, 0)
}

const HANDS: Record<HandKind, (pose: HandPose, skin: string) => string> = {
  hand: person,
  glove,
  paw,
  hoof,
  wing,
  bone,
}

/** A hand on its own (the chat holds a phone with it). */
export const hand = (kind: HandKind, pose: HandPose, skin: string): string =>
  HANDS[kind](pose, skin)

/* ------------------------------------------------------------------ arms */

export interface ArmsArt {
  /** over body and head */
  front: string
  /** boxes no bubble should hide, in the units of the character */
  keep: Array<{ x: number; y: number; w: number; h: number }>
  /** how far the arms reach to the left and to the right, and whether they go up beside the head */
  reach: [number, number]
  high: boolean
  /** lowest point that should stay in the picture */
  low: number
}

const NONE: ArmsArt = { front: '', keep: [], reach: [0, 0], high: false, low: 96 }

/** An arm. The patch at the shoulder takes away the outline there, so the arm grows out of the body. */
const sleeve = (knots: Knot[], color: string): string => {
  const [x, y, r] = knots[0]
  return (
    union(chain(knots, true, 5), color, 8, isDark(color) ? 5 : 0) +
    fill(
      chain(
        [
          [x - 24, y + 4, r - 5],
          [x, y, r - 1],
        ],
        false
      ),
      color
    )
  )
}

/** Mirror a drawing to the left arm. */
const side = (f: 1 | -1, draw: () => string): string => at(0, 0, 1, draw, 0, f)

const boxAt = (
  x: number,
  y: number,
  b: { x: number; y: number; w: number; h: number },
  f: 1 | -1
) => ({
  x: f === 1 ? x + b.x : -(x + b.x + b.w),
  y: y + b.y,
  w: b.w,
  h: b.h,
})
const palm = { x: -34, y: -50, w: 76, h: 92 }

export interface ArmsInput {
  arms: ToonArms
  prop?: ToonProp
  /** finished letters for the page of the prop, in its own units */
  writing?: string
  /** the side things happen on: 1 = right as we see it */
  toward: 1 | -1
}

export function drawArms(c: ToonCharacter, input: ArmsInput): ArmsArt {
  const [sx, sy] = c.shoulder
  // a side that holds something already keeps its own arm
  const f = c.busy === 'right' ? -1 : c.busy === 'left' ? 1 : input.toward
  const two = (draw: () => string): string =>
    (c.busy === 'right' ? '' : side(1, draw)) + (c.busy === 'left' ? '' : side(-1, draw))
  const color = c.sleeve
  const h = (x: number, y: number, pose: HandPose, turn = 0, s = 1): string =>
    at(x, y, s, () => hand(c.hand, pose, c.skin), turn)
  const root: Knot = [sx - 12, sy + 14, 31]
  let arms = input.arms
  // a prop without a holding arm would fall down
  if (input.prop && (arms === 'rest' || arms === 'crossed')) arms = 'hold'
  if (arms === 'hold' && !input.prop) arms = 'rest'

  switch (arms) {
    case 'rest':
      return c.restArms ? { ...NONE, front: c.restArms() } : NONE
    case 'point': {
      const wrist: Knot = [sx + 84, sy + 54, 20]
      const x = sx + 112
      const y = sy + 48
      return {
        front: side(
          f,
          () => sleeve([root, [sx + 26, sy + 92, 27], wrist], color) + h(x, y, 'point', -8)
        ),
        keep: [boxAt(x, y, { x: -30, y: -46, w: 112, h: 80 }, f)],
        reach: f === 1 ? [0, x + 82] : [x + 82, 0],
        high: false,
        low: sy + 124,
      }
    }
    case 'shrug': {
      const x = sx + 88
      const y = sy + 34
      const one = (): string =>
        sleeve([root, [sx + 18, sy + 116, 27], [x - 10, y + 40, 20]], color) +
        h(x, y, 'open', 34, 0.95)
      return {
        front: two(one),
        keep: [boxAt(x, y, palm, 1), boxAt(x, y, palm, -1)],
        reach: [x + 52, x + 52],
        high: false,
        low: sy + 146,
      }
    }
    case 'hands_up': {
      const x = sx + 62
      const y = sy - 92
      const one = (): string =>
        sleeve([root, [sx + 58, sy + 60, 27], [x, y + 46, 20]], color) + h(x, y, 'open', 6)
      return {
        front: two(one),
        keep: [boxAt(x, y, palm, 1), boxAt(x, y, palm, -1)],
        reach: [x + 46, x + 46],
        high: true,
        low: sy + 100,
      }
    }
    case 'wave': {
      const x = sx + 78
      const y = sy - 66
      return {
        front: side(
          f,
          () =>
            sleeve([root, [sx + 54, sy + 76, 27], [x - 8, y + 48, 20]], color) +
            h(x, y, 'open', 14) +
            line(
              `M${x - 44} ${y - 44}C${x - 54} ${y - 30} ${x - 58} ${y - 14} ${x - 56} ${y + 2}`,
              INK,
              6
            ) +
            line(
              `M${x + 70} ${y - 52}C${x + 80} ${y - 38} ${x + 84} ${y - 20} ${x + 82} ${y - 4}`,
              INK,
              6
            )
        ),
        keep: [boxAt(x, y, palm, f)],
        reach: f === 1 ? [0, x + 84] : [x + 84, 0],
        high: true,
        low: sy + 110,
      }
    }
    case 'facepalm': {
      const y = c.mouth[1] - 50
      return {
        front: side(
          f,
          () =>
            sleeve([root, [sx + 22, sy + 104, 28], [70, -6, 21]], color) +
            h(34, y + 6, 'open', -28, 0.95)
        ),
        keep: [],
        reach: f === 1 ? [0, sx + 50] : [sx + 50, 0],
        high: false,
        low: sy + 136,
      }
    }
    case 'crossed':
      if (c.busy) return NONE
      return {
        front:
          side(1, () => sleeve([root, [sx + 6, sy + 98, 30], [-26, sy + 112, 23]], color)) +
          side(
            -1,
            () =>
              sleeve([root, [sx + 6, sy + 88, 30], [-8, sy + 72, 23]], color) +
              h(-34, sy + 68, 'grip', -8, 0.9)
          ) +
          side(1, () => h(-62, sy + 104, 'grip', 4, 0.86)),
        keep: [],
        reach: [sx + 36, sx + 36],
        high: false,
        low: sy + 146,
      }
    case 'phone': {
      const x = 50
      const y = sy + 62
      return {
        front: side(
          f,
          () =>
            sleeve([root, [sx + 20, sy + 112, 27], [x + 34, y + 34, 20]], color) +
            at(x, y - 6, 0.94, phoneBack, -9) +
            h(x + 4, y + 10, 'grip', -9, 0.92)
        ),
        keep: [boxAt(x, y, { x: -46, y: -116, w: 96, h: 146 }, f)],
        reach: f === 1 ? [0, sx + 48] : [sx + 48, 0],
        high: false,
        low: sy + 146,
      }
    }
    case 'drink': {
      const x = 62
      const y = sy + 24
      const what = PROPS[input.prop && PROPS[input.prop].held === 'up' ? input.prop : 'mug']
      return {
        front: side(
          f,
          () =>
            sleeve([root, [sx + 24, sy + 104, 27], [x + 28, y + 28, 20]], color) +
            at(x, y - 8, 0.86, () => what.draw(), -14) +
            h(x + 6, y, 'grip', -10, 0.9)
        ),
        keep: [boxAt(x, y, { x: -50, y: -70, w: 116, h: 104 }, f)],
        reach: f === 1 ? [0, sx + 50] : [sx + 50, 0],
        high: false,
        low: sy + 136,
      }
    }
    case 'hold': {
      const what = PROPS[input.prop ?? 'card']
      const writing = input.writing ?? ''
      // in the left hand the whole arm is mirrored, the words are not
      const unmirrored = (s: string): string => (s && f === -1 ? at(0, 0, 1, () => s, 0, -1) : s)
      if (what.held === 'front') {
        const cake = input.prop === 'cake'
        const y = sy + (cake ? 94 : 82)
        const arm = (): string =>
          sleeve(
            [root, [sx + 34, sy + 100, 28], cake ? [124, y + 58, 20] : [108, y + 34, 21]],
            color
          )
        const grip = (): string =>
          cake ? h(118, y + 56, 'grip', 0, 0.8) : h(96, y + 22, 'grip', 0, 0.9)
        return {
          // arms behind it, only the fingers in front: else the sleeves eat half of a laptop
          front: two(arm) + at(0, y, 1, () => what.draw(Boolean(writing)) + writing) + two(grip),
          keep: [boxAt(0, y, what.box, 1)],
          reach: [sx + 62, sx + 62],
          high: false,
          low: sy + 150,
        }
      }
      const hang = what.held === 'hang'
      const x = hang ? sx + 58 : sx + 50
      const y = hang ? sy + 16 : sy + 58
      return {
        front: side(
          f,
          () =>
            sleeve([root, [sx + 30, sy + 116, 27], [x - 2, y + 36, 20]], color) +
            at(x, y, 1, () => what.draw(Boolean(writing)) + unmirrored(writing), hang ? 0 : 7) +
            h(x, y + (hang ? 0 : 4), hang ? 'fist' : 'grip', 0, 0.94)
        ),
        keep: [boxAt(x, y, what.box, f)],
        reach: f === 1 ? [0, x + what.box.x + what.box.w] : [x + what.box.x + what.box.w, 0],
        high: false,
        low: sy + 146,
      }
    }
  }
}
