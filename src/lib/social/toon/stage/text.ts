// src/lib/social/toon/stage/text.ts
//
// Letters of the comics. Every width comes from the real letter shapes (fonts/glyphs.ts), so a text is measured
// before it is drawn and is never cut. Two hands: 'shout' for titles and loud lines, 'talk' for speech.
import { INK } from '../art/kit'
import { SHOUT, TALK, type ToonFont } from './fonts/glyphs'

export type FontName = 'talk' | 'shout'
const FONTS: Record<FontName, ToonFont> = { talk: TALK, shout: SHOUT }

/** Height of a capital, distance between two lines, room under the last line; all in em. */
export const METRICS: Record<FontName, { cap: number; line: number; drop: number }> = {
  talk: { cap: 0.67, line: 1.14, drop: 0.1 },
  shout: { cap: 0.74, line: 0.9, drop: 0 },
}

const NB = '\u00a0'

/** Characters a phone or a model likes to send and what we draw for them. */
const SAME: Record<string, string> = {
  '…': '...',
  '–': '-',
  '—': '-',
  '−': '-',
  '‐': '-',
  '‑': '-',
  '′': "'",
  '″': '"',
  '\t': ' ',
  '\r': '',
}

export interface CleanText {
  text: string
  /** characters we have no letter for; they are left out */
  lost: string[]
}

export function cleanText(font: FontName, raw: string): CleanText {
  const letters = FONTS[font].letters
  const lost: string[] = []
  let text = ''
  for (const ch of raw.normalize('NFC')) {
    const s = SAME[ch] ?? ch
    if (s === '' || s === ' ' || s === '\n' || s === NB || SAME[ch] || letters[s]) text += s
    else lost.push(ch)
  }
  text = text
    .replace(/ +/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim()
    // a time stays in one piece: 3:12 AM
    .replace(/(\d) (a\.?m\.?|p\.?m\.?)\b/gi, `$1${NB}$2`)
  return { text, lost }
}

export function textWidth(font: FontName, s: string, size: number): number {
  const f = FONTS[font]
  let w = 0
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === ' ' || c === NB) w += f.space
    else w += (f.letters[c]?.[0] ?? 0) + (f.kern[c + (s[i + 1] ?? '')] ?? 0)
  }
  return (w * size) / 1000
}

export interface Block {
  font: FontName
  size: number
  lines: string[]
  w: number
  /** from the top of the capitals to the last base line plus a little */
  h: number
}

export const blockHeight = (font: FontName, size: number, lines: number): number => {
  const m = METRICS[font]
  return size * ((lines - 1) * m.line + m.cap + m.drop)
}

const MANY_WORDS = 16

