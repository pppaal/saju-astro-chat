// A saved reading as a picture to post: the cards as they lay, one sentence, the name of the site.
// Drawn on the visitor's own device; nothing is sent anywhere. Colours and letters are handed in by
// the page (readLook), so this file has none of its own.

import { cardPicture } from './cardPicture'

const WIDTH = 1080
const EDGE = 84
const ROOM = WIDTH - 2 * EDGE

/** Post is 4:5, story 9:16. Apps lay their buttons over the top and the bottom of a story. */
export const PICTURE_SHAPES = {
  post: { height: 1350, top: 84, bottom: 1266, letters: 76 },
  story: { height: 1920, top: 260, bottom: 1630, letters: 88 },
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
  line: string
  /** Only when the visitor asked for it. */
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

/** Breaks a text into lines that fit. What is left after the last line is cut off with '…'. */
export function wrap(text: string, most: number, fits: (line: string) => boolean): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word
    if (!line || fits(longer)) {
      line = longer
      continue
    }
    if (lines.length === most - 1) {
      while (line.includes(' ') && !fits(`${line}…`)) line = line.slice(0, line.lastIndexOf(' '))
      return [...lines, `${line}…`]
    }
    lines.push(line)
    line = word
  }
  return line ? [...lines, line] : lines
}

export interface Place {
  x: number
  y: number
  width: number
  height: number
}

/** Where each card lies: as large as the box allows, in one row, or in two from six cards on. */
export function layCards(count: number, box: Place, ratio: number, gap = 28): Place[] {
  const rows = count > 5 ? 2 : 1
  const columns = Math.ceil(count / rows)
  const height = Math.min(
    (box.height - gap * (rows - 1)) / rows,
    (box.width - gap * (columns - 1)) / columns / ratio
  )
  const width = height * ratio
  const top = box.y + (box.height - rows * height - (rows - 1) * gap) / 2
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns)
    const inRow = Math.min(columns, count - row * columns)
    const left = box.x + (box.width - inRow * width - (inRow - 1) * gap) / 2
    return {
      x: left + (i % columns) * (width + gap),
      y: top + row * (height + gap),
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

/** A PNG, or null in a browser that can't draw. */
export async function drawReading(
  content: PictureContent,
  look: PictureLook
): Promise<Blob | null> {
  const { height, top, bottom, letters } = PICTURE_SHAPES[content.shape]
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const serif = (size: number) => `500 ${size}px ${look.serif}`
  const sans = (size: number, weight = 400) => `${weight} ${size}px ${look.sans}`
  const pictures = content.cards.map(({ id }) => cardPicture(id))
  const [faces] = await Promise.all([
    Promise.all(pictures.map((picture) => (picture ? loadImage(picture.src) : null))),
    ...[serif(letters), sans(30), sans(34, 600)].map((font) =>
      document.fonts?.load(font).catch(() => undefined)
    ),
  ])

  const lines = (text: string, font: string, most: number) => {
    ctx.font = font
    return wrap(text, most, (line) => ctx.measureText(line).width <= ROOM)
  }
  /** Writes upward from `last`, the line the letters of the last row stand on. Returns where it began. */
  const write = (rows: string[], font: string, colour: string, last: number, step: number) => {
    ctx.font = font
    ctx.fillStyle = colour
    rows.forEach((row, i) => ctx.fillText(row, EDGE, last - (rows.length - 1 - i) * step))
    return last - (rows.length - 1) * step
  }

  ctx.fillStyle = look.paper
  ctx.fillRect(0, 0, WIDTH, height)

  write([content.spread], sans(34, 600), look.ink, top + 30, 0)
  ctx.fillRect(EDGE, top + 58, ROOM, 3)

  ctx.fillRect(EDGE, bottom - 72, ROOM, 2)
  write(['DestinyPal'], serif(46), look.ink, bottom, 0)
  ctx.textAlign = 'right'
  ctx.font = sans(30)
  ctx.fillStyle = look.soft
  ctx.fillText(content.site, WIDTH - EDGE, bottom)
  ctx.textAlign = 'left'

  let size: number = letters
  while (size > 48 && lines(content.line, serif(size), 9).length > 3) size -= 4
  const headline = lines(content.line, serif(size), 4)
  let first = write(headline, serif(size), look.ink, bottom - 130, size * 1.08) - size * 0.9
  if (content.question) {
    const question = lines(`“${content.question}”`, sans(34), 2)
    first = write(question, sans(34), look.soft, first - 14, 46) - 34
  }
  const names = lines(content.names, sans(30), 2)
  const namesTop = write(names, sans(30), look.soft, first - 34, 42) - 30

  const box = { x: EDGE, y: top + 106, width: ROOM, height: namesTop - 40 - (top + 106) }
  const known = pictures.find((picture) => picture !== null)
  const ratio = known ? known.width / known.height : 2 / 3
  layCards(content.cards.length, box, ratio).forEach((place, i) => {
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

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}
