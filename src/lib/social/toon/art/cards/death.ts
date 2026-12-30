// src/lib/social/toon/art/cards/death.ts
//
// XIII, Death: black armour, a red plume, red cheeks and a name badge. Very polite. It means change.
// A skull has no brows and no lips: the shape of the sockets, the light in them and the jaw are the whole face.

import type { ToonCharacter, ToonFace } from '../../types'
import { type Look, spray, sweat, tears } from '../face'
import { INK, PAPER, RED, WHITE, bar, dot, fill, line, n, oval, roundRect, shape } from '../kit'
import { rim, seat, sparkle } from './shared'

const ARMOUR = 'M-60 66C-96 76 -122 98 -126 150L-130 420L130 420L126 150C122 98 96 76 60 66Z'
const HELMET =
  'M-62 76C-78 40 -84 -40 -52 -80C-30 -112 -8 -118 4 -124C18 -116 40 -108 56 -80C84 -40 78 40 62 76C40 92 -40 92 -62 76Z'
const PLUME =
  'M4 -104C-8 -154 -70 -178 -108 -144C-138 -114 -128 -70 -100 -68C-102 -84 -96 -98 -82 -102C-58 -110 -34 -100 -20 -88Z'

/** The banner with the white rose, planted behind him. */
const banner = (): string => {
  const petals = [0, 1, 2, 3, 4]
    .map((i) => {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2
      return oval(178 + 17 * Math.cos(a), -84 + 17 * Math.sin(a), 13, WHITE, 5)
    })
    .join('')
  const cloth = 'M134 -140C162 -152 190 -128 226 -140L226 -34C190 -22 162 -46 134 -34Z'
  return (
    rim('M128 -150L138 -150L138 420L128 420Z', 9) +
    rim(cloth, 11) +
    bar('M133 420L133 -146', INK, 12) +
    dot(133, -150, 10) +
    shape(cloth, INK) +
    petals +
    dot(178, -84, 9, RED)
  )
}

const body = (): string =>
  seat(
    () =>
      banner() +
      rim(ARMOUR) +
      shape(ARMOUR, INK) +
      line(
        'M-106 124C-86 106 -68 104 -54 110M106 124C86 106 68 104 54 110M-66 214C-34 232 34 232 66 214M-66 258C-34 276 34 276 66 258M-66 302C-34 320 34 320 66 302M-66 346C-34 364 34 364 66 346M0 112L0 420',
        PAPER,
        5
      ) +
      // name badge: XIII
      shape(roundRect(34, 142, 74, 46, 7), WHITE, 6) +
      fill(roundRect(37, 145, 68, 12, 4), RED) +
      line('M46 164L58 180M58 164L46 180M68 164L68 180M79 164L79 180M90 164L90 180', INK, 5)
  )

type Socket = (t: number, f: 1 | -1) => string

const plain: Socket = (t, f) => {
  const x = t + f * 22
  return `M${n(x - 15)} -14C${n(x - 15)} -36 ${n(x + 15)} -36 ${n(x + 15)} -14C${n(x + 15)} 6 ${n(x - 15)} 6 ${n(x - 15)} -14Z`
}
const sad: Socket = (t, f) =>
  `M${n(t + f * 7)} -37C${n(t + f * 22)} -34 ${n(t + f * 42)} -20 ${n(t + f * 40)} -7C${n(t + f * 36)} 9 ${n(t + f * 9)} 9 ${n(t + f * 6)} -10Z`
const flat: Socket = (t, f) =>
  `M${n(t + f * 5)} -17L${n(t + f * 40)} -17C${n(t + f * 41)} 7 ${n(t + f * 8)} 9 ${n(t + f * 5)} -17Z`
const cross: Socket = (t, f) =>
  `M${n(t + f * 5)} -10L${n(t + f * 40)} -30C${n(t + f * 44)} 4 ${n(t + f * 10)} 12 ${n(t + f * 5)} -10Z`
