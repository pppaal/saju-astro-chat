// Tarot card faces for the ink design: all 78 cards of the deck the product draws from
// (src/lib/tarot/data, ids 0-77). Original line drawings, made for this brand:
//   - Major Arcana (0-21): a hand-drawn Roman numeral, the card name, and ONE central symbolic motif.
//     No people and no figures: each card is drawn as its symbol (a lemniscate, a lantern, scales ...),
//     never as a copy of a historical deck's scene.
//   - Minor Arcana (22-77): the suit mark (wands = budding staff, cups = goblet, swords = upright blade,
//     pentacles = star coin) laid out as pips for Ace-10, or as one large mark under a cap, helmet or
//     crown for Page / Knight / Queen / King.
// One card = ONE svg (one resvg decode). Reversed cards are the same drawing turned 180 degrees by the
// layout, exactly like a card that came out of the deck upside down.
// The name is drawn as glyph outlines (glyphs.ts, Newsreader 500) so the svg needs no font at all.
// 400x640 viewBox.
import { CARD_NAME_INDEX } from '@/lib/tarot/cardNameIndex'
import { plate, starPath, wave, type Inks } from './svg'
import type { Element } from '../tokens'
import { LABEL_GLYPHS, LABEL_UPM } from './tarotGlyphs'

export type Suit = 'wands' | 'cups' | 'swords' | 'pentacles'
export const SUITS: Suit[] = ['wands', 'cups', 'swords', 'pentacles']
/** Second-ink colour per suit on cream paper (the brand's element colours; swords = air -> metal grey). */
export const TAROT_SUIT_ELEMENT: Record<Suit, Element> = {
  wands: 'fire',
  cups: 'water',
  swords: 'metal',
  pentacles: 'earth',
}

export interface TarotInfo {
  id: number
  name: string
  arcana: 'major' | 'minor'
  suit: Suit | null
  /** minors: 1 = Ace … 10, 11 Page, 12 Knight, 13 Queen, 14 King. majors: null */
  rank: number | null
  /** Roman numeral shown at the top ('0' for The Fool, '' for Aces and court cards) */
  numeral: string
}

export const TAROT_COUNT = 78
const COURT = ['Page', 'Knight', 'Queen', 'King'] as const

export function roman(n: number): string {
  if (n === 0) return '0'
  const t: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ]
  let s = ''
  let k = n
  for (const [v, r] of t)
    while (k >= v) {
      s += r
      k -= v
    }
  return s
}

/** Card facts by deck id. Names come from the repo's own index, so they can never drift from the deck. */
export function tarotInfo(id: number): TarotInfo {
  if (!Number.isInteger(id) || id < 0 || id >= TAROT_COUNT)
    throw new Error(`tarot id out of range: ${id}`)
  const name = CARD_NAME_INDEX[id]?.name ?? ''
  if (id < 22) return { id, name, arcana: 'major', suit: null, rank: null, numeral: roman(id) }
  const suit = SUITS[Math.floor((id - 22) / 14)]
  const rank = ((id - 22) % 14) + 1
  return {
    id,
    name,
    arcana: 'minor',
    suit,
    rank,
    numeral: rank >= 2 && rank <= 10 ? roman(rank) : '',
  }
}

/** `tarot:<id>` or `tarot:<id>r` (reversed) -> { id, reversed }. null for anything else. */
export function parseTarotKey(key: string): { id: number; reversed: boolean } | null {
  const m = /^tarot:(\d{1,2})(r?)$/.exec(key)
  if (!m) return null
  const id = Number(m[1])
  return id < TAROT_COUNT ? { id, reversed: m[2] === 'r' } : null
}

// ---------------------------------------------------------------- tiny geometry helpers (card coordinates)

const f1 = (n: number) => (Math.round(n * 10) / 10).toString()
const P = (d: string, attrs = '') => `<path d="${d}"${attrs ? ' ' + attrs : ''}/>`
const C = (cx: number, cy: number, r: number, attrs = '') =>
  `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}"${attrs ? ' ' + attrs : ''}/>`
const SW = (w: number) => `stroke-width="${f1(w)}"`
const FILL = 'fill="currentColor" stroke="none"' // ink-coloured solid (C_INK, substituted after the bake)

/** Move + scale an absolute path (M L C Q Z only) from a unit drawing into card coordinates. */
function tx(d: string, cx: number, cy: number, s: number): string {
  return d.replace(/([MLCQZ])([^MLCQZ]*)/g, (_m, cmd: string, args: string) => {
    if (cmd === 'Z') return 'Z'
    const n = args
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number)
    const out: string[] = []
    for (let i = 0; i + 1 < n.length; i += 2)
      out.push(`${f1(cx + n[i] * s)} ${f1(cy + n[i + 1] * s)}`)
    return `${cmd}${out.join(' ')}`
  })
}

