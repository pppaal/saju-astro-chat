// src/lib/social/toon/stage/heads.ts
//
// The first picture of a new list of twelve: the title and all twelve heads with their birth years. In the feed only
// this picture is seen, and with six animals on it every second reader did not find the own one. The lines stand on the
// pictures behind it. Only the writer asks for it (script.allTwelve), so the comics made before keep their pictures.
import { INK, PAPER, fill, line, roundRect, withWeight } from '../art/kit'
import { GROUND } from '../art/places'
import { TOON_ANIMALS, type Box, type ToonGround, type ToonTwelve } from '../types'
import { drawBody, drawHead, figure, headBox } from './actors'
import { bottom, right } from './geometry'
import { YEARS } from './names'
import { poster } from './poster'
import type { Layers } from './scenes'
import { block, letters, textWidth } from './text'

const COLUMNS = 4
const ROWS = 3
const NAME_SIZE = 38
/** 15 points high where the picture is 390 points wide. */
export const ALL_YEARS_SIZE = 31
/** Under the first picture: what comes behind it. */
export const LINES_BEHIND = 'A line for each of them: swipe'

const GROUNDS: readonly ToonGround[] = ['cream', 'green']

export function twelveHeads(s: ToonTwelve, full: Box): Layers {
  const title = poster(
    s.hook,
    { x: full.x + 14, y: full.y + 14, w: full.w - 28, h: 196 },
    { ground: 'sand', turn: -1.4, max: 150, min: 60 }
  )
  const problems = title.problems.map((p) => `hook: ${p}`)
  const strip = block('talk', ['Korean zodiac: find your birth year'], 35)
  const stripBox: Box = { x: full.x, y: bottom(title.box) + 12, w: full.w, h: strip.h + 24 }
  const top = bottom(stripBox)
  const w = full.w / COLUMNS
  const h = (bottom(full) - top) / ROWS
  let ink = fill(roundRect(full.x, full.y, full.w, full.h, 0), GROUND.sand)
  let words =
    title.svg +
    letters(strip, full.x + full.w / 2, stripBox.y + (stripBox.h - strip.h) / 2 + 2, {
      fill: PAPER,
    })
  TOON_ANIMALS.forEach((who, i) => {
    const column = i % COLUMNS
    const row = Math.floor(i / COLUMNS)
    const cell: Box = { x: full.x + column * w, y: top + row * h, w, h }
    const most = (w - 16) / textWidth('shout', who.toUpperCase(), 1)
    const name = block('shout', [who.toUpperCase()], Math.min(NAME_SIZE, Math.floor(most)))
    const years = block('talk', [YEARS[who]], ALL_YEARS_SIZE)
    const low = name.h + years.h + 15
    // the head fills what is left above the name
    const face = s.lines[who]?.face ?? 'calm'
    const flat = figure({ who, face }, 0, 0, 1)
    const head = headBox(flat)
    const size = Math.min((w - 10) / head.w, (h - low - 6) / head.h)
    const f = figure(
      { who, face },
      cell.x + w / 2 - (head.x + head.w / 2) * size,
      cell.y + h - low - (head.y + head.h) * size,
      size
    )
    const id = `head${i}`
    const box = roundRect(cell.x, cell.y, cell.w, cell.h, 0)
    ink +=
      `<clipPath id="${id}"><path d="${box}"/></clipPath><g data-head="${who}" clip-path="url(#${id})">` +
      fill(box, GROUND[GROUNDS[(column + row) % 2]]) +
      withWeight(0.8, () => drawBody(f) + drawHead(f, [0, 0])) +
      `</g>`
    const at = bottom(cell) - 10 - years.h
    words +=
      letters(name, cell.x + w / 2, at - 7 - name.h, {
        fill: INK,
        edge: { color: PAPER, width: 7 },
      }) + letters(years, cell.x + w / 2, at, { fill: INK, edge: { color: PAPER, width: 7 } })
  })
  ink += fill(roundRect(stripBox.x, stripBox.y, stripBox.w, stripBox.h, 0))
  let grid = ''
  for (let r = 1; r < ROWS; r++) grid += `M${full.x} ${top + r * h}H${right(full)}`
  for (let c = 1; c < COLUMNS; c++) grid += `M${full.x + c * w} ${top}V${bottom(full)}`
  ink += line(grid, INK, 8)
  return { ink, letters: words, problems, who: [...TOON_ANIMALS] }
}
