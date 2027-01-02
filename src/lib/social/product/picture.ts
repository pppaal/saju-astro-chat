// src/lib/social/product/picture.ts
//
// Draws the example card with the pen of our comics: the animal of the birth year holds up what our page calculated.
// Everything that is drawn stands in the card (types.ts); nothing is calculated here and nothing is cut off.
// Called by src/lib/social/toon/pipeline/picture.ts for the public picture route. Must not import the chart engine.

import { logger } from '@/lib/logger'
import { ART } from '../toon/art'
import { hand } from '../toon/art/arms'
import {
  INK,
  PAPER,
  RED,
  WHITE,
  at,
  chain,
  fill,
  line,
  oval,
  roundRect,
  shape,
  union,
} from '../toon/art/kit'
import { GROUND, drawPlace } from '../toon/art/places'
import {
  drawBody,
  drawHead,
  faceOval,
  figure,
  headBox,
  spot,
  type Figure,
} from '../toon/stage/actors'
import { fillCards } from '../toon/stage/cards'
import { FIELD, bottom, dice, right } from '../toon/stage/geometry'
import { SITE } from '../toon/stage/pages'
import { poster } from '../toon/stage/poster'
import { printPicture } from '../toon/stage/raster'
import { cardScene } from '../toon/stage/scenes'
import { block, breaks, cleanText, letters, textWidth, type Block } from '../toon/stage/text'
import type { Box, ToonGround } from '../toon/types'
import type { ProductActor, ProductArt, ProductCard } from './types'

/** The word that must stand in every picture. */
export const EXAMPLE = 'EXAMPLE'

const FULL: Box = { x: 18, y: 18, w: FIELD.w - 36, h: FIELD.h - 18 - 54 }
const FRAME = 11
const GREEN = '#8fa878'
const GREY = '#c9bfa8'

interface Ink {
  ink: string
  letters: string
}
const NOTHING: Ink = { ink: '', letters: '' }
const join = (...parts: Ink[]): Ink => ({
  ink: parts.map((p) => p.ink).join(''),
  letters: parts.map((p) => p.letters).join(''),
})

/* ------------------------------------------------------------------ the sentences */

const PAD = 20
const LINE_GAP = 11

/** The sentences on a strip of paper at the lower edge. */
function sentences(
  lines: readonly string[]
): Ink & { top: number; said: string[]; problems: string[] } {
  const w = FULL.w - 2 * PAD - 24
  const problems: string[] = []
  const at = (size: number, rows: number): Block[] =>
    lines.flatMap((raw) => {
      const all = breaks('talk', cleanText('talk', raw).text, rows)
      const ok = all.find((r) => Math.max(...r.map((l) => textWidth('talk', l, size))) <= w)
      return ok ? [block('talk', ok, size)] : []
    })
  let blocks: Block[] = []
  // one row each if the letters stay large enough, else two
  for (const [size, rows] of [
    [38, 1],
    [36, 1],
    [34, 1],
    [32, 1],
    [34, 2],
    [32, 2],
    [30, 2],
  ]) {
    blocks = at(size, rows)
    if (blocks.length === lines.length) break
  }
  if (blocks.length < lines.length) problems.push('a sentence is too long')
  if (lines.some((l) => cleanText('talk', l).lost.length)) {
    problems.push('a letter the font does not have')
  }
  const high = blocks.reduce((sum, b) => sum + b.h, 0) + LINE_GAP * (blocks.length - 1)
  // the strip of tape with the word "Example" hangs over its lower edge
  const top = bottom(FULL) - high - 2 * PAD - 34
  let y = top + PAD + 2
  let text = ''
  for (const b of blocks) {
    text += letters(b, FIELD.w / 2, y)
    y += b.h + LINE_GAP
  }
  return {
    ink:
      fill(roundRect(FULL.x, top, FULL.w, bottom(FULL) - top, 0), WHITE) +
      line(`M${FULL.x} ${top}H${right(FULL)}`, INK, 9),
    letters: text,
    top,
    said: blocks.map((b) => b.lines.join(' ')),
    problems,
  }
}

