// A saved reading as a picture to post: the cards as they lay, one sentence, the name of the site.
// Drawn on the visitor's own device; nothing is sent anywhere. Colours and letters are handed in by
// the page (readLook), so this file has none of its own.

import { cardPicture, DEFAULT_LOOK, type CardLook } from './cardPicture'

const WIDTH = 1080
const EDGE = 84
const ROOM = WIDTH - 2 * EDGE

/** Post is 4:5, story 9:16. Apps lay their buttons over the top and the bottom of a story. */
export const PICTURE_SHAPES = {
  post: { height: 1350, top: 84, bottom: 1266, letters: 100 },
  story: { height: 1920, top: 260, bottom: 1630, letters: 112 },
} as const
export type PictureShape = keyof typeof PICTURE_SHAPES

export interface PictureLook {
  paper: string
  ink: string
  soft: string
  serif: string
  sans: string
}

export interface PictureContent {
  cards: readonly { id: number; reversed: boolean }[]
  /** Above the cards: the name of the spread. */
  spread: string
  /** Under the cards: what they are called. */
  names: string
  /** In letters as large as fit. */
  line: string
  /** Above the line, and only when the visitor asked for it. */
  question?: string
  site: string
  shape: PictureShape
}

/** The colours and fonts of the page this element stands in (src/components/site/tokens.css). */
export function readLook(element: Element): PictureLook {
  const style = getComputedStyle(element)
  const token = (name: string) => style.getPropertyValue(`--site-${name}`).trim()
  return {
    paper: token('paper'),
    ink: token('ink'),
    soft: token('ink-2'),
    serif: token('serif'),
    sans: token('sans'),
  }
}

type Measure = (line: string) => number

/** Breaks a text into lines that fit. What is left after the last line is cut off with '…'. */
export function wrap(text: string, most: number, width: number, measure: Measure): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word
    if (!line || measure(longer) <= width) {
      line = longer
      continue
    }
    if (lines.length === most - 1) {
      while (line.includes(' ') && measure(`${line}…`) > width) {
        line = line.slice(0, line.lastIndexOf(' '))
      }
      return [...lines, `${line}…`]
    }
    lines.push(line)
    line = word
  }
  return line ? [...lines, line] : lines
}

/** The same number of lines, but no gap in the middle and no lonely word at the end. */
export function wrapEvenly(text: string, most: number, width: number, measure: Measure): string[] {
  const uneven = (lines: string[]) => {
    const lengths = lines.map(measure)
    const longest = Math.max(...lengths)
    const last = lengths.pop() ?? 0
    const lonely = Math.max(0, longest - 2 * last)
    return lengths.reduce((sum, length) => sum + (longest - length) ** 2, lonely ** 2)
  }
  let best = wrap(text, most, width, measure)
  for (let part = 0.99; part > 0.5; part -= 0.01) {
    const lines = wrap(text, most, width * part, measure)
    if (lines.length > best.length || lines.at(-1)?.endsWith('…')) break
    if (uneven(lines) < uneven(best)) best = lines
  }
  return best
}

export interface Place {
  x: number
  y: number
  width: number
  height: number
}