/** Smooth open/closed curve through points (Catmull-Rom -> cubic Bézier). */
function smooth(pts: Array<[number, number]>, closed = false): string {
  const n = pts.length
  const at = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))])
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`
  }
  return closed ? d + ' Z' : d
}

const sparkle = (cx: number, cy: number, r: number) => P(starPath(cx, cy, 4, r, r * 0.27), FILL)
const leaf = (x: number, y: number, len: number, ang: number, w = 0.36): string => {
  // a pointed leaf from (x,y) along angle `ang` (radians), width `w` of its length
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const nx = -uy
  const ny = ux
  const tip: [number, number] = [x + ux * len, y + uy * len]
  const m1: [number, number] = [
    x + ux * len * 0.45 + nx * len * w,
    y + uy * len * 0.45 + ny * len * w,
  ]
  const m2: [number, number] = [
    x + ux * len * 0.45 - nx * len * w,
    y + uy * len * 0.45 - ny * len * w,
  ]
  return `M${f1(x)} ${f1(y)} Q${f1(m1[0])} ${f1(m1[1])} ${f1(tip[0])} ${f1(tip[1])} Q${f1(m2[0])} ${f1(m2[1])} ${f1(x)} ${f1(y)} Z`
}

// ---------------------------------------------------------------- frame, numeral, name label

const W = 400
const H = 640
const LABEL_RULE_Y = 540
/** the motif area every drawing keeps to (inside the frame, between numeral and label) */
export const MOTIF = { x0: 66, x1: 334, y0: 112, y1: 524, cx: 200, cy: 318 }

/** Hand-drawn Roman numeral: plain pen strokes (I, V, X; an oval for the Fool's 0), centred on cx. */
function numeralStrokes(s: string, cx: number, top: number, h: number): string {
  if (!s) return sparkle(cx, top + h / 2, h * 0.42)
  const gw = (c: string) => (c === 'I' ? 0 : c === '0' ? h * 0.56 : h * 0.68)
  const gap = h * 0.34
  const total = Array.from(s).reduce((a, c, i) => a + gw(c) + (i ? gap : 0), 0)
  let x = cx - total / 2
  let d = ''
  Array.from(s).forEach((c, i) => {
    if (i) x += gap
    const w = gw(c)
    const b = top + h
    if (c === 'I') d += `M${f1(x)} ${f1(top)} L${f1(x)} ${f1(b)} `
    else if (c === 'V')
      d += `M${f1(x)} ${f1(top)} L${f1(x + w / 2)} ${f1(b)} L${f1(x + w)} ${f1(top)} `
    else if (c === 'X')
      d += `M${f1(x)} ${f1(top)} L${f1(x + w)} ${f1(b)} M${f1(x + w)} ${f1(top)} L${f1(x)} ${f1(b)} `
    else if (c === '0')
      d += `M${f1(x + w / 2)} ${f1(top)} C${f1(x + w * 1.08)} ${f1(top)} ${f1(x + w * 1.08)} ${f1(b)} ${f1(x + w / 2)} ${f1(b)} C${f1(x - w * 0.08)} ${f1(b)} ${f1(x - w * 0.08)} ${f1(top)} ${f1(x + w / 2)} ${f1(top)} Z `
    x += w
  })
  return P(d.trim(), SW(5))
}

/** The card name as glyph outlines, centred, fitted to maxW (shrinks long names). */
export function nameLabel(
  name: string,
  cx: number,
  baseline: number,
  maxSize: number,
  maxW: number,
  fill: string
): string {
  const track = -0.004 * LABEL_UPM
  let adv = 0
  for (const ch of name) adv += (LABEL_GLYPHS[ch]?.a ?? LABEL_UPM * 0.5) + track
  adv -= track
  const size = Math.min(maxSize, (maxW / adv) * LABEL_UPM)
  const s = size / LABEL_UPM
  let x = 0
  let paths = ''
  for (const ch of name) {
    const g = LABEL_GLYPHS[ch]
    if (g && g.d) paths += `<path transform="translate(${Math.round(x)} 0)" d="${g.d}"/>`
    x += (g?.a ?? LABEL_UPM * 0.5) + track
  }
  const left = cx - (adv * s) / 2
  return `<g transform="translate(${f1(left)} ${f1(baseline)}) scale(${s.toFixed(5)})" fill="${fill}" stroke="none">${paths}</g>`
}

interface Motif {
  accent: string
  ink: string
}

// ---------------------------------------------------------------- Major Arcana motifs (one each, no figures)

const MAJOR: Array<() => Motif> = [
  // 0 The Fool: a cliff edge, the dotted arc of a leap into open air, a sun coming up
  () => {
    const cliff =
      'M66 394 C100 388 130 384 160 376 L168 392 L154 414 L170 440 L158 468 L172 496 L162 524'
    return {
      accent: P(`${cliff} L66 524 Z`) + C(272, 196, 44),
      ink: [
        P(cliff),
        P('M84 390 L88 378 M100 388 L106 372 M120 384 L124 372', SW(5)),
        P('M96 430 L118 440 M84 470 L110 478 M120 500 L140 506', SW(4)),
        P('M158 366 Q236 186 318 352', 'stroke-dasharray="0.1 20" ' + SW(8)),
        C(272, 196, 44),
        ...Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2
          return P(
            `M${f1(272 + Math.cos(a) * 58)} ${f1(196 + Math.sin(a) * 58)} L${f1(272 + Math.cos(a) * 76)} ${f1(196 + Math.sin(a) * 76)}`,
            SW(5)
          )
        }),
        sparkle(118, 214, 14),
      ].join(''),
    }
  },
  // I The Magician: the lemniscate over a single upright wand, sparks around it
  () => {
    const pts: Array<[number, number]> = []
    for (let k = 0; k < 48; k++) {
      const t = (k / 48) * Math.PI * 2
      const den = 1 + Math.sin(t) ** 2
      pts.push([200 + (110 * Math.cos(t)) / den, 196 + (110 * Math.sin(t) * Math.cos(t)) / den])
    }
    const lem = smooth(pts, true)
    return {
      accent:
        P('M200 196 C174 160 108 160 108 196 C108 232 174 232 200 196 Z') +
        P('M200 196 C226 160 292 160 292 196 C292 232 226 232 200 196 Z') +
        P('M192 300 L208 300 L210 500 L190 500 Z'),
      ink: [
        P(lem),
        P('M192 300 L208 300 L210 500 L190 500 Z'),
        P('M186 300 L214 300', SW(6)),
        sparkle(200, 272, 16),
        sparkle(140, 330, 12),
        sparkle(262, 360, 12),
        sparkle(150, 440, 9),
        sparkle(254, 462, 9),
      ].join(''),
    }
  },
  // II The High Priestess: a crescent moon above a rolled scroll, still water below
  () => {
    const moon =
      'M226 140 C178 146 160 190 172 222 C184 252 222 266 250 252 C214 248 194 222 196 194 C198 168 210 150 226 140 Z'
    return {
      accent: P(moon) + P('M128 316 L262 316 L262 420 L128 420 Z'),
      ink: [
        P(moon),
        P('M128 316 L262 316 L262 420 L128 420 Z'),
        P(
          'M128 316 C120 316 116 322 116 330 L116 426 C116 432 122 436 130 436 L272 436 L272 332 C272 324 268 320 262 316',
          SW(6)
        ),
        P('M262 420 L272 436 M140 316 L140 420', SW(5)),
        P('M262 356 L280 356 L280 380 L262 380', SW(5)),
        P(wave(96, 304, 470, 44, 9), SW(6)),
        P(wave(118, 282, 504, 44, 9), SW(6)),
      ].join(''),
    }
  },
  // III The Empress: a sheaf of wheat tied at the middle
  () => {
    const stalks: string[] = []
    const heads: string[] = []
    const acc: string[] = []
    ;[-0.5, -0.25, 0, 0.25, 0.5].forEach((a, i) => {
      const bx = 200
      const by = 416
      const tx2 = bx + Math.sin(a) * 210
      const ty = by - Math.cos(a) * 210
      stalks.push(
        `M${f1(bx + Math.sin(a) * -80)} ${f1(by + Math.cos(a) * 92)} Q${f1(bx)} ${f1(by)} ${f1(tx2)} ${f1(ty)}`
      )
      for (let k = 0; k < 4; k++) {
        const t = 0.66 + k * 0.1
        const x = bx + Math.sin(a) * 210 * t
        const y = by - Math.cos(a) * 210 * t
        const g1 = leaf(x, y, 30, -Math.PI / 2 + a - 0.6, 0.3)
        const g2 = leaf(x, y, 30, -Math.PI / 2 + a + 0.6, 0.3)
        heads.push(P(g1) + P(g2))
        acc.push(P(g1) + P(g2))
      }
      if (i === 2) heads.push(P(leaf(tx2, ty + 4, 26, -Math.PI / 2, 0.3)))
    })
    return {
      accent: acc.join(''),
      ink: [
        P(stalks.join(' ')),
        ...heads,
        P('M174 404 C186 420 214 420 226 404 M176 418 C188 432 212 432 224 418', SW(6)),
      ].join(''),
    }
  },
  // IV The Emperor: a squared stone throne on two steps, an orb resting on the seat
  () => ({
    accent:
      P('M160 196 L240 196 L240 330 L160 330 Z') +
      P('M118 300 L150 300 L150 372 L118 372 Z') +
      P('M250 300 L282 300 L282 372 L250 372 Z'),
    ink: [
      P('M160 330 L160 196 L240 196 L240 330'),
      C(160, 184, 10),
      C(240, 184, 10),
      P('M118 372 L118 300 L150 300 L150 372 M250 372 L250 300 L282 300 L282 372', SW(6)),
      P('M108 330 L292 330 L292 372 L108 372 Z'),
      C(200, 304, 22),
      P('M200 282 L200 270 M193 276 L207 276', SW(4)),
      P('M128 372 L128 440 M272 372 L272 440', SW(7)),
      P('M100 440 L300 440 L300 462 L100 462 Z'),
      P('M80 462 L320 462 L320 486 L80 486 Z'),
    ].join(''),
  }),
  // V The Hierophant: one great key
  () => ({
    accent: C(200, 196, 50),
    ink: [
      C(200, 196, 50),
      C(200, 196, 18),
      P('M200 246 L200 486'),
      P('M200 420 L250 420 L250 446 L232 446 L232 462 L250 462 L250 486 L200 486'),
      P('M186 266 L214 266 M186 286 L214 286', SW(5)),
      sparkle(116, 152, 12),
      sparkle(284, 152, 12),
    ].join(''),
  }),
  // VI The Lovers: two rings joined, a small sun above them
  () => ({
    accent: P('M200 262 C226 284 226 348 200 370 C174 348 174 284 200 262 Z') + C(200, 168, 26),
    ink: [
      C(158, 316, 78),
      C(242, 316, 78),
      C(200, 168, 26),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        return P(
          `M${f1(200 + Math.cos(a) * 36)} ${f1(168 + Math.sin(a) * 36)} L${f1(200 + Math.cos(a) * 50)} ${f1(168 + Math.sin(a) * 50)}`,
          SW(5)
        )
      }),
    ].join(''),
  }),
  // VII The Chariot: a cart under a canopy of stars, wheels turning, moving forward
  () => ({
    accent: P('M120 300 C130 214 270 214 280 300 Z'),
    ink: [
      P('M120 300 C130 214 270 214 280 300 Z'),
      P('M124 300 L276 300 L266 384 L134 384 Z'),
      C(146, 420, 36),
      C(254, 420, 36),
      P('M146 388 L146 452 M114 420 L178 420 M254 388 L254 452 M222 420 L286 420', SW(5)),
      sparkle(168, 266, 10),
      sparkle(200, 248, 12),
      sparkle(232, 266, 10),
      P('M70 330 L104 330 M80 360 L110 360 M66 396 L100 396', SW(6)),
      P('M90 476 L320 476', SW(6)),
    ].join(''),
  }),
  // VIII Strength: a flower that has pushed up through a split stone
  () => {
    const petals = Array.from({ length: 5 }, (_, i) =>
      leaf(200, 206, 46, (i / 5) * Math.PI * 2 - Math.PI / 2, 0.42)
    )
    return {
      accent:
        petals.map((p) => P(p)).join('') +
        P(leaf(200, 330, 54, -2.5, 0.34)) +
        P(leaf(200, 300, 50, -0.7, 0.34)),
      ink: [
        ...petals.map((p) => P(p, SW(6))),
        C(200, 206, 10, FILL),
        P('M200 216 C196 280 204 340 200 410'),
        P(leaf(200, 330, 54, -2.5, 0.34), SW(6)),
        P(leaf(200, 300, 50, -0.7, 0.34), SW(6)),
        P('M96 410 L304 410 L318 500 L82 500 Z'),
        P('M200 410 L190 440 L208 468 L196 500', SW(6)),
        P('M118 456 L150 456 M246 444 L284 444', SW(5)),
      ].join(''),
    }
  },
  // IX The Hermit: a lantern held out in the dark, its light drawn as short rays
  () => ({
    accent: P('M200 300 C182 322 186 350 200 360 C214 350 218 322 200 300 Z'),
    ink: [
      P('M200 140 L200 196'),
      P('M184 196 C184 176 216 176 216 196'),
      P('M158 214 L242 214 L232 196 L168 196 Z'),
      P('M164 214 L150 392 L250 392 L236 214'),
      P('M150 392 L250 392 L240 414 L160 414 Z'),
      P('M200 300 C182 322 186 350 200 360 C214 350 218 322 200 300 Z'),
      P('M184 214 L180 392 M216 214 L220 392', SW(4)),
      ...[-2.6, -2.2, -0.9, -0.5, 0.5, 2.6, 0.9, 2.2].map((a) =>
        P(
          `M${f1(200 + Math.cos(a) * 118)} ${f1(320 + Math.sin(a) * 118)} L${f1(200 + Math.cos(a) * 146)} ${f1(320 + Math.sin(a) * 146)}`,
          SW(5)
        )
      ),
      sparkle(98, 470, 9),
      sparkle(300, 480, 9),
    ].join(''),
  }),
  // X Wheel of Fortune: an eight-spoked wheel
  () => ({
    accent: P(
      'M90 318 A110 110 0 1 1 310 318 A110 110 0 1 1 90 318 Z M110 318 A90 90 0 1 0 290 318 A90 90 0 1 0 110 318 Z',
      'fill-rule="evenodd"'
    ),
    ink: [
      C(200, 318, 110),
      C(200, 318, 90),
      C(200, 318, 20),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8
        return P(
          `M${f1(200 + Math.cos(a) * 20)} ${f1(318 + Math.sin(a) * 20)} L${f1(200 + Math.cos(a) * 90)} ${f1(318 + Math.sin(a) * 90)}`,
          SW(6)
        )
      }),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        return C(200 + Math.cos(a) * 100, 318 + Math.sin(a) * 100, 4.5, FILL)
      }),
      P('M200 186 L188 166 L212 166 Z', SW(5)),
    ].join(''),
  }),
  // XI Justice: a balance, level
  () => ({
    accent: P('M88 344 C100 376 160 376 172 344 Z') + P('M228 344 C240 376 300 376 312 344 Z'),
    ink: [
      P('M200 178 L200 476'),
      C(200, 172, 12),
      P('M112 220 L288 220'),
      P('M130 220 L88 344 M130 220 L172 344 M270 220 L228 344 M270 220 L312 344', SW(5)),
      P('M88 344 C100 376 160 376 172 344 Z'),
      P('M228 344 C240 376 300 376 312 344 Z'),
      P('M150 476 L250 476 L262 500 L138 500 Z'),
    ].join(''),
  }),
  // XII The Hanged Man, drawn as the pause: a drop gathering at a leaf tip, held, above still water
  () => {
    const arch = 'M70 214 C120 160 280 150 330 206'
    const drop =
      'M200 300 C214 322 218 338 212 348 C206 358 194 358 188 348 C182 338 186 322 200 300 Z'
    return {
      accent: P(drop) + P(leaf(200, 176, 96, Math.PI / 2, 0.24)),
      ink: [
        P(arch),
        P(leaf(112, 186, 40, -2.3, 0.34), SW(5)),
        P(leaf(150, 172, 40, -1.9, 0.34), SW(5)),
        P(leaf(252, 170, 40, -1.2, 0.34), SW(5)),
        P(leaf(292, 182, 40, -0.8, 0.34), SW(5)),
        P(leaf(200, 176, 96, Math.PI / 2, 0.24), SW(6)),
        P(drop),
        `<ellipse cx="200" cy="462" rx="112" ry="22" stroke-width="5"/>`,
        `<ellipse cx="200" cy="462" rx="70" ry="13" stroke-width="5"/>`,
        `<ellipse cx="200" cy="462" rx="30" ry="6" stroke-width="5"/>`,
        sparkle(104, 330, 9),
        sparkle(300, 380, 9),
      ].join(''),
    }
  },
  // XIII Death, drawn as change: a bare branch lets go of its last leaf; a sprout is already up below
  () => ({
    accent:
      P(leaf(226, 292, 70, 0.75, 0.36)) +
      P(leaf(200, 470, 52, -2.5, 0.36)) +
      P(leaf(200, 458, 52, -0.6, 0.36)),
    ink: [
      P('M60 158 C130 170 210 170 336 142'),
      P(
        'M128 166 C140 196 136 220 124 244 M136 196 L156 214 M214 166 C224 192 244 206 268 210 M282 154 C290 172 304 180 322 182 M92 164 C86 184 90 198 98 212',
        SW(6)
      ),
      P(leaf(226, 292, 70, 0.75, 0.36), SW(6)),
      P('M190 228 C200 244 208 258 212 272', 'stroke-dasharray="0.1 16" ' + SW(6)),
      P('M200 512 C196 490 204 470 200 444'),
      P(leaf(200, 470, 52, -2.5, 0.36), SW(5)),
      P(leaf(200, 458, 52, -0.6, 0.36), SW(5)),
      P('M90 514 L310 514', SW(6)),
      P('M120 524 L160 524 M236 524 L286 524', SW(4)),
    ].join(''),
  }),
  // XIV Temperance: water poured from one cup into another, nothing spilt
  () => ({
    accent:
      P('M96 238 L172 238 C170 274 154 290 134 290 C114 290 98 274 96 238 Z') +
      P('M228 384 L304 384 C302 420 286 436 266 436 C246 436 230 420 228 384 Z'),
    ink: [
      P('M92 226 L176 226 C176 276 158 300 134 300 C110 300 92 276 92 226 Z'),
      P('M134 300 L134 332 M112 336 L156 336'),
      P('M224 372 L308 372 C308 422 290 446 266 446 C242 446 224 422 224 372 Z'),
      P('M266 446 L266 478 M244 482 L288 482'),
      P('M174 232 C214 236 250 280 258 364', SW(6)),
      P('M168 246 C204 252 232 290 242 364', SW(4)),
      sparkle(300, 196, 12),
      sparkle(100, 430, 10),
    ].join(''),
  }),
  // XV The Devil, drawn as what holds us: a chain ending in a padlock that is already open
  () => ({
    accent: P('M146 352 L254 352 L254 456 L146 456 Z'),
    ink: [
      P('M140 142 L260 142', SW(8)),
      `<ellipse cx="200" cy="176" rx="17" ry="27"/>`,
      `<ellipse cx="200" cy="222" rx="6" ry="26"/>`,
      `<ellipse cx="200" cy="266" rx="17" ry="27"/>`,
      P('M172 352 L172 316 C172 270 228 270 228 316 L228 330'),
      P('M146 352 L254 352 L254 456 L146 456 Z'),
      C(200, 392, 11),
      P('M200 402 L200 428', SW(8)),
      sparkle(286, 300, 11),
      sparkle(110, 250, 9),
      P('M110 488 L290 488', SW(5)),
    ].join(''),
  }),
  // XVI The Tower: a stone tower, a lightning stroke at the top
  () => ({
    accent: P('M262 132 L226 214 L250 214 L214 300 L290 196 L264 196 L294 132 Z'),
    ink: [
      P('M156 512 L164 232 L236 232 L244 512'),
      P(
        'M152 232 L152 204 L170 204 L170 218 L190 218 L190 204 L210 204 L210 218 L230 218 L230 204 L248 204 L248 232 Z'
      ),
      P('M190 300 L190 274 C190 262 210 262 210 274 L210 300 Z'),
      P('M184 380 L184 356 C184 346 200 346 200 356 L200 380 Z'),
      P('M262 132 L226 214 L250 214 L214 300 L290 196 L264 196 L294 132 Z'),
      P('M168 300 L180 300 M220 330 L236 330 M170 430 L186 430 M214 460 L232 460', SW(4)),
      P('M100 512 L300 512', SW(6)),
      C(120, 250, 4, FILL),
      C(104, 300, 4, FILL),
      C(296, 330, 4, FILL),
    ].join(''),
  }),
  // XVII The Star: a great star, seven small ones, still water holding its light
  () => {
    const smalls = [
      [96, 146],
      [304, 146],
      [80, 252],
      [320, 252],
      [112, 344],
      [288, 344],
      [200, 390],
    ]
    const big = starPath(200, 244, 8, 88, 22, 56)
    return {
      accent: `<path d="${big}"/>`,
      ink: [
        `<path d="${big}"/>`,
        smalls.map(([x, y]) => sparkle(x, y, 15)).join(''),
        P('M178 426 L222 426 M188 456 L212 456 M194 486 L206 486', SW(6)),
        [444, 474, 504]
          .map(
            (y, i) =>
              P(wave(70 + (i % 2) * 12, 158, y, 44, 8), SW(6)) +
              P(wave(244 + (i % 2) * 12, 330, y, 44, 8), SW(6))
          )
          .join(''),
      ].join(''),
    }
  },
  // XVIII The Moon: a crescent with falling dew, a winding path down to the water
  () => {
    const moon =
      'M232 132 C176 136 146 184 156 230 C166 272 214 294 254 276 C208 270 182 236 186 200 C190 166 206 146 232 132 Z'
    const drops = [
      [134, 300],
      [178, 326],
      [226, 312],
      [268, 340],
      [150, 360],
    ]
      .map(([x, y]) =>
        P(
          `M${x} ${y - 14} C${x + 9} ${y} ${x + 8} ${y + 8} ${x} ${y + 8} C${x - 8} ${y + 8} ${x - 9} ${y} ${x} ${y - 14} Z`,
          FILL
        )
      )
      .join('')
    return {
      accent: P(moon),
      ink: [
        P(moon),
        drops,
        P('M200 400 C150 420 250 444 196 468 C150 486 238 498 212 516', SW(6)),
        P(wave(70, 330, 520, 52, 8), SW(5)),
        sparkle(300, 180, 10),
        sparkle(104, 170, 8),
      ].join(''),
    }
  },
  // XIX The Sun: a full sun, straight and wavy rays, over a low wall
  () => {
    const rays: string[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const x1 = 200 + Math.cos(a) * 92
      const y1 = 288 + Math.sin(a) * 92
      if (i % 2 === 0)
        rays.push(
          P(
            `M${f1(x1)} ${f1(y1)} L${f1(200 + Math.cos(a) * 140)} ${f1(288 + Math.sin(a) * 140)}`,
            SW(6)
          )
        )
      else {
        const pts: Array<[number, number]> = [0, 0.33, 0.66, 1].map((t, k) => {
          const r = 92 + t * 40
          const off = (k % 2 ? 1 : -1) * 0.06 * (k ? 1 : 0)
          return [200 + Math.cos(a + off) * r, 288 + Math.sin(a + off) * r]
        })
        rays.push(P(smooth(pts), SW(5)))
      }
    }
    return {
      accent: C(200, 288, 74),
      ink: [
        C(200, 288, 74),
        ...rays,
        P('M74 470 L326 470 L326 516 L74 516 Z'),
        P(
          'M74 493 L326 493 M116 470 L116 493 M174 470 L174 493 M232 470 L232 493 M290 470 L290 493 M146 493 L146 516 M204 493 L204 516 M262 493 L262 516',
          SW(4)
        ),
      ].join(''),
    }
  },
  // XX Judgement: a herald's horn held level, a pennant hanging from it, the call drawn as arcs
  () => ({
    accent: P('M244 236 L300 196 L300 300 Z') + P('M128 284 L228 284 L228 384 L178 360 L128 384 Z'),
    ink: [
      P('M76 242 L244 236 M76 266 L244 284'),
      P('M244 236 L300 196 L300 300 L244 284'),
      P('M70 238 L70 270', SW(8)),
      P('M128 284 L228 284 L228 384 L178 360 L128 384 Z'),
      P('M128 284 L128 262 M228 284 L228 262', SW(4)),
      P(starPath(178, 322, 5, 20, 8), SW(4)),
      P('M318 214 C336 232 336 264 318 282 M334 190 C364 222 364 274 334 306', SW(5)),
      P(wave(70, 330, 460, 60, 10), SW(5)),
      P(wave(96, 304, 494, 60, 10), SW(5)),
    ].join(''),
  }),
  // XXI The World: a laurel wreath around a small globe
  () => {
    const leaves: string[] = []
    for (let i = 0; i < 22; i++) {
      const t = (i / 22) * Math.PI * 2
      if (Math.abs(Math.sin(t)) > 0.985) continue // ribbon gaps at the top and bottom
      const x = 200 + Math.cos(t) * 104
      const y = 318 + Math.sin(t) * 156
      const tang = Math.atan2(Math.cos(t) * 156, -Math.sin(t) * 104)
      leaves.push(
        leaf(
          x,
          y,
          34,
          tang + (Math.cos(t) > 0 ? -0.5 : 0.5) + Math.PI * (Math.cos(t) > 0 ? 0 : 1),
          0.32
        )
      )
    }
    return {
      accent: leaves.map((l) => P(l)).join(''),
      ink: [
        `<ellipse cx="200" cy="318" rx="104" ry="156"/>`,
        ...leaves.map((l) => P(l, SW(5))),
        C(200, 318, 46),
        P(
          'M154 318 L246 318 M200 272 C176 298 176 338 200 364 M200 272 C224 298 224 338 200 364',
          SW(5)
        ),
        P('M178 160 L222 160 L210 172 L222 184 L178 184 L190 172 Z', SW(5)),
        P('M178 476 L222 476 L210 488 L222 500 L178 500 L190 488 Z', SW(5)),
      ].join(''),
    }
  },
]

// ---------------------------------------------------------------- suit marks (unit drawings, ~100 tall, centred)

interface Mark {
  accent: string
  ink: string
}
const SUIT_MARK: Record<Suit, Mark> = {
  wands: {
    accent:
      'M-9 -44 Q0 -54 9 -44 L10 46 Q0 51 -10 46 Z|M-8 -16 C-18 -34 -36 -36 -42 -26 C-32 -14 -18 -12 -8 -16 Z|M9 8 C19 -10 37 -12 43 -2 C33 10 19 12 9 8 Z',
    ink: 'M-9 -44 Q0 -54 9 -44 L10 46 Q0 51 -10 46 Z|M-8 -16 C-18 -34 -36 -36 -42 -26 C-32 -14 -18 -12 -8 -16 Z|M9 8 C19 -10 37 -12 43 -2 C33 10 19 12 9 8 Z',
  },
  cups: {
    accent:
      'M-30 -42 L30 -42 C30 -10 18 6 0 8 C-18 6 -30 -10 -30 -42 Z|M-22 46 C-16 34 16 34 22 46 Z',
    ink: 'M-30 -42 L30 -42 C30 -10 18 6 0 8 C-18 6 -30 -10 -30 -42 Z|M0 8 L0 36|M-22 46 C-16 34 16 34 22 46 Z|M-22 -30 L22 -30',
  },
  swords: {
    accent: 'M0 -52 L10 -38 L10 20 L-10 20 L-10 -38 Z',
    ink: 'M0 -52 L10 -38 L10 20 L-10 20 L-10 -38 Z|M-30 18 Q-30 28 -20 28 L20 28 Q30 28 30 18|M-5 28 L-5 42 L5 42 L5 28|M0 -34 L0 12',
  },
  pentacles: { accent: 'CIRCLE', ink: 'CIRCLE' },
}

/** One suit mark at (cx, cy), `s` = scale of the ~100-unit unit drawing. */
function suitMark(suit: Suit, cx: number, cy: number, s: number): Mark {
  const sw = Math.max(4, Math.min(8, 7 * Math.sqrt(s)))
  if (suit === 'pentacles') {
    const star = starPath(cx, cy, 5, 30 * s, 12 * s)
    return {
      accent: C(cx, cy, 44 * s),
      ink: C(cx, cy, 44 * s, SW(sw)) + P(star, SW(Math.max(3.5, sw * 0.75))),
    }
  }
  const m = SUIT_MARK[suit]
  const acc = m.accent
    .split('|')
    .map((d) => P(tx(d, cx, cy, s)))
    .join('')
  const ink = m.ink
    .split('|')
    .map((d, i) =>
      P(tx(d, cx, cy, s), SW(suit === 'swords' && i === 3 ? Math.max(3, sw * 0.5) : sw))
    )
    .join('')
  const pommel = suit === 'swords' ? C(cx, cy + 47 * s, 5 * s, SW(Math.max(3, sw * 0.7))) : ''
  return { accent: acc, ink: ink + pommel }
}

/** Pip positions (card coordinates) and scale for Ace-10. */
const L = 132
const R = 268
const M = 200
const PIPS: Record<number, { s: number; at: Array<[number, number]> }> = {
  1: { s: 2.5, at: [[M, 318]] },
  2: {
    s: 1.05,
    at: [
      [M, 206],
      [M, 432],
    ],
  },
  3: {
    s: 0.95,
    at: [
      [M, 184],
      [M, 318],
      [M, 452],
    ],
  },
  4: {
    s: 1.0,
    at: [
      [L, 216],
      [R, 216],
      [L, 422],
      [R, 422],
    ],
  },
  5: {
    s: 0.9,
    at: [
      [L, 194],
      [R, 194],
      [M, 318],
      [L, 444],
      [R, 444],
    ],
  },
  6: {
    s: 0.86,
    at: [
      [L, 182],
      [R, 182],
      [L, 318],
      [R, 318],
      [L, 454],
      [R, 454],
    ],
  },
  7: {
    s: 0.8,
    at: [
      [L, 182],
      [R, 182],
      [M, 250],
      [L, 318],
      [R, 318],
      [L, 454],
      [R, 454],
    ],
  },
  8: {
    s: 0.8,
    at: [
      [L, 182],
      [R, 182],
      [M, 250],
      [L, 318],
      [R, 318],
      [M, 386],
      [L, 454],
      [R, 454],
    ],
  },
  9: {
    s: 0.72,
    at: [
      [L, 168],
      [R, 168],
      [L, 268],
      [R, 268],
      [M, 318],
      [L, 368],
      [R, 368],
      [L, 468],
      [R, 468],
    ],
  },
  10: {
    s: 0.72,
    at: [
      [L, 168],
      [R, 168],
      [M, 218],
      [L, 268],
      [R, 268],
      [L, 368],
      [R, 368],
      [M, 418],
      [L, 468],
      [R, 468],
    ],
  },
}

/** Headpieces for the court cards, drawn above the suit mark (unit drawings centred at 0,0). */
const HEADPIECE: Record<'Page' | 'Knight' | 'Queen' | 'King', Mark> = {
  // a soft cap with a feather
  Page: {
    accent: 'M-44 10 C-44 -26 44 -26 44 10 Z',
    ink: 'M-44 10 C-44 -26 44 -26 44 10 Z|M-48 10 L48 10 L48 22 L-48 22 Z|M30 -12 C44 -38 66 -48 78 -44 C70 -30 52 -16 30 -12 Z|M36 -18 L70 -42',
  },
  // a rounded helmet with a visor slit and a plume
  Knight: {
    accent: 'M-38 24 L-38 -10 C-38 -46 38 -46 38 -10 L38 24 Z',
    ink: 'M-38 24 L-38 -10 C-38 -46 38 -46 38 -10 L38 24 Z|M-28 -2 L28 -2|M-20 10 L20 10|M0 -38 C6 -62 30 -72 52 -62 C36 -58 18 -50 8 -36',
  },
  // a crown of five points with round tips
  Queen: {
    accent: 'M-46 20 L-46 -14 L-24 4 L0 -24 L24 4 L46 -14 L46 20 Z',
    ink: 'M-46 20 L-46 -14 L-24 4 L0 -24 L24 4 L46 -14 L46 20 Z|M-46 8 L46 8',
  },
  // a taller crown with three points and a small cross
  King: {
    accent: 'M-48 22 L-48 -22 L-24 -4 L0 -40 L24 -4 L48 -22 L48 22 Z',
    ink: 'M-48 22 L-48 -22 L-24 -4 L0 -40 L24 -4 L48 -22 L48 22 Z|M-48 8 L48 8|M0 -40 L0 -60|M-9 -52 L9 -52',
  },
}

function courtMotif(suit: Suit, rank: number): Motif {
  const who = COURT[rank - 11]
  const s = 1.85
  const markY = 372
  const mark = suitMark(suit, M, markY, s)
  const hp = HEADPIECE[who]
  const hy = 196
  const hs = 1.35
  const tips =
    who === 'Queen'
      ? [
          C(M - 46 * hs, hy - 20 * hs, 6),
          C(M, hy - 30 * hs, 6),
          C(M + 46 * hs, hy - 20 * hs, 6),
        ].join('')
      : who === 'King'
        ? [
            C(M - 48 * hs, hy - 28 * hs, 5.5),
            C(M + 48 * hs, hy - 28 * hs, 5.5),
            C(M - 22 * hs, hy + 14 * hs, 4, FILL),
            C(M + 22 * hs, hy + 14 * hs, 4, FILL),
            C(M, hy + 14 * hs, 4, FILL),
          ].join('')
        : ''
  return {
    accent:
      mark.accent +
      hp.accent
        .split('|')
        .map((d) => P(tx(d, M, hy, hs)))
        .join(''),
    ink:
      mark.ink +
      hp.ink
        .split('|')
        .map((d) => P(tx(d, M, hy, hs), SW(6)))
        .join('') +
      tips,
  }
}

/** Slim marks (staff, blade) can be drawn larger than round ones in the same pip grid. */
const PIP_K: Record<Suit, number> = { wands: 1.2, swords: 1.25, cups: 1.1, pentacles: 1 }

function pipMotif(suit: Suit, rank: number): Motif {
  const p = PIPS[rank]
  // 7-10 put a pip in the middle column between two rows: keep those close to the base size
  const k = rank === 1 ? 1 : rank <= 6 ? PIP_K[suit] : Math.min(PIP_K[suit], 1.08)
  // a tall staff/blade (about 124 units with its pommel at 1.2) must still clear its neighbour in the column
  const cap =
    { 2: 1.5, 3: 1.04, 4: 1.3, 5: 1.1, 6: 1.04, 7: 0.9, 8: 0.9, 9: 0.84, 10: 0.84 }[rank] ?? 2.5
  const marks = p.at.map(([x, y]) => suitMark(suit, x, y, Math.min(p.s * k, cap)))
  return { accent: marks.map((m) => m.accent).join(''), ink: marks.map((m) => m.ink).join('') }
}

// ---------------------------------------------------------------- the card

/**
 * One card face, 400x640. `inks.accent` is the second ink (the layout picks it per page tone; for minors on
 * cream paper use TAROT_SUIT_ELEMENT), `cardFill` the card stock. Deterministic: same id + inks = same bytes.
 */
export function tarotSvg(id: number, inks: Inks, cardFill: string): string {
  const info = tarotInfo(id)
  const motif =
    info.arcana === 'major'
      ? MAJOR[id]()
      : (info.rank as number) >= 11
        ? courtMotif(info.suit as Suit, info.rank as number)
        : pipMotif(info.suit as Suit, info.rank as number)
  const svg = plate({
    w: W,
    h: H,
    accent: motif.accent,
    ink: [
      `<rect x="16" y="16" width="368" height="608" rx="24"/>`,
      `<rect x="40" y="40" width="320" height="560" rx="12" stroke-width="5"/>`,
      numeralStrokes(info.numeral, 200, 62, 30),
      P(`M40 ${LABEL_RULE_Y} L360 ${LABEL_RULE_Y}`, SW(4)),
      motif.ink,
    ].join(''),
    inks,
    stroke: 7,
    seed: 100 + id,
    wobble: 3,
  })
  const label = nameLabel(info.name, 200, 582, 36, 290, inks.ink)
  // the card stock goes UNDER the off-register accent plate (inside the ink layer it would hide it)
  return svg
    .replace(
      /^(<svg[^>]*>)/,
      `$1<rect x="16" y="16" width="368" height="608" rx="24" fill="${cardFill}"/>`
    )
    .split('currentColor')
    .join(inks.ink)
    .replace(/<\/svg>$/, `${label}</svg>`)
}
