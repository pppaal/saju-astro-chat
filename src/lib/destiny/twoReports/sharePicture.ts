/**
 * The picture for a friend: the drawing and one question. It is drawn on the reader's own device, and
 * nothing that says whose it is can get in: this file is given the drawing, the line and the site's name.
 */
import { INK, PAPER, PAPER_SHADE, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import { groundOf, standsAtTheRight, type GroundEdge } from './drawingGround'
import { FACE_ART_SIZE, topArtLayers, type Drawn } from './faceArt'

/**
 * Laid over a drawing as a thin colour (multiply): its paper turns into the light yellow of our posts
 * (FIELD.earth.deep), so skin and field are one, and the ink stays ink.
 */
export const DRAWING_TINT = '#fce3a3'

/** 4 to 5: whole in a chat, and as a post. */
export const SHARE_SIZE = { width: 1080, height: 1350 } as const
const MARGIN = 72
const ART_WIDTH = SHARE_SIZE.width - 2 * MARGIN
const ART_HEIGHT = Math.round((ART_WIDTH * FACE_ART_SIZE.height) / FACE_ART_SIZE.width)
const BAND = ART_HEIGHT + 36

export interface ShareText {
  line: string
  site: string
}

/** Breaks at spaces, evenly: a last line with a single word looks like a mistake. */
export function balancedLines(
  text: string,
  width: number,
  measure: (part: string) => number
): string[] {
  const words = text.split(' ')
  const wrap = (limit: number) =>
    words.reduce<string[]>((lines, word) => {
      const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word
      if (lines.length && measure(longer) <= limit) lines[lines.length - 1] = longer
      else lines.push(word)
      return lines
    }, [])
  const best = wrap(width)
  let limit = width
  while (limit > width / 2 && wrap(limit - 20).length === best.length) limit -= 20
  return wrap(limit)
}

async function load(src: string): Promise<HTMLImageElement> {
  const image = new Image(FACE_ART_SIZE.width, FACE_ART_SIZE.height)
  image.src = src
  await image.decode()
  return image
}

/** `writtenIn`: an element of the page in each font, because the fonts' names belong to the page. */
export async function drawSharePicture(
  art: Drawn,
  { line, site }: ShareText,
  writtenIn: { serif: Element; sans: Element }
): Promise<Blob> {
  const { width, height } = SHARE_SIZE
  const serif = getComputedStyle(writtenIn.serif).fontFamily
  const sans = getComputedStyle(writtenIn.sans).fontFamily
  // Only the page's own fonts are asked for: load() fails when one of the stand-ins after them is missing.
  await Promise.allSettled([
    document.fonts.load(`500 60px ${serif.split(',')[0]}`),
    document.fonts.load(`600 34px ${sans.split(',')[0]}`),
  ])
  const layers = await Promise.all(topArtLayers(art).map(load))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('no canvas')

  pen.fillStyle = PAPER
  pen.fillRect(0, 0, width, height)
  pen.fillStyle = PAPER_SHADE
  pen.fillRect(0, 0, width, BAND)
  const artTop = BAND - ART_HEIGHT
  const artLeft = standsAtTheRight(art) ? width - ART_WIDTH : MARGIN
  const ground = groundOf(art)
  if (ground) {
    const side = ({ line, red }: GroundEdge, x: number) => {
      const [lineTop, redTop] = [line, red].map(
        (y) => artTop + (y * ART_HEIGHT) / FACE_ART_SIZE.height
      )
      pen.fillStyle = INK
      pen.fillRect(x, lineTop, width / 2, BAND - lineTop)
      pen.fillStyle = SEAL
      pen.fillRect(x, redTop, width / 2, BAND - redTop)
    }
    side(ground.left, 0)
    side(ground.right, width / 2)
  }
  for (const image of layers) pen.drawImage(image, artLeft, artTop, ART_WIDTH, ART_HEIGHT)
  pen.globalCompositeOperation = 'multiply'
  pen.fillStyle = DRAWING_TINT
  pen.fillRect(0, 0, width, BAND)
  pen.globalCompositeOperation = 'source-over'
  pen.fillStyle = INK
  pen.fillRect(0, BAND, width, 3)

  const room = width - 2 * MARGIN
  let size = 78
  let lines: string[] = []
  // Long lines are set smaller until they stand in three rows.
  for (; size >= 52; size -= 4) {
    pen.font = `500 ${size}px ${serif}`
    lines = balancedLines(line, room, (part) => pen.measureText(part).width)
    if (lines.length <= 3) break
  }
  const step = size * 1.12
  const middle = BAND + (height - BAND - 84) / 2
  let y = middle - ((lines.length - 1) * step) / 2 + size * 0.34
  for (const row of lines) {
    pen.fillText(row, MARGIN, y)
    y += step
  }
  pen.font = `600 34px ${sans}`
  pen.fillText(site, MARGIN, height - 56)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png')
  )
}