/** All ways to break the words into k lines, best first by width and evenness. Null when k is impossible. */
function breakInto(font: FontName, words: readonly string[], k: number): string[] | null {
  if (k > words.length) return null
  const unit = words.map((w) => textWidth(font, w, 100))
  const gap = textWidth(font, ' ', 100)
  const sum = (a: number, b: number): number => {
    let w = (b - a - 1) * gap
    for (let i = a; i < b; i++) w += unit[i]
    return w
  }
  if (words.length > MANY_WORDS) {
    // long texts: fill lines up to an even width
    const all = sum(0, words.length)
    let limit = all / k
    for (let tries = 0; tries < 40; tries++, limit *= 1.05) {
      const lines: string[] = []
      let from = 0
      for (let i = 1; i <= words.length; i++) {
        if (i === words.length || sum(from, i + 1) > limit) {
          lines.push(words.slice(from, i).join(' '))
          from = i
        }
      }
      if (lines.length <= k) return lines
    }
    return null
  }
  let best: { cost: number; cuts: number[] } | null = null
  const cuts: number[] = []
  const walk = (from: number, left: number, widest: number, pleasant: number): void => {
    if (best && widest >= best.cost + 40) return
    if (left === 1) {
      const last = sum(from, words.length)
      const ends = [...cuts, words.length]
      const w = Math.max(widest, last)
      let ragged = 0
      let a = 0
      for (const b of ends) {
        ragged += w - sum(a, b)
        if (b - a === 1 && words[a].length < 3) ragged += 700
        a = b
      }
      const cost = w + ragged * 0.12 - pleasant
      if (!best || cost < best.cost) best = { cost, cuts: ends }
      return
    }
    for (let i = from + 1; i <= words.length - left + 1; i++) {
      cuts.push(i)
      const stop = (n: number): boolean => /[.,!?:;]["”]?$/.test(words[n])
      // a line ends best where a breath ends, and never with the first word of the next sentence
      const end = stop(i - 1) ? 70 : i - 2 >= from && stop(i - 2) ? -60 : 0
      walk(i, left - 1, Math.max(widest, sum(from, i)), pleasant + end)
      cuts.pop()
    }
  }
  walk(0, k, 0, 0)
  const found = best as { cost: number; cuts: number[] } | null
  if (!found) return null
  let a = 0
  return found.cuts.map((b) => {
    const s = words.slice(a, b).join(' ')
    a = b
    return s
  })
}

const memory = new Map<string, string[][]>()

/** One break per number of lines, 1 to `most`. A line break in the text itself is kept. */
export function breaks(font: FontName, text: string, most: number): string[][] {
  const key = `${font}|${most}|${text}`
  const known = memory.get(key)
  if (known) return known
  const hard = text.split('\n').filter(Boolean)
  let out: string[][]
  if (hard.length > 1) {
    out = [hard]
    if (hard.length < most) {
      const longest = hard.reduce(
        (m, l, i) => (textWidth(font, l, 1) > textWidth(font, hard[m], 1) ? i : m),
        0
      )
      const two = breakInto(font, hard[longest].split(' '), 2)
      if (two) out.push(hard.flatMap((l, i) => (i === longest ? two : [l])))
    }
  } else {
    const words = text.split(' ').filter(Boolean)
    out = []
    for (let k = 1; k <= most; k++) {
      const b = breakInto(font, words, k)
      if (b) out.push(b)
    }
    // one more line that makes the block no narrower is only a taller block
    const wide = (lines: string[]): number => Math.max(...lines.map((l) => textWidth(font, l, 100)))
    out = out.filter((l, i) => i === 0 || wide(l) < wide(out[i - 1]) * 0.96)
  }
  // a lonely "a" on its own line looks like a mistake
  const lonely = (lines: string[]): boolean => lines.length > 1 && lines.some((l) => l.length < 3)
  if (out.some((l) => !lonely(l))) out = out.filter((l) => !lonely(l))
  if (memory.size > 2000) memory.clear()
  memory.set(key, out)
  return out
}

export function block(font: FontName, lines: string[], size: number): Block {
  return {
    font,
    size,
    lines,
    w: Math.max(0, ...lines.map((l) => textWidth(font, l, size))),
    h: blockHeight(font, size, lines.length),
  }
}

export interface LetterStyle {
  align?: 'left' | 'center' | 'right'
  fill?: string
  /** a line around the letters, drawn behind them */
  edge?: { color: string; width: number }
  /** a second, wider line behind the first */
  outer?: { color: string; width: number }
}

const r1 = (v: number): number => Math.round(v * 10) / 10

/** The outlines of one line, starting at x on the base line y. */
function run(font: FontName, s: string, x: number, y: number, size: number): string {
  const f = FONTS[font]
  const k = Math.round(size) / 1000
  let at = x
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === ' ' || c === NB) {
      at += (f.space * size) / 1000
      continue
    }
    const g = f.letters[c]
    if (!g) continue
    out += `<path transform="translate(${r1(at)} ${r1(y)}) scale(${k})" d="${g[1]}"/>`
    at += ((g[0] + (f.kern[c + (s[i + 1] ?? '')] ?? 0)) * size) / 1000
  }
  return out
}

const around = (paths: string, size: number, color: string, width: number): string =>
  `<g fill="${color}" stroke="${color}" stroke-width="${r1((2 * width * 1000) / Math.round(size))}" stroke-linejoin="round">${paths}</g>`

/** Draws a block; x is the left, middle or right edge (align), y the top of the first capitals. */
export function letters(b: Block, x: number, y: number, style: LetterStyle = {}): string {
  const m = METRICS[b.font]
  const paths = b.lines
    .map((l, i) => {
      const w = textWidth(b.font, l, b.size)
      const left = style.align === 'left' ? x : style.align === 'right' ? x - w : x - w / 2
      return run(b.font, l, left, y + b.size * (m.cap + i * m.line), b.size)
    })
    .join('')
  return (
    (style.outer ? around(paths, b.size, style.outer.color, style.outer.width) : '') +
    (style.edge ? around(paths, b.size, style.edge.color, style.edge.width) : '') +
    `<g fill="${style.fill ?? INK}">${paths}</g>`
  )
}

/** The largest size from `from` down to `to` at which the text fits into w x h, with its line break. */
export function fitBlock(
  font: FontName,
  text: string,
  box: { w: number; h: number },
  from: number,
  to: number,
  most = 5
): Block | null {
  let best: Block | null = null
  for (const lines of breaks(font, text, most)) {
    const w = block(font, lines, 100).w
    const h = blockHeight(font, 100, lines.length)
    const size = Math.floor(Math.min(from, (box.w / w) * 100, (box.h / h) * 100))
    if (size >= to && (!best || size > best.size)) best = block(font, lines, size)
  }
  return best
}
