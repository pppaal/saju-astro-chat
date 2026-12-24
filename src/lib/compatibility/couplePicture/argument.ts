/**
 * The picture under the argument: what one of the two says on the full colour of that person's day,
 * and what the other one hears in a dashed frame on paper, as on the page. It ends with a question
 * to everybody who sees it. Never a name, a date or a digit on it, so anybody can post it.
 */
import { INK, PAPER, SEAL, SIZE } from '@/lib/social/cardDesign/ink/tokens'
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
  /** "Which one are you?" */
  question: string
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
  /** Where the colour ends and the paper begins. */
  middle: number
  /** Below it: the question and our address. */
  end: number
}

/** No words under the header (first 250 px) and the reply bar (last 340 px) of a story. */
const FRAMES: Record<PictureFormat, Frame> = {
  story: { ...SIZE.story, top: 250, middle: 832, end: 1414 },
  post: { ...SIZE.feed, top: 0, middle: 588, end: 1176 },
}

const SIDE = 84
const LABEL = { size: 50, top: 108 }
const QUOTE = { sizes: [140, 132, 124, 116, 108, 100, 92, 84, 76, 68], height: 1.06, gap: 24 }
/** Each half has its drawing in the lower right corner. The paper has it as a small tile. */
const ART = [
  { size: 216, side: 60, bottom: 30 },
  { size: 168, side: 76, bottom: 40 },
] as const
/** Around what is heard, measured from the edges of its half. */
const FRAME = { side: 44, top: 32, bottom: 8 }
const LOWEST = [40, 48] as const

/** The lines of one sentence, the first one under its label. */
const linesAt = (text: string, size: number, measure: Measure, width: number) =>
  evenLines(text, width - 2 * SIDE, (part) => measure(part, 'serif', size, 500))

/** True when the sentence stands clear of the drawing and of the next field. */
function fits(
  lines: string[],
  half: 0 | 1,
  size: number,
  room: number,
  wide: (line: string) => number,
  width: number
) {
  const art = ART[half]
  const first = LABEL.top + QUOTE.gap
  const artTop = room - art.bottom - art.size
  const artLeft = width - art.side - art.size
  return lines.every((line, i) => {
    const bottom = first + (i + 1) * size * QUOTE.height + size * 0.24
    const right = SIDE + wide(line)
    return (
      right <= width - SIDE &&
      (bottom <= artTop || (bottom <= room - LOWEST[half] && right <= artLeft - 20))
    )
  })
}

export function layoutArgument(
  format: PictureFormat,
  text: ArgumentPictureText,
  measure: Measure
): PictureLayout {
  const { width, height, top, middle, end } = FRAMES[format]
  const room = middle - top
  const quotes = [text.says, text.hears] as const
  // One size for both: nobody is louder.
  const size =
    QUOTE.sizes.find((tried) =>
      ([0, 1] as const).every((half) =>
        fits(
          linesAt(quotes[half], tried, measure, width),
          half,
          tried,
          room,
          (line) => measure(line, 'serif', tried, 500),
          width
        )
      )
    ) ?? QUOTE.sizes[QUOTE.sizes.length - 1]

  const drawn: Drawn[] = [
    { what: 'box', x: 0, y: 0, width, height, colour: PAPER },
    { what: 'box', x: 0, y: 0, width, height: middle, colour: DAY_FIELDS[text.pictures[0]].field },
    {
      what: 'frame',
      x: FRAME.side,
      y: middle + FRAME.top,
      width: width - 2 * FRAME.side,
      height: room - FRAME.top - FRAME.bottom,
      colour: INK,
    },
  ]
  for (const half of [0, 1] as const) {
    const { field, pen } = DAY_FIELDS[text.pictures[half]]
    const start = half === 0 ? top : middle
    const art = ART[half]
    const place = {
      x: width - art.side - art.size,
      y: start + room - art.bottom - art.size,
    }
    const words = {
      what: 'text',
      x: SIDE,
      colour: half === 0 ? pen : INK,
      align: 'left',
    } as const
    drawn.push(
      // The drawings have the pen of their own colour, so on paper they bring it with them.
      { what: 'box', ...place, width: art.size, height: art.size, colour: field },
      { what: 'art', picture: text.pictures[half], ...place, size: art.size },
      {
        ...words,
        text: half === 0 ? text.saying : text.hearing,
        font: 'sans',
        size: LABEL.size,
        weight: 600,
        y: start + LABEL.top,
      }
    )
    linesAt(quotes[half], size, measure, width).forEach((line, at) =>
      drawn.push({
        ...words,
        text: line,
        font: 'serif',
        size,
        weight: 500,
        y: start + LABEL.top + QUOTE.gap + (at + 1) * size * QUOTE.height,
      })
    )
  }

  const small = { what: 'text', font: 'sans', size: 36, colour: INK, y: end + 142 } as const
  drawn.push(
    {
      what: 'text',
      text: text.question,
      font: 'sans',
      size: 56,
      weight: 600,
      colour: SEAL,
      x: SIDE,
      y: end + 80,
      align: 'left',
    },
    { ...small, text: text.from, weight: 400, x: SIDE, align: 'left' },
    { ...small, text: text.site, weight: 600, x: width - SIDE, align: 'right' }
  )
  return { width, height, drawn }
}
