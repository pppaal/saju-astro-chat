/**
 * The picture under the argument: what one of the two says, what the other one hears, each on the
 * full colour of that person's day. Never a name, a date or a digit on it, so anybody can post it.
 */
import { INK, PAPER, SIZE } from '@/lib/social/cardDesign/ink/tokens'
import type { DayPicture } from '../coupleReport/types'
import { DAY_FIELDS } from './fields'
import {
  evenLines,
  type Drawn,
  type Measure,
  type PictureFormat,
  type PictureLayout,
} from './layout'

export interface ArgumentPictureText {
  /** "One of us says" */
  saying: string
  says: string
  /** "The other hears" */
  hearing: string
  hears: string
  /** Of the one who speaks, then of the one who listens. */
  pictures: readonly [DayPicture, DayPicture]
  /** "Read from two birthdays" */
  from: string
  /** "destinypal.com" */
  site: string
}

interface Frame {
  width: number
  height: number
  /** Where the words of the upper field may begin. */
  top: number
  /** Where the second colour begins. */
  middle: number
  /** Between these two lines: the paper with our address. */
  strip: readonly [number, number]
}

/** Nothing but colour under the header (first 250 px) and the reply bar (last 340 px) of a story. */
const FRAMES: Record<PictureFormat, Frame> = {
  story: { ...SIZE.story, top: 250, middle: 842, strip: [1434, 1580] },
  post: { ...SIZE.feed, top: 0, middle: 594, strip: [1188, SIZE.feed.height + 4] },
}

const SIDE = 84
const LABEL = { size: 50, top: 108 }
const QUOTE = { sizes: [140, 132, 124, 116, 108, 100, 92, 84, 76, 68], height: 1.06, gap: 24 }
/** In the lower right corner of its field. */
const ART = { size: 216, side: 60, bottom: 30 }

/** The lines of one sentence, the first one under its label. */
const linesAt = (text: string, size: number, measure: Measure, width: number) =>
  evenLines(text, width - 2 * SIDE, (part) => measure(part, 'serif', size, 500))

/** True when the sentence stands clear of the drawing and of the next field. */
function fits(
  lines: string[],
  size: number,
  room: number,
  wide: (line: string) => number,
  width: number
) {
  const first = LABEL.top + QUOTE.gap
  const artTop = room - ART.bottom - ART.size
  const artLeft = width - ART.side - ART.size
  return lines.every((line, i) => {
    const bottom = first + (i + 1) * size * QUOTE.height + size * 0.24
    const right = SIDE + wide(line)
    return (
      right <= width - SIDE && (bottom <= artTop || (bottom <= room - 40 && right <= artLeft - 20))
    )
  })
}

export function layoutArgument(
  format: PictureFormat,
  text: ArgumentPictureText,
  measure: Measure
): PictureLayout {
  const { width, height, top, middle, strip } = FRAMES[format]
  const room = middle - top
  const quotes = [text.says, text.hears]
  // One size for both: nobody is louder.
  const size =
    QUOTE.sizes.find((tried) =>
      quotes.every((quote) =>
        fits(
          linesAt(quote, tried, measure, width),
          tried,
          room,
          (line) => measure(line, 'serif', tried, 500),
          width
        )
      )
    ) ?? QUOTE.sizes[QUOTE.sizes.length - 1]

  const drawn: Drawn[] = []
  text.pictures.forEach((picture, i) => {
    const { field, pen } = DAY_FIELDS[picture]
    const start = i === 0 ? top : middle
    const words = { what: 'text', x: SIDE, colour: pen, align: 'left' } as const
    drawn.push(
      {
        what: 'box',
        x: 0,
        y: i === 0 ? 0 : middle,
        width,
        height: height - (i === 0 ? 0 : middle),
        colour: field,
      },
      {
        what: 'art',
        picture,
        x: width - ART.side - ART.size,
        y: start + room - ART.bottom - ART.size,
        size: ART.size,
      },
      {
        ...words,
        text: i === 0 ? text.saying : text.hearing,
        font: 'sans',
        size: LABEL.size,
        weight: 600,
        y: start + LABEL.top,
      }
    )
    linesAt(quotes[i], size, measure, width).forEach((line, at) =>
      drawn.push({
        ...words,
        text: line,
        font: 'serif',
        size,
        weight: 500,
        y: start + LABEL.top + QUOTE.gap + (at + 1) * size * QUOTE.height,
      })
    )
  })

  const [stripTop, stripEnd] = strip
  const line = stripTop + (stripEnd - stripTop) / 2 + 13
  drawn.push(
    // Both can have the same picture, so a line keeps the two colours apart.
    { what: 'box', x: 0, y: middle - 2, width, height: 4, colour: INK },
    { what: 'box', x: 0, y: stripTop - 2, width, height: stripEnd - stripTop + 4, colour: INK },
    { what: 'box', x: 0, y: stripTop + 2, width, height: stripEnd - stripTop - 4, colour: PAPER },
    {
      what: 'text',
      text: text.from,
      font: 'sans',
      size: 38,
      weight: 600,
      colour: INK,
      x: SIDE,
      y: line,
      align: 'left',
    },
    {
      what: 'text',
      text: text.site,
      font: 'sans',
      size: 38,
      weight: 400,
      colour: INK,
      x: width - SIDE,
      y: line,
      align: 'right',
    }
  )
  return { width, height, drawn }
}
