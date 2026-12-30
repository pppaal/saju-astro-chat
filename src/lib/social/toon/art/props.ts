// src/lib/social/toon/art/props.ts
//
// Things people hold. Origin = the place where the hand grips. Sizes belong to the body units of the
// characters (a head is about 200 high).
import type { ToonProp } from '../types'
import {
  GREEN,
  INK,
  PAPER,
  PINK,
  RED,
  SAND,
  WHITE,
  at,
  bar,
  both,
  dot,
  fill,
  line,
  oval,
  roundRect,
  shape,
  union,
} from './kit'

export interface PropArt {
  draw: () => string
  /** the space it takes around the grip */
  box: { x: number; y: number; w: number; h: number }
  /** 'up' stands on the hand, 'hang' hangs from it, 'front' is held in front of the chest with both hands */
  held: 'up' | 'hang' | 'front'
}

const star = (x: number, y: number, r: number, f = PAPER): string =>
  fill(
    `M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z`,
    f
  )

/** Phone from its back: what we see when somebody reads on it. */
export const phoneBack = (): string =>
  shape(roundRect(-40, -118, 80, 144, 15), INK, 7) +
  line('M-31 -98L-31 6', PAPER, 3) +
  shape(roundRect(-29, -107, 32, 34, 10), PAPER, 0) +
  dot(-20, -97, 6) +
  dot(-6, -83, 6)

const phone = (): string =>
  shape(roundRect(-42, -124, 84, 150, 15), INK, 7) +
  shape(roundRect(-32, -108, 64, 116, 6), WHITE, 0) +
  shape(roundRect(-26, -98, 40, 24, 9), SAND, 4) +
  shape(roundRect(-12, -66, 38, 24, 9), RED, 4) +
  shape(roundRect(-26, -34, 46, 24, 9), SAND, 4)

const mug = (): string =>
  line('M34 -52C70 -56 72 -8 32 -10', INK, 24) +
  line('M34 -52C70 -56 72 -8 32 -10', PAPER, 9) +
  shape(
    'M-42 -76C-42 -30 -40 0 -32 14C-14 22 18 22 34 14C42 0 44 -30 44 -76C16 -68 -16 -68 -42 -76Z',
    PAPER,
    7
  ) +
  fill('M-40 -48C-14 -40 16 -40 42 -48L41 -26C16 -18 -14 -18 -39 -26Z', RED) +
  line('M-16 -92C-26 -106 -6 -114 -16 -130M14 -92C4 -106 24 -114 14 -130', INK, 6)

export const cardBack = (): string =>
  shape(roundRect(-46, -128, 92, 150, 9), PAPER, 7) +
  shape(roundRect(-36, -118, 72, 130, 4), INK, 0) +
  line(
    'M-26 -106Q-20 -112 -13 -106T0 -106T13 -106T26 -106M-26 0Q-20 -6 -13 0T0 0T13 0T26 0',
    PAPER,
    4
  ) +
  oval(0, -53, 25, INK, 0) +
  line('M-25 -53A25 25 0 1 1 25 -53A25 25 0 1 1 -25 -53', PAPER, 4) +
  star(0, -53, 19, RED) +
  dot(0, -53, 6, PAPER)

const key = (): string =>
  union(
    [
      'M-34 -118a34 34 0 1 1 68 0a34 34 0 1 1 -68 0z',
      'M-9 -88L9 -88L9 20L-9 20Z',
      'M4 -30L36 -30L36 -14L4 -14ZM4 0L30 0L30 16L4 16Z',
    ],
    RED,
    7
  ) + oval(0, -118, 14, PAPER, 7)

const list = (): string =>
  shape(
    'M-44 -132C-20 -140 20 -126 46 -134C42 -80 48 -30 44 22C48 80 34 120 46 170C16 176 -14 162 -42 172C-50 120 -40 60 -46 10C-42 -40 -48 -90 -44 -132Z',
    PAPER,
    7
  ) +
  [-104, -76, -48, -20, 8, 36, 64, 92, 120, 146]
    .map(
      (y, i) =>
        line(`M-30 ${y}L-22 ${y}`, RED, 6) +
        line(`M-10 ${y}L${[30, 22, 28, 14, 30, 24, 30, 18, 28, 20][i]} ${y}`, INK, 5)
    )
    .join('')