/** The strip of tape on the frame: this is an example, and for which birthday. */
function tape(who: string): Ink & { said: string[]; problems: string[] } {
  const { text: small, lost } = cleanText('talk', who)
  let size = 44
  const wide = (s: number): number =>
    textWidth('shout', EXAMPLE, s) + 18 + textWidth('talk', small, s * 0.72) + 40
  while (size > 26 && wide(size) > FULL.w - 30) size -= 1
  const w = wide(size)
  const b: Box = { x: (FIELD.w - w) / 2, y: bottom(FULL) - 42, w, h: 58 }
  const a = block('shout', [EXAMPLE], size)
  const s = block('talk', [small], Math.round(size * 0.72))
  const y = b.y + (b.h - a.h) / 2
  const d = `M${b.x} ${b.y + 3}L${right(b)} ${b.y - 3}L${right(b) - 6} ${bottom(b) + 1}L${b.x + 6} ${bottom(b) - 1}Z`
  return {
    ink: fill(d, RED) + line(d, INK, 7),
    letters:
      letters(a, b.x + 20, y, { align: 'left', fill: PAPER }) +
      letters(s, right(b) - 20, y + a.h - size * 0.72 * 0.67, { align: 'right', fill: PAPER }),
    said: [...a.lines, ...s.lines],
    problems: [
      ...(w > FULL.w - 30 ? ['the name is too long'] : []),
      ...(lost.length ? ['a letter the font does not have'] : []),
    ],
  }
}

/* ------------------------------------------------------------------ the sheet */

/** A sheet of paper, drawn around its own middle. */
const sheet = (b: Box): string => shape(roundRect(b.x, b.y, b.w, b.h, 14), WHITE, 10)

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

type Side = 'left' | 'right'

type Month = Extract<ProductArt, { kind: 'month' }>

const monthRows = (a: Month): number => Math.ceil((a.firstDow + a.marks.length) / 7)
const MONTH_HEAD = 74
const DOW_HIGH = 30
const ROW = 72
const monthHigh = (a: Month): number => MONTH_HEAD + DOW_HIGH + 18 + monthRows(a) * ROW
const SIDE = 438

/** `hand`: the side where a hand lies on the edge; nothing is written under it. */
function monthSheet(a: Month, b: Box, hand: Side): Ink {
  const col = (b.w - 64) / 7
  const x0 = b.x + (hand === 'left' ? 50 : 14)
  const y0 = b.y + MONTH_HEAD + DOW_HIGH + 6
  const row = (b.h - MONTH_HEAD - DOW_HIGH - 18) / monthRows(a)
  let ink = sheet(b)
  let text = ''
  // the head of the sheet, like a page torn from a wall calendar
  ink +=
    fill(
      `M${b.x + 5} ${b.y + MONTH_HEAD}V${b.y + 14}q0 -9 9 -9H${right(b) - 14}q9 0 9 9V${b.y + MONTH_HEAD}Z`,
      RED
    ) + line(`M${b.x} ${b.y + MONTH_HEAD}H${right(b)}`, INK, 7)
  text += letters(block('shout', [a.name.toUpperCase()], 58), b.x + b.w / 2, b.y + 17, {
    fill: PAPER,
  })
  DOW.forEach((d, i) => {
    text += letters(block('talk', [d], 24), x0 + col * (i + 0.5), b.y + MONTH_HEAD + 14)
  })
  a.marks.forEach((m, i) => {
    const at7 = a.firstDow + i
    const cx = x0 + col * ((at7 % 7) + 0.5)
    const cy = y0 + row * (Math.floor(at7 / 7) + 0.5)
    const r = Math.min(row, col) * 0.45
    if (m === 'g') ink += oval(cx, cy, r, GREEN, 5)
    if (m === 'e') {
      // a day to take it easy: crossed by one slow stroke
      ink += oval(cx, cy, r, GREY, 0)
    }
    if (m === 'b') ink += burst(cx, cy, r * 1.5)
    const n = block('shout', [String(i + 1)], m === 'b' ? 44 : 34)
    text += letters(n, cx, cy - n.h / 2, {
      fill: m === 'b' ? PAPER : INK,
      ...(m === 'b' ? { edge: { color: INK, width: 5 } } : {}),
    })
  })
  return { ink, letters: text }
}

