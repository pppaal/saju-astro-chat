/**
 * The picture of a table, 1200 by 630: what a chat shows for the link. Drawn from our own ink animals and our own fonts,
 * without a network call. In a chat it is only as wide as four fingers, so two things must be readable there: the question,
 * and who is in ink already. English only, because the ink fonts have no Hangul.
 */
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { groupSvg, svgUri, type Inks } from '@/lib/social/cardDesign/ink/art/svg'
import { animalSvg } from '@/lib/social/cardDesign/ink/art/zodiac'
import { FONT, INK, INK_3, PAPER, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import { peopleOf, topWords, type Seats } from './table'
import { looksRight, PICTURE_SIZE, TABLE_COLUMNS, TABLE_PLACES, TABLE_ROWS } from './tableLayout'
import { YEAR_ANIMALS, type YearAnimal } from './types'

/** The drawing on its square sheet: x, y, width, height. The same crops as scripts/site/ink-art.ts (a test compares them). */
export const CROPS: Record<YearAnimal, readonly [number, number, number, number]> = {
  rat: [63, 193, 508, 357],
  ox: [54, 124, 475, 376],
  tiger: [13, 169, 581, 325],
  rabbit: [51, 84, 476, 412],
  dragon: [42, 45, 553, 435],
  snake: [32, 171, 485, 334],
  horse: [89, 85, 376, 425],
  goat: [91, 89, 361, 458],
  monkey: [113, 138, 435, 359],
  rooster: [82, 86, 486, 410],
  dog: [46, 127, 460, 373],
  pig: [43, 164, 513, 337],
}

/** Somebody sits there: two inks. An empty seat: a shadow on the paper. */
const THERE: Inks = { ink: INK, accent: SEAL, paper: PAPER }
const EMPTY: Inks = { ink: '#cdc5b6', accent: '#e0d9ca', paper: PAPER }
/** The table top, a little lighter than the paper around it. */
const TABLE_TOP = '#f9f5ec'

/** Some apps cut a little off the top and the bottom. */
const EDGE = 16
const CELL = {
  width: PICTURE_SIZE.width / TABLE_COLUMNS,
  height: (PICTURE_SIZE.height - 2 * EDGE) / TABLE_ROWS,
}
/** Every animal covers about the same area, whatever its shape. */
const AREA = 176 * 126

/** One animal in the middle of its place. */
function animalAt(animal: YearAnimal, there: boolean): string {
  const [x, y, w, h] = CROPS[animal]
  const [column, row] = TABLE_PLACES[animal]
  const scale = Math.min(Math.sqrt(AREA / (w * h)), (CELL.height - 8) / h)
  const width = Math.round(w * scale)
  const height = Math.round(h * scale)
  const left = Math.round((column + 0.5) * CELL.width - width / 2)
  const top = Math.round(EDGE + (row + 0.5) * CELL.height - height / 2)
  const drawing = animalSvg(animal, there ? THERE : EMPTY).replace(
    /^<svg[^>]*>/,
    `<svg x="${left}" y="${top}" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}">`
  )
  return looksRight(animal)
    ? `<g transform="translate(${2 * left + width} 0) scale(-1 1)">${drawing}</g>`
    : drawing
}

/** The picture as an element for next/og, together with pictureFonts() and PICTURE_SIZE. */
export function tablePicture(seats: Seats) {
  const { big, small } = topWords(seats)
  // Before anybody sits down, all twelve are in ink: one of them is yours.
  const animals = YEAR_ANIMALS.map((animal) =>
    animalAt(animal, seats.length === 0 || seats.includes(animal))
  )
  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: '100%',
        height: '100%',
        background: PAPER,
        color: INK,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not into a page */}
      <img
        src={svgUri(groupSvg(PICTURE_SIZE.width, PICTURE_SIZE.height, animals))}
        width={PICTURE_SIZE.width}
        height={PICTURE_SIZE.height}
        alt=""
        style={{ position: 'absolute', left: 0, top: 0 }}
      />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'absolute',
          left: CELL.width + 4,
          top: EDGE + CELL.height + 4,
          width: CELL.width * 2 - 8,
          height: CELL.height * 2 - 8,
          border: `4px solid ${INK}`,
          borderRadius: 16,
          background: TABLE_TOP,
          fontFamily: FONT.serif,
        }}
      >
        {big.en.map((line) => (
          <div key={line} style={{ display: 'flex', fontSize: 100, lineHeight: 0.96, color: SEAL }}>
            {line}
          </div>
        ))}
        <div style={{ display: 'flex', marginTop: 12, fontSize: 44, lineHeight: 1.1 }}>
          {small.en}
        </div>
      </div>
      {/* On the rim, for a picture that somebody saves: a chat writes the address under the picture anyway. */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          position: 'absolute',
          left: CELL.width,
          top: EDGE + CELL.height * 3 - 21,
          width: CELL.width * 2,
          fontFamily: FONT.sans,
          fontSize: 24,
          lineHeight: 1.2,
          color: INK_3,
        }}
      >
        <div style={{ display: 'flex', padding: '0 12px', background: PAPER }}>destinypal.com</div>
      </div>
      {YEAR_ANIMALS.filter((animal) => peopleOf(seats, animal) > 1).map((animal) => {
        const [column, row] = TABLE_PLACES[animal]
        return (
          <div
            key={animal}
            style={{
              display: 'flex',
              position: 'absolute',
              right: PICTURE_SIZE.width - (column + 1) * CELL.width + 14,
              top: EDGE + row * CELL.height + 6,
              padding: '1px 12px 5px',
              borderRadius: 6,
              background: INK,
              color: PAPER,
              fontFamily: FONT.sans,
              fontWeight: 600,
              fontSize: 40,
            }}
          >
            {`×${peopleOf(seats, animal)}`}
          </div>
        )
      })}
    </div>
  )
}

export const pictureFonts = inkFonts
