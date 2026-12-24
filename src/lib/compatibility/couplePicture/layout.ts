/**
 * The picture two people send around, as a list of things to draw: a story (9:16) or a post (4:5).
 * Pure, so every size and every line break can be tested without a canvas (draw.ts paints it).
 */
import { INK, INK_3, PAPER, SEAL, SIZE } from '@/lib/social/cardDesign/ink/tokens'
import type { DayPicture } from '../coupleReport/types'
import { DAY_FIELDS } from './fields'

export type PictureFormat = 'story' | 'post'
export type PictureFont = 'serif' | 'sans'

export interface PictureText {
  /** Small and red above the sentence: "The Flower and the Mountain", or "Korean compatibility". */
  kicker: string
  /** The sentence people quote. */
  line: string
  /** Why, in a few words. */
  why: string | null
  /** Under the two drawings: the names, or the two pictures. */
  captions: readonly [string, string]
  pictures: readonly [DayPicture, DayPicture]
  /** "destinypal.com" */
  site: string
}

/** How wide a text would be in this font, in pixels of the picture. */
export type Measure = (text: string, font: PictureFont, size: number, weight: number) => number

export type Drawn =
  | { what: 'box'; x: number; y: number; width: number; height: number; colour: string }
  /** A dashed line around something. */
  | { what: 'frame'; x: number; y: number; width: number; height: number; colour: string }
  | { what: 'art'; picture: DayPicture; x: number; y: number; size: number }
  | {
      what: 'text'
      text: string
      font: PictureFont
      size: number
      weight: number
      colour: string
      /** Baseline. */
      y: number
      x: number
      align: 'left' | 'center' | 'right'
    }

export interface PictureLayout {
  width: number
  height: number
  drawn: Drawn[]
}

interface Frame {
  width: number
  height: number
  /** Paper left free at the sides. */
  side: number
  /** Where the two colours end and the paper begins. */
  fold: number
  /** Middle and size of the drawings. */
  art: { y: number; size: number }
  caption: number
  /** The words stand between the fold and this line. Below it: our name and the address. */
  rule: number
  /** Where the paper ends and the two colours come back. */
  end: number
}

/**
 * Instagram lays its own header over the first 250 px of a story and its reply bar over the last
 * 340 px. Only the two colours lie there.
 */
const FRAMES: Record<PictureFormat, Frame> = {
  story: {
    ...SIZE.story,
    side: 84,
    fold: 880,
    art: { y: 540, size: 500 },
    caption: 826,
    rule: 1476,
    end: 1584,
  },
  post: {
    ...SIZE.feed,
    side: 84,
    fold: 600,
    art: { y: 276, size: 452 },
    caption: 548,
    rule: 1246,
    end: SIZE.feed.height,
  },
}

/** Breaks a sentence into lines that fit. A word that is too long alone gets its own line. */
export function breakLines(text: string, width: number, wide: (text: string) => number): string[] {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1)
    if (last !== undefined && wide(`${last} ${word}`) <= width) {
      lines[lines.length - 1] = `${last} ${word}`
    } else lines.push(word)
  }
  return lines
}

/** The same number of lines, all about as long: no single word is left alone at the end. */
export function evenLines(text: string, width: number, wide: (text: string) => number): string[] {
  let lines = breakLines(text, width, wide)
  const count = lines.length
  for (let narrower = width * 0.98; narrower > width / 2; narrower -= width * 0.02) {
    const tried = breakLines(text, narrower, wide)
    if (tried.length > count || tried.some((line) => wide(line) > narrower)) break
    lines = tried
  }
  return lines
}

const HEADLINE = { sizes: [104, 98, 92, 86, 80, 74, 68, 62, 56, 50], height: 1.06 }
const WHY = { size: 37, height: 1.34 }

export function layoutPicture(
  format: PictureFormat,
  text: PictureText,
  measure: Measure
): PictureLayout {
  const { width, height, side, fold, art, caption, rule, end } = FRAMES[format]
  const inside = width - 2 * side
  const half = width / 2
  const drawn: Drawn[] = []

  text.pictures.forEach((picture, i) => {
    const { field, pen } = DAY_FIELDS[picture]
    const middle = half * (i + 0.5)
    drawn.push(
      { what: 'box', x: half * i, y: 0, width: half, height, colour: field },
      { what: 'art', picture, x: middle - art.size / 2, y: art.y - art.size / 2, size: art.size }
    )
    // Same size for both: nobody is the bigger half.
    const longest = Math.max(...text.captions.map((name) => measure(name, 'serif', 60, 500)))
    const size = Math.max(30, Math.min(60, (60 * (half - 56)) / longest))
    drawn.push({
      what: 'text',
      text: text.captions[i],
      font: 'serif',
      weight: 500,
      size: Math.floor(size),
      colour: pen,
      x: middle,
      y: caption,
      align: 'center',
    })
  })
  drawn.push(
    { what: 'box', x: 0, y: fold - 3, width, height: end - fold + 6, colour: INK },
    { what: 'box', x: 0, y: fold, width, height: end - fold, colour: PAPER }
  )

  const kicker = 40
  const whyLines = text.why
    ? evenLines(text.why, inside, (part) => measure(part, 'sans', WHY.size, 400))
    : []
  const whyRoom = whyLines.length > 0 ? 34 + whyLines.length * WHY.size * WHY.height : 0
  const top = fold + 48 + kicker
  const room = rule - 44 - top - 20 - whyRoom

  let headline = { size: 0, lines: [] as string[] }
  for (const size of HEADLINE.sizes) {
    const wide = (part: string) => measure(part, 'serif', size, 500)
    const lines = evenLines(text.line, inside, wide)
    headline = { size, lines }
    const fits = lines.length * size * HEADLINE.height <= room
    if (fits && lines.every((line) => wide(line) <= inside)) break
  }

  // The words stand in the middle of the paper, so a short sentence does not hang at the top.
  const used = 20 + headline.lines.length * headline.size * HEADLINE.height + whyRoom
  let y = top + Math.max(0, Math.min(56, (rule - 44 - top - used) / 2))
  const words = (
    line: string,
    font: PictureFont,
    size: number,
    weight: number,
    colour: string
  ): Drawn => ({
    what: 'text',
    text: line,
    font,
    size,
    weight,
    colour,
    x: side,
    y,
    align: 'left',
  })

  drawn.push(words(text.kicker, 'sans', 36, 600, SEAL))
  y += 20
  for (const line of headline.lines) {
    y += headline.size * HEADLINE.height
    drawn.push(words(line, 'serif', headline.size, 500, INK))
  }
  if (whyLines.length > 0) y += 34
  for (const line of whyLines) {
    y += WHY.size * WHY.height
    drawn.push(words(line, 'sans', WHY.size, 400, INK_3))
  }

  drawn.push(
    { what: 'box', x: side, y: rule, width: inside, height: 3, colour: INK },
    {
      what: 'text',
      text: 'DestinyPal',
      font: 'serif',
      size: 40,
      weight: 500,
      colour: INK,
      x: side,
      y: rule + 58,
      align: 'left',
    },
    {
      what: 'text',
      text: text.site,
      font: 'sans',
      size: 32,
      weight: 400,
      colour: INK,
      x: width - side,
      y: rule + 56,
      align: 'right',
    }
  )
  return { width, height, drawn }
}