/** A star with many points, like a shout. */
function burst(x: number, y: number, r: number): string {
  let d = ''
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12 - Math.PI / 2
    const k = i % 2 ? r * 0.72 : r
    d += `${i ? 'L' : 'M'}${(x + k * Math.cos(a)).toFixed(1)} ${(y + k * Math.sin(a)).toFixed(1)}`
  }
  return shape(`${d}Z`, RED, 7)
}

type Year = Extract<ProductArt, { kind: 'year' }>
type YearWeek = Year['weeks'][number]

function yearSheet(a: Year, b: Box, hand: Side): Ink {
  const cols = 3
  const col = (b.w - 64) / cols
  const row = (b.h - 30) / (12 / cols)
  let ink = sheet(b)
  let text = ''
  for (let i = 0; i < 12; i++) {
    const x = b.x + (hand === 'left' ? 50 : 14) + col * (i % cols)
    const y = b.y + 15 + row * Math.floor(i / cols)
    const box: Box = { x: x + 9, y: y + 43, w: col - 18, h: row - 55 }
    ink += shape(roundRect(box.x, box.y, box.w, box.h, 8), PAPER, 0)
    for (const w of a.weeks.filter((v) => !v.lit)) ink += part(w, i, box, '#6f665a')
    for (const w of a.weeks.filter((v) => v.lit)) ink += part(w, i, box, RED)
    ink += `<path d="${roundRect(box.x, box.y, box.w, box.h, 8)}" fill="none" stroke="${INK}" stroke-width="6"/>`
    const lit = a.weeks.some((w) => w.lit && w.from < i + 1 && w.to > i)
    const share = (list: readonly YearWeek[]): number =>
      list.reduce((sum, w) => sum + Math.max(0, Math.min(1, w.to - i) - Math.max(0, w.from - i)), 0)
    const say =
      share(a.weeks.filter((w) => w.lit)) > 0.5
        ? a.word.toUpperCase()
        : share(a.weeks.filter((w) => !w.lit)) > 0.5
          ? '?'
          : ''
    if (say) {
      let size = 44
      while (size > 20 && textWidth('shout', say, size) > box.w - 12) size -= 1
      const t = block('shout', [say], size)
      // weeks that start in the middle of the month colour half the box: the edge keeps the word readable on both halves
      text += letters(t, box.x + box.w / 2, box.y + (box.h - t.h) / 2, {
        fill: PAPER,
        edge: { color: say === '?' ? '#6f665a' : RED, width: 0.3 },
      })
    }
    text += letters(
      block('shout', [MON[(a.first + i) % 12].toUpperCase()], 36),
      x + col / 2,
      y + 8,
      { fill: lit ? RED : INK }
    )
  }
  return { ink, letters: text }
}
function part(w: { from: number; to: number }, month: number, box: Box, color: string): string {
  const from = Math.max(0, w.from - month)
  const to = Math.min(1, w.to - month)
  if (to <= from) return ''
  return fill(roundRect(box.x + from * box.w, box.y, (to - from) * box.w, box.h, 0), color)
}

type Couple = Extract<ProductArt, { kind: 'couple' }>

const COUPLE_HIGH = 210
/** Room above the first row for the two hands that hold the sheet. */
const HANDS_HIGH = 52

/** The score is the big word above; the sheet shows what is behind it. */
function coupleSheet(a: Couple, b: Box): Ink {
  let ink = sheet(b)
  let text = ''
  const names = 176
  const x = b.x + 24 + names
  const w = right(b) - 84 - x
  const row = (b.h - HANDS_HIGH - 12) / a.bars.length
  a.bars.forEach((bar, i) => {
    const y = b.y + HANDS_HIGH + row * i
    const high = row - 16
    const rough = bar.score < 60
    ink +=
      shape(roundRect(x, y, w, high, 8), PAPER, 0) +
      fill(roundRect(x, y, (w * bar.score) / 100, high, 8), rough ? INK : RED) +
      `<path d="${roundRect(x, y, w, high, 8)}" fill="none" stroke="${INK}" stroke-width="6"/>`
    const name = block('talk', [bar.label], 34)
    const score = block('shout', [String(bar.score)], 40)
    text +=
      letters(name, x - 14, y + (high - name.h) / 2, { align: 'right' }) +
      letters(score, right(b) - 22, y + (high - score.h) / 2, { align: 'right' })
  })
  return { ink, letters: text }
}