const wide =
  (s: number): Socket =>
  (t, f) => {
    const x = t + f * 23
    return `M${n(x - 19 * s)} -17C${n(x - 19 * s)} ${n(-17 - 38 * s)} ${n(x + 19 * s)} ${n(-17 - 38 * s)} ${n(x + 19 * s)} -17C${n(x + 19 * s)} ${n(-17 + 36 * s)} ${n(x - 19 * s)} ${n(-17 + 36 * s)} ${n(x - 19 * s)} -17Z`
  }
const slit: Socket = (t, f) =>
  f < 0
    ? `M${n(t - 40)} -18L${n(t - 6)} -12C${n(t - 10)} 2 ${n(t - 34)} 4 ${n(t - 40)} -18Z`
    : `M${n(t + 5)} -16C${n(t + 14)} -30 ${n(t + 34)} -30 ${n(t + 40)} -14C${n(t + 32)} 2 ${n(t + 12)} 2 ${n(t + 5)} -16Z`
const heart: Socket = (t, f) => {
  const x = t + f * 23
  return `M${n(x)} 7C${n(x - 32)} -14 ${n(x - 24)} -38 ${n(x - 10)} -36C${n(x - 4)} -36 ${n(x - 1)} -31 ${n(x)} -26C${n(x + 1)} -31 ${n(x + 4)} -36 ${n(x + 10)} -36C${n(x + 24)} -38 ${n(x + 32)} -14 ${n(x)} 7Z`
}
/** Closed or laughing sockets are thick lines. */
const curve = (t: number, f: 1 | -1, up: boolean): string => {
  const x = t + f * 22
  return line(
    up
      ? `M${n(x - 15)} -4C${n(x - 10)} -28 ${n(x + 10)} -28 ${n(x + 15)} -4`
      : `M${n(x - 15)} -14C${n(x - 10)} 2 ${n(x + 10)} 2 ${n(x + 15)} -14`,
    INK,
    10
  )
}

type Jaw =
  | 'smile'
  | 'laugh'
  | 'grin'
  | 'smirk'
  | 'flat'
  | 'wavy'
  | 'drop'
  | 'sad'
  | 'bite'
  | 'small'