const clock = (): string =>
  both(() => shape('M12 -112C18 -134 52 -126 52 -104Z', RED, 6) + line('M34 -4L46 16', INK, 11)) +
  oval(0, -50, 54, PAPER, 9) +
  line('M0 -94L0 -86M0 -14L0 -6M-44 -50L-36 -50M36 -50L44 -50', INK, 6) +
  line('M0 -50L0 -80M0 -50L20 -38', RED, 8) +
  dot(0, -50, 6)

const calendar = (): string =>
  shape(roundRect(-54, -112, 108, 124, 8), PAPER, 7) +
  fill('M-51 -109L51 -109L51 -78L-51 -78Z', RED) +
  line('M-52 -77L52 -77', INK, 6) +
  line('M-26 -122L-26 -98M26 -122L26 -98', INK, 9) +
  [0, 1, 2]
    .map((r) =>
      [0, 1, 2, 3]
        .map((c) => (r === 1 && c === 2 ? '' : dot(-34 + c * 23, -56 + r * 23, 5)))
        .join('')
    )
    .join('') +
  line('M-1 -45L25 -21M25 -45L-1 -21', RED, 8)

const suitcase = (): string =>
  line('M-24 24C-24 -4 24 -4 24 24', INK, 13) +
  shape(roundRect(-66, 20, 132, 104, 14), RED, 8) +
  line('M-36 24L-36 120M36 24L36 120', PAPER, 7) +
  at(4, 72, 1, () => star(0, 0, 20))

const pizza = (): string =>
  shape('M-50 -104C-20 -122 22 -122 52 -104L4 26Z', SAND, 7) +
  shape(
    'M-60 -98C-28 -130 32 -130 62 -98C62 -84 54 -80 46 -86C20 -104 -18 -104 -44 -86C-54 -80 -62 -86 -60 -98Z',
    PAPER,
    7
  ) +
  dot(-14, -66, 12, RED) +
  dot(18, -58, 11, RED) +
  dot(2, -26, 10, RED)

const laptop = (): string =>
  // pink: nobody wears a plain pink front, so the lid never melts into a sweater
  shape(roundRect(-104, -94, 208, 136, 12), PINK, 8) +
  star(0, -26, 28) +
  shape('M-122 40L122 40L114 62L-114 62Z', SAND, 7)

const pillow = (): string =>
  shape(
    'M-104 -76C-50 -58 50 -58 104 -76C92 -30 92 22 104 66C50 50 -50 50 -104 66C-92 22 -92 -30 -104 -76Z',
    PINK,
    8
  ) +
  line(
    'M-88 -58C-76 -48 -68 -40 -62 -30M88 -58C76 -48 68 -40 62 -30M-86 50C-76 42 -70 36 -64 26M86 50C76 42 70 36 64 26',
    INK,
    6
  )

const flowers = (): string => {
  const bloom = (x: number, y: number, f: string): string =>
    at(
      x,
      y,
      1,
      () =>
        union(
          [0, 1, 2, 3, 4].map((i) => {
            const a = (i * 2 * Math.PI) / 5 - 1.57
            const cx = Math.round(16 * Math.cos(a))
            const cy = Math.round(16 * Math.sin(a))
            return `M${cx - 13} ${cy}a13 13 0 1 1 26 0a13 13 0 1 1 -26 0z`
          }),
          f,
          6
        ) + dot(0, 0, 8, f === RED ? PAPER : RED)
    )
  return (
    line('M0 10L-32 -72M0 10L2 -90M0 10L34 -70', INK, 7) +
    shape(
      'M-30 -34C-52 -30 -58 -46 -56 -58C-42 -58 -32 -48 -30 -34ZM30 -30C52 -28 58 -42 58 -54C42 -54 32 -44 30 -30Z',
      GREEN,
      6
    ) +
    bloom(-34, -86, RED) +
    bloom(36, -82, PINK) +
    bloom(2, -112, PAPER) +
    shape('M-40 -38L40 -38L14 28L-14 28Z', PAPER, 7) +
    line('M-22 -4L22 -4', RED, 9)
  )
}

const megaphone = (): string =>
  shape('M-34 -58L-2 -66L-2 -14L-34 -22Z', INK, 7) +
  shape('M-4 -68L76 -108L76 26L-4 -12Z', RED, 8) +
  shape('M70 -112C92 -112 92 30 70 30C58 10 58 -92 70 -112Z', PAPER, 8) +
  bar('M-14 -16L-6 24', INK, 15)