/* ------------------------------------------------------------------ who holds it */

/** The head as large as the room allows, its lower edge on the lower edge of the room. */
function holder(actor: ProductActor, room: Box, most: number, face: 1 | -1 = 1): Figure {
  const h = ART[actor.who].headBox
  const s = Math.min(most, room.h / h.h, room.w / h.w)
  const f = figure({ who: actor.who, face: actor.face }, 0, 0, s, face)
  const b = headBox(f)
  f.x = room.x + room.w / 2 - (b.x + b.w / 2)
  f.y = bottom(room) - bottom(b)
  return f
}

/** A hand over the edge of the sheet. */
const grip = (f: Figure, x: number, y: number, turn: number, flip: 1 | -1): string =>
  at(x, y, Math.max(1, Math.min(1.15, f.s)), () => hand(f.art.hand, 'grip', f.art.skin), turn, flip)

/** The arm in front of the body that holds the sheet by its side. */
function arm(f: Figure, x: number, y: number): string {
  const side = x < f.x ? -1 : 1
  const [sx, sy] = f.art.shoulder
  const a = spot(f, side * (sx - 10), sy + 16)
  const s = f.s
  const dark = f.art.sleeve === INK || f.art.sleeve.toLowerCase() === '#23303a'
  return (
    union(
      chain(
        [
          [a[0], a[1], 31 * s],
          [(a[0] + x) / 2 + side * 6 * s, Math.max(a[1], y) + 66 * s, 27 * s],
          [x - side * 4 * s, y + 40 * s, 20 * s],
        ],
        true,
        5
      ),
      f.art.sleeve,
      8,
      dark ? 5 : 0
    ) + at(x, y, s * 1.12, () => hand(f.art.hand, 'grip', f.art.skin), 0, side === -1 ? 1 : -1)
  )
}

/* ------------------------------------------------------------------ the page */

const GROUNDS: Record<ProductCard['product'], ToonGround> = {
  calendar: 'yellow',
  year: 'blue',
  couple: 'pink',
  card: 'night',
}

export interface ProductPage {
  drawn: string
  letters: string
  /** Title, sentences and the strip of tape, as they stand in the picture. */
  said: string[]
  problems: string[]
}