/** Teeth are a line with stitches; an open jaw is a black hole with a row of teeth. */
function teeth(kind: Jaw, t: number): string {
  const X = (v: number): number => n(t + v)
  switch (kind) {
    case 'smile':
      return line(
        `M${X(-24)} 34C${X(-10)} 43 ${X(10)} 43 ${X(24)} 34M${X(-12)} 32L${X(-12)} 47M${X(0)} 34L${X(0)} 49M${X(12)} 32L${X(12)} 47`,
        INK,
        5
      )
    case 'smirk':
      return line(
        `M${X(-24)} 41C${X(-6)} 47 ${X(16)} 42 ${X(28)} 27M${X(-12)} 37L${X(-11)} 51M${X(2)} 38L${X(4)} 51M${X(15)} 32L${X(18)} 45`,
        INK,
        5
      )
    case 'flat':
      return line(
        `M${X(-25)} 40L${X(25)} 40M${X(-13)} 33L${X(-13)} 47M${X(0)} 33L${X(0)} 47M${X(13)} 33L${X(13)} 47`,
        INK,
        5
      )
    case 'wavy':
      return line(
        `M${X(-26)} 42C${X(-20)} 32 ${X(-13)} 32 ${X(-9)} 40C${X(-5)} 48 ${X(3)} 48 ${X(8)} 40C${X(13)} 32 ${X(20)} 32 ${X(26)} 42M${X(-14)} 30L${X(-14)} 43M${X(0)} 38L${X(0)} 52M${X(14)} 30L${X(14)} 43`,
        INK,
        5
      )
    case 'sad':
      return line(
        `M${X(-24)} 46C${X(-10)} 31 ${X(10)} 31 ${X(24)} 46M${X(-12)} 30L${X(-13)} 44M${X(0)} 28L${X(0)} 42M${X(12)} 30L${X(13)} 44`,
        INK,
        5
      )
    case 'small':
      return oval(X(2), 42, 7, INK, 4, 9)
    case 'grin':
    case 'bite':
      return (
        shape(
          kind === 'grin'
            ? `M${X(-36)} 22C${X(-14)} 34 ${X(14)} 34 ${X(36)} 22C${X(34)} 50 ${X(18)} 58 ${X(0)} 58C${X(-18)} 58 ${X(-34)} 50 ${X(-36)} 22Z`
            : `M${X(-30)} 54C${X(-34)} 22 ${X(34)} 22 ${X(30)} 54C${X(14)} 46 ${X(-14)} 46 ${X(-30)} 54Z`,
          WHITE,
          6
        ) +
        line(
          kind === 'grin'
            ? `M${X(-33)} 38C${X(-14)} 48 ${X(14)} 48 ${X(33)} 38M${X(-20)} 30L${X(-18)} 53M${X(-7)} 32L${X(-6)} 57M${X(7)} 32L${X(6)} 57M${X(20)} 30L${X(18)} 53`
            : `M${X(-30)} 42C${X(-12)} 37 ${X(12)} 37 ${X(30)} 42M${X(-17)} 34L${X(-18)} 49M${X(-6)} 31L${X(-6)} 47M${X(6)} 31L${X(6)} 47M${X(17)} 34L${X(18)} 49`,
          INK,
          4
        )
      )
    case 'laugh':
    case 'drop': {
      const low = kind === 'laugh' ? 60 : 82
      const top = kind === 'laugh' ? 27 : 30
      return (
        shape(
          `M${X(-22)} ${top}C${X(-8)} ${top + 4} ${X(8)} ${top + 4} ${X(22)} ${top}L${X(19)} ${low - 10}C${X(9)} ${low} ${X(-9)} ${low} ${X(-19)} ${low - 10}Z`,
          INK,
          6
        ) +
        fill(
          `M${X(-18)} ${top + 3}C${X(-6)} ${top + 6} ${X(6)} ${top + 6} ${X(18)} ${top + 3}L${X(17)} ${top + 12}C${X(6)} ${top + 15} ${X(-6)} ${top + 15} ${X(-17)} ${top + 12}Z`,
          PAPER
        ) +
        line(
          `M${X(-6)} ${top + 4}L${X(-6)} ${top + 13}M${X(6)} ${top + 4}L${X(6)} ${top + 13}`,
          INK,
          4
        ) +
        (kind === 'laugh'
          ? fill(
              `M${X(-13)} ${low - 9}C${X(-6)} ${low - 19} ${X(6)} ${low - 19} ${X(13)} ${low - 9}C${X(6)} ${low - 3} ${X(-6)} ${low - 3} ${X(-13)} ${low - 9}Z`,
              RED
            )
          : '')
      )
    }
  }
}

interface Skull {
  socket?: readonly [Socket, Socket]
  /** size of the light in the sockets, 0 = nobody home */
  glint?: number
  jaw: Jaw
  /** how far the jaw hangs */
  open?: number
  blush?: number
}