/** Where each card lies: from the top of the box, in as many rows as make the cards largest. */
export function layCards(count: number, box: Place, ratio: number, gap = 28): Place[] {
  const columnsIn = (rows: number) => Math.ceil(count / rows)
  const heightIn = (rows: number) =>
    Math.min(
      (box.height - gap * (rows - 1)) / rows,
      (box.width - gap * (columnsIn(rows) - 1)) / columnsIn(rows) / ratio
    )
  const rows = [1, 2, 3].reduce((best, more) => (heightIn(more) > heightIn(best) ? more : best))
  const columns = columnsIn(rows)
  const height = heightIn(rows)
  const width = height * ratio
  return Array.from({ length: count }, (_, i) => {
    return {
      x: box.x + (i % columns) * (width + gap),
      y: box.y + Math.floor(i / columns) * (height + gap),
      width,
      height,
    }
  })
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

/** The part of the height the cards may take. The sentence needs the rest. */
const FOR_CARDS = 0.6
const SMALLEST = 48
const MOST_LINES = 4
const LEADING = 1.08

/** A PNG, or null in a browser that can't draw. */
export async function drawReading(
  content: PictureContent,
  look: PictureLook,
  deck: CardLook = DEFAULT_LOOK
): Promise<Blob | null> {
  const shape = PICTURE_SHAPES[content.shape]
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = shape.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const serif = (size: number) => `500 ${size}px ${look.serif}`
  const sans = (size: number, weight = 400) => `${weight} ${size}px ${look.sans}`
  const pictures = content.cards.map(({ id }) => cardPicture(id, 'large', deck))
  const [faces] = await Promise.all([
    Promise.all(pictures.map((picture) => (picture ? loadImage(picture.src) : null))),
    ...[serif(shape.letters), sans(30), sans(34, 600)].map((font) =>
      document.fonts?.load(font).catch(() => undefined)
    ),
  ])

  const measure = (line: string) => ctx.measureText(line).width
  const lines = (text: string, font: string, most: number, by = wrap) => {
    ctx.font = font
    return by(text, most, ROOM, measure)
  }
  /** `first` is the line the letters of the first row stand on. */
  const write = (rows: string[], font: string, colour: string, first: number, step = 0) => {
    ctx.font = font
    ctx.fillStyle = colour
    rows.forEach((row, i) => ctx.fillText(row, EDGE, first + i * step))
  }

  ctx.fillStyle = look.paper
  ctx.fillRect(0, 0, WIDTH, shape.height)

  // The head and the foot, each with its line.
  write([content.spread], sans(34, 600), look.ink, shape.top + 30)
  ctx.fillRect(EDGE, shape.top + 58, ROOM, 3)
  ctx.fillRect(EDGE, shape.bottom - 72, ROOM, 2)
  write(['DestinyPal'], serif(46), look.ink, shape.bottom)
  ctx.textAlign = 'right'
  ctx.font = sans(30)
  ctx.fillStyle = look.soft
  ctx.fillText(content.site, WIDTH - EDGE, shape.bottom)
  ctx.textAlign = 'left'

  // Down from the head: the cards, then their names.
  const top = shape.top + 104
  const bottom = shape.bottom - 128
  const known = pictures.find((picture) => picture !== null)
  const places = layCards(
    content.cards.length,
    { x: EDGE, y: top, width: ROOM, height: (bottom - top) * FOR_CARDS },
    known ? known.width / known.height : 2 / 3
  )
  places.forEach((place, i) => {
    const face = faces[i]
    ctx.save()
    ctx.translate(place.x + place.width / 2, place.y + place.height / 2)
    if (content.cards[i].reversed) ctx.rotate(Math.PI)
    const at = [-place.width / 2, -place.height / 2, place.width, place.height] as const
    if (face) ctx.drawImage(face, ...at)
    ctx.strokeStyle = look.ink
    ctx.lineWidth = 3
    ctx.strokeRect(...at)
    ctx.restore()
  })
  const names = lines(content.names, sans(30), 2)
  const under = Math.max(top, ...places.map((place) => place.y + place.height)) + 52
  write(names, sans(30), look.soft, under, 42)

  // Up from the foot: the sentence in the largest letters that fit, and the question above it.
  const question = content.question ? lines(`“${content.question}”`, sans(36), 2) : []
  const room = bottom - under - names.length * 42 - question.length * 48
  let size: number = shape.letters
  const inRoom = () => Math.min(MOST_LINES, Math.max(1, Math.floor(room / (size * LEADING))))
  while (size > SMALLEST && lines(content.line, serif(size), 99).length > inRoom()) size -= 4
  const sentence = lines(content.line, serif(size), inRoom(), wrapEvenly)
  const first = bottom - (sentence.length - 1) * size * LEADING
  write(sentence, serif(size), look.ink, first, size * LEADING)
  write(question, sans(36), look.soft, first - size - question.length * 48 + 28, 48)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}