/** Everything of one card as SVG. Pure and quick. */
export function productPage(card: ProductCard): ProductPage {
  const ground = card.ground ?? GROUNDS[card.product]
  const actors = card.actors ?? []
  const words = sentences(card.lines)
  const art = card.art
  const roll = dice(`${card.title}|${card.who}`)
  const top = poster(
    card.title,
    { x: FULL.x + 14, y: FULL.y + 18, w: FULL.w - 28, h: art?.kind === 'couple' ? 240 : 300 },
    { ground, turn: -2.5, max: 190, min: 66 }
  )
  const from = bottom(top.box) + 4
  let scene: Ink = NOTHING
  if (art?.kind === 'card') {
    const full: Box = { ...FULL, h: words.top - FULL.y }
    const s = cardScene(
      {
        ground,
        place: 'rays',
        card: art.card,
        reversed: art.reversed,
        actor: actors[0],
        lines: [],
      },
      {
        full,
        area: { ...full, y: from, h: words.top - from },
        roll,
        mood: () => 'calm',
        names: new Set(),
      }
    )
    scene = { ink: s.ink, letters: s.letters }
  } else {
    const room: Box = { x: FULL.x, y: from, w: FULL.w, h: words.top - from }
    // the sheet on one side, the person as large as possible on the other
    const left = roll() < 0.5
    const draw = (b: Box): Ink =>
      art?.kind === 'month'
        ? monthSheet(art, b, left ? 'right' : 'left')
        : art?.kind === 'year'
          ? yearSheet(art, b, left ? 'right' : 'left')
          : art?.kind === 'couple'
            ? coupleSheet(art, b)
            : NOTHING
    let figures: Figure[]
    let looks: Array<readonly [number, number]>
    let paper: Ink
    let front: string
    if (art?.kind === 'couple') {
      const b: Box = { x: 58, y: bottom(room) - COUPLE_HIGH - 16, w: FIELD.w - 116, h: COUPLE_HIGH }
      figures = actors.map((a, i) =>
        holder(a, { x: i ? 408 : 32, y: from, w: 360, h: b.y + 58 - from }, 1.7, i ? -1 : 1)
      )
      looks = figures.map((_, i) => [i ? -0.7 : 0.7, 0.15] as const)
      paper = draw(b)
      front = figures
        .map((f, i) => grip(f, i ? right(b) - 50 : b.x + 50, b.y - 12, 0, i ? -1 : 1))
        .join('')
    } else {
      const high = Math.min(room.h - 30, art?.kind === 'month' ? monthHigh(art) : 540)
      const b: Box = {
        x: left ? 40 : FIELD.w - 40 - SIDE,
        y: bottom(room) - high - 18,
        w: SIDE,
        h: high,
      }
      const side: Box = {
        x: left ? right(b) - 24 : FULL.x - 14,
        y: from,
        w: FULL.w - SIDE + 16,
        h: room.h - 120,
      }
      figures = actors.slice(0, 1).map((a) => holder(a, side, 1.9, left ? 1 : -1))
      looks = figures.map(() => [left ? -0.75 : 0.75, 0.1] as const)
      const turn = left ? -2.5 : 2.5
      const spin = `<g transform="rotate(${turn} ${b.x + b.w / 2} ${b.y + b.h / 2})">`
      const d = draw(b)
      paper = { ink: `${spin}${d.ink}</g>`, letters: `${spin}${d.letters}</g>` }
      front = figures.map((f) => arm(f, left ? right(b) + 6 : b.x - 6, bottom(b) - 110)).join('')
    }
    const face = figures[0] ? faceOval(figures[0]) : { x: FIELD.w / 2, y: 420 }
    const back = drawPlace('rays', {
      ground,
      focus: [figures.length === 2 ? FIELD.w / 2 : face.x, face.y],
      roll,
    })
    scene = {
      ink:
        fill(roundRect(FULL.x, FULL.y, FULL.w, FULL.h, 0), GROUND[ground]) +
        back.back +
        figures.map(drawBody).join('') +
        (art?.kind === 'couple' ? '' : paper.ink) +
        figures.map((f, i) => drawHead(f, looks[i])).join('') +
        (art?.kind === 'couple' ? paper.ink : '') +
        front,
      letters: paper.letters,
    }
  }
  const label = tape(card.who)
  const all = join(scene, words)
  const mask = fill(
    `M-20 -20H820V1020H-20ZM${FULL.x} ${FULL.y}V${bottom(FULL)}H${right(FULL)}V${FULL.y}Z`,
    WHITE
  )
  const frame = `<path d="${roundRect(FULL.x, FULL.y, FULL.w, FULL.h, 5)}" fill="none" stroke="${INK}" stroke-width="${FRAME}" stroke-linejoin="round"/>`
  const defs = [...new Set(actors.map((a) => a.who))].map((w) => ART[w].defs ?? '').join('')
  return {
    drawn: (defs ? `<defs>${defs}</defs>` : '') + all.ink + mask + frame + label.ink,
    letters:
      top.svg +
      all.letters +
      label.letters +
      letters(block('talk', [SITE], 30), FIELD.w / 2, bottom(FULL) + 24, { fill: INK }),
    said: [card.title, ...words.said, ...label.said],
    problems: [...top.problems, ...words.problems, ...label.problems],
  }
}

/** JPEG, 1080 x 1350. null: the card cannot be drawn. */
export async function productPictureJpeg(card: ProductCard): Promise<Buffer | null> {
  try {
    const page = productPage(card)
    return await printPicture({ drawn: await fillCards(page.drawn), letters: page.letters }, 'jpg')
  } catch (error) {
    logger.error('[social] example card cannot be drawn', {
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}
