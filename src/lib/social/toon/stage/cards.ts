// src/lib/social/toon/stage/cards.ts
//
// Tarot cards in the comics. The finished ink deck of the site is used (public/images/tarot/ink-v1); while a
// file cannot be read, a drawn card with its person or a star takes its place, so a picture is always complete.
// Scenes only leave a mark where a card belongs; `fillCards` puts the pictures in when the panel is printed.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { logger } from '@/lib/logger'
import { cardPicture, INK_BACK } from '@/lib/tarot/cardPicture'
import { ART } from '../art'
import { INK, PAPER, RED, SAND, at, dot, fill, line, roundRect, shape } from '../art/kit'
import type { Box, ToonWho } from '../types'
import { block, letters } from './text'

export const CARD_NAMES: readonly string[] = [
  'The Fool',
  'The Magician',
  'The High Priestess',
  'The Empress',
  'The Emperor',
  'The Hierophant',
  'The Lovers',
  'The Chariot',
  'Strength',
  'The Hermit',
  'Wheel of Fortune',
  'Justice',
  'The Hanged Man',
  'Death',
  'Temperance',
  'The Devil',
  'The Tower',
  'The Star',
  'The Moon',
  'The Sun',
  'Judgement',
  'The World',
]

/** Whose card it is, for the drawn card. */
const PERSON: Partial<Record<number, ToonWho>> = {
  0: 'fool',
  2: 'priestess',
  3: 'empress',
  9: 'hermit',
  12: 'hanged',
  13: 'death',
  15: 'devil',
  16: 'tower',
  18: 'moon',
  19: 'sun',
}

/** Width to height of a card. */
export const CARD_RATIO = 0.6

export const BACK = -1

/** A card lying with its middle at (x, y). The picture itself follows at print time. */
export function cardAt(
  card: number,
  x: number,
  y: number,
  h: number,
  turn = 0,
  reversed = false
): string {
  const w = h * CARD_RATIO
  const r = w * 0.055
  return at(
    x,
    y,
    1,
    () => {
      const frame = roundRect(-w / 2, -h / 2, w, h, r)
      return (
        shape(frame, PAPER, 9) +
        at(
          0,
          0,
          1,
          () => `[[card:${card}:${Math.round(w)}:${Math.round(h)}]]`,
          reversed ? 180 : 0
        ) +
        `<path d="${frame}" fill="none" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>`
      )
    },
    turn
  )
}

/** The box a turned card needs. */
export function cardBox(x: number, y: number, h: number, turn: number): Box {
  const w = h * CARD_RATIO
  const a = (Math.abs(turn) * Math.PI) / 180
  const W = w * Math.cos(a) + h * Math.sin(a)
  const H = h * Math.cos(a) + w * Math.sin(a)
  return { x: x - W / 2, y: y - H / 2, w: W, h: H }
}

function drawnCard(card: number, w: number, h: number): string {
  const x = -w / 2
  const y = -h / 2
  const inner = roundRect(x + w * 0.07, y + w * 0.07, w * 0.86, h - w * 0.32, 4)
  if (card === BACK) {
    const waves = [0.13, 0.17, 0.21, 0.79, 0.83, 0.87]
      .map((k) => {
        let d = `M${x + w * 0.14} ${y + h * k}`
        for (let i = 0; i < 6; i++) d += `q${w * 0.03} ${-h * 0.014} ${w * 0.06} 0t${w * 0.06} 0`
        return line(d, PAPER, 4)
      })
      .join('')
    return (
      shape(roundRect(x + w * 0.05, y + w * 0.05, w * 0.9, h - w * 0.1, 6), INK, 0) +
      waves +
      line(`M${-w * 0.33} 0A${w * 0.33} ${w * 0.33} 0 1 1 ${-w * 0.33} 0.1`, PAPER, 5) +
      starShape(0, 0, w * 0.24, RED) +
      dot(0, 0, w * 0.05, PAPER)
    )
  }
  const who = PERSON[card]
  const person = who ? ART[who] : null
  const name = block('shout', [CARD_NAMES[card] ?? ''], Math.round(w * 0.13))
  const s = (w * 0.62) / 230
  return (
    shape(inner, SAND, 6) +
    (person
      ? at(
          0,
          person.hangs ? y + h * 0.36 : y + h * 0.56,
          s,
          () => person.body() + person.head('deadpan', [0, 0]),
          person.hangs ? 180 : 0
        )
      : starShape(0, y + h * 0.42, w * 0.3, RED)) +
    fill(
      `M${x + 4} ${y + 4}H${-x - 4}V${-y - 4}H${x + 4}ZM${x + w * 0.07} ${y + w * 0.07}V${y + h - w * 0.25}H${x + w * 0.93}V${y + w * 0.07}Z`,
      PAPER
    ) +
    `<path d="${inner}" fill="none" stroke="${INK}" stroke-width="6"/>` +
    letters(name, 0, y + h - w * 0.19)
  )
}

const starShape = (x: number, y: number, r: number, f: string): string => {
  let d = ''
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2
    const k = i % 2 ? r * 0.44 : r
    d += `${i ? 'L' : 'M'}${(x + k * Math.cos(a)).toFixed(1)} ${(y + k * Math.sin(a)).toFixed(1)}`
  }
  return fill(`${d}Z`, f)
}

const cache = new Map<string, Promise<string | null>>()

function picture(card: number, width: number): Promise<string | null> {
  const key = `${card}:${width}`
  const known = cache.get(key)
  if (known) return known
  const made = (async (): Promise<string | null> => {
    const src = card === BACK ? INK_BACK : cardPicture(card, 'large', 'ink')?.src
    if (!src) return null
    try {
      const file = await readFile(
        path.join(process.cwd(), 'public', 'images', 'tarot', 'ink-v1', path.basename(src))
      )
      const png = await sharp(file).resize({ width }).png({ palette: true, quality: 95 }).toBuffer()
      return `data:image/png;base64,${png.toString('base64')}`
    } catch (error) {
      logger.warn('[toon] card picture not readable, drawn card used', {
        card,
        error: error instanceof Error ? error.message : String(error),
      })
      cache.delete(key)
      return null
    }
  })()
  if (cache.size > 60) cache.clear()
  cache.set(key, made)
  return made
}

const MARK = /\[\[card:(-?\d+):(\d+):(\d+)\]\]/g

export async function fillCards(svg: string): Promise<string> {
  const found = [...svg.matchAll(MARK)]
  if (!found.length) return svg
  const put = new Map<string, string>()
  for (const [mark, id, w, h] of found) {
    if (put.has(mark)) continue
    const data = await picture(Number(id), Math.round(Number(w) * 1.35))
    const [W, H] = [Number(w), Number(h)]
    put.set(
      mark,
      data
        ? `<image x="${-W / 2}" y="${-H / 2}" width="${W}" height="${H}" preserveAspectRatio="none" xlink:href="${data}"/>`
        : drawnCard(Number(id), W, H)
    )
  }
  return svg.replace(MARK, (mark) => put.get(mark) ?? '')
}