const lantern = (): string =>
  line('M0 2C-18 18 -18 30 -18 36M0 2C18 18 18 30 18 36', INK, 6) +
  shape('M-30 40L30 40L20 26L-20 26Z', INK, 6) +
  shape('M-26 42L26 42L32 104L-32 104Z', SAND, 7) +
  shape('M0 56C14 72 14 92 0 94C-14 92 -14 72 0 56Z', RED, 5) +
  line('M-13 44L-16 102M13 44L16 102', INK, 4) +
  shape('M-38 104L38 104L38 118L-38 118Z', INK, 6)

const box = (): string =>
  shape('M-92 -56L92 -56L92 66L-92 66Z', SAND, 8) +
  shape('M-92 -56L-112 -84L-18 -84L0 -56ZM92 -56L112 -84L18 -84L0 -56Z', PAPER, 7) +
  fill('M-14 -52L14 -52L14 -8L6 -14L0 -8L-6 -14L-14 -8Z', RED) +
  line('M46 26L46 46M36 34L46 24L56 34', INK, 6)

const cake = (): string =>
  [-52, 0, 52]
    .map(
      (x) =>
        bar(`M${x} -84L${x} -116`, INK, 19) +
        bar(`M${x} -84L${x} -116`, x ? RED : WHITE, 8) +
        shape(
          `M${x} -156C${x + 14} -140 ${x + 13} -124 ${x} -122C${x - 13} -124 ${x - 14} -140 ${x} -156Z`,
          SAND,
          5
        )
    )
    .join('') +
  shape(roundRect(-96, -78, 192, 122, 12), WHITE, 8) +
  shape(
    'M-96 -62C-96 -88 96 -88 96 -62L96 -36C96 -18 74 -18 72 -34C70 -50 52 -48 50 -32C48 -12 26 -12 24 -32C22 -46 2 -46 0 -32C-2 -16 -22 -16 -24 -32C-26 -48 -46 -48 -48 -30C-50 -10 -72 -12 -74 -32C-76 -46 -96 -40 -96 -48Z',
    PINK,
    7
  ) +
  // the writing: nobody can read it, and somebody already has
  line(
    'M-66 16C-58 2 -50 2 -48 14C-46 26 -36 24 -32 12M-20 18C-14 2 -4 4 -4 16M10 16C16 2 28 2 28 16M42 18C48 4 58 4 62 16',
    RED,
    6
  ) +
  shape('M-120 42L120 42L108 62L-108 62Z', SAND, 7)

export const PROPS: Record<ToonProp, PropArt> = {
  phone: { draw: phone, box: { x: -46, y: -128, w: 92, h: 158 }, held: 'up' },
  mug: { draw: mug, box: { x: -46, y: -132, w: 116, h: 152 }, held: 'up' },
  card: { draw: cardBack, box: { x: -50, y: -132, w: 100, h: 158 }, held: 'up' },
  key: { draw: key, box: { x: -40, y: -156, w: 80, h: 180 }, held: 'up' },
  list: { draw: list, box: { x: -50, y: -140, w: 102, h: 316 }, held: 'up' },
  clock: { draw: clock, box: { x: -58, y: -128, w: 116, h: 146 }, held: 'up' },
  calendar: { draw: calendar, box: { x: -58, y: -126, w: 116, h: 142 }, held: 'up' },
  suitcase: { draw: suitcase, box: { x: -70, y: -6, w: 140, h: 134 }, held: 'hang' },
  pizza: { draw: pizza, box: { x: -64, y: -126, w: 130, h: 154 }, held: 'up' },
  laptop: { draw: laptop, box: { x: -124, y: -98, w: 248, h: 164 }, held: 'front' },
  pillow: { draw: pillow, box: { x: -108, y: -80, w: 216, h: 150 }, held: 'front' },
  flowers: { draw: flowers, box: { x: -64, y: -142, w: 128, h: 174 }, held: 'up' },
  megaphone: { draw: megaphone, box: { x: -40, y: -114, w: 134, h: 146 }, held: 'up' },
  lantern: { draw: lantern, box: { x: -42, y: 0, w: 84, h: 122 }, held: 'hang' },
  box: { draw: box, box: { x: -114, y: -88, w: 228, h: 158 }, held: 'front' },
  cake: { draw: cake, box: { x: -122, y: -160, w: 244, h: 224 }, held: 'front' },
}