const SKULL: Record<ToonFace, Skull> = {
  calm: { socket: [plain, plain], jaw: 'smile' },
  happy: { jaw: 'laugh', open: 10, blush: 1.3 },
  grin: { socket: [plain, plain], glint: 9, jaw: 'grin', open: 4, blush: 1.2 },
  smug: { socket: [flat, plain], glint: 6, jaw: 'smirk' },
  deadpan: { socket: [flat, flat], jaw: 'flat' },
  suspicious: { socket: [slit, slit], glint: 4, jaw: 'flat', blush: 0.8 },
  worried: { socket: [sad, sad], glint: 6, jaw: 'wavy', blush: 0.8 },
  panic: { socket: [wide(1.08), wide(0.78)], glint: 4, jaw: 'drop', open: 30, blush: 0 },
  shock: { socket: [wide(0.98), wide(0.98)], glint: 3.5, jaw: 'drop', open: 30, blush: 0 },
  cry: { socket: [sad, sad], glint: 7, jaw: 'sad', blush: 1.1 },
  angry: { socket: [cross, cross], glint: 5, jaw: 'bite', open: 2, blush: 1.1 },
  sleepy: { jaw: 'small' },
  dead_inside: { socket: [plain, plain], glint: 0, jaw: 'flat', blush: 0 },
  love: { socket: [heart, heart], glint: 0, jaw: 'laugh', open: 10, blush: 1.4 },
}

const eyes = (face: ToonFace, s: Skull, t: number, look: Look): string =>
  ([-1, 1] as const)
    .map((f, i) => {
      if (!s.socket) return curve(t, f, face === 'happy')
      const x = t + f * 22 + look[0] * 7
      const y = (s.socket[i] === flat || s.socket[i] === cross ? -7 : -13) + look[1] * 7
      const color = face === 'love' ? RED : INK
      const glint = s.glint ?? 5
      return (
        (face === 'love' ? shape(s.socket[i](t, f), color, 7) : fill(s.socket[i](t, f), color)) +
        (glint === 0 ? '' : face === 'grin' ? sparkle(x, y, 13) : dot(x, y, glint, PAPER)) +
        (s.socket[i] === flat ? line(`M${n(t + f * 3)} -19L${n(t + f * 43)} -19`, INK, 8) : '')
      )
    })
    .join('')

const head: ToonCharacter['head'] = (face, look) => {
  const s = SKULL[face]
  const t = look[0] * 5
  const jaw = 52 + (s.open ?? 0)
  // a jaw that has dropped is wider than one that is polite
  const half = (s.open ?? 0) > 20 ? 33 : 30
  const blush = s.blush ?? 1
  return seat(
    () =>
      rim(PLUME + HELMET) +
      shape(PLUME, RED) +
      line(
        'M-14 -106C-40 -136 -74 -146 -98 -122M-52 -134C-56 -124 -56 -118 -54 -110M-82 -140C-88 -128 -90 -120 -88 -112',
        INK,
        5
      ) +
      shape(HELMET, INK) +
      line('M4 -112L4 -84M-60 48C-46 60 -30 66 -16 68M60 48C48 60 32 66 18 68', PAPER, 5) +
      [-1, 1].map((f) => dot(f * 62, -10, 4, PAPER) + dot(f * 61, 16, 4, PAPER)).join('') +
      shape(
        `M-48 -14C-50 -80 50 -80 48 -14C48 8 38 18 34 24L${half} ${jaw}C18 ${jaw + 14} -18 ${jaw + 14} ${-half} ${jaw}L-34 24C-38 18 -48 8 -48 -14Z`,
        PAPER
      ) +
      eyes(face, s, t, look) +
      fill(`M${n(t)} 6L${n(t - 8)} 19L${n(t)} 16L${n(t + 8)} 19Z`, INK) +
      teeth(s.jaw, t) +
      (blush > 0 ? [-1, 1].map((f) => dot(t * 0.6 + f * 38, 14, 7.5 * blush, RED)).join('') : '') +
      (face === 'cry' ? tears(23, -6, 15, 58, t) : '') +
      (face === 'worried' ? sweat(78, -10, 15) : '') +
      (face === 'panic' ? spray(80, -10, 15) : '')
  )
}

export const death: ToonCharacter = {
  body,
  head,
  headBox: { x: -140, y: -250, w: 228, h: 262 },
  mouth: [0, -36],
  shoulder: [98, 62],
  sleeve: INK,
  skin: PAPER,
  hand: 'bone',
  aside: [{ x: 122, y: -232, w: 108, h: 130 }],
}
