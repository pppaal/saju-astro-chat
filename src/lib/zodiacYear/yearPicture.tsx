/**
 * The pictures behind the hub and the twelve animal pages, 1200 by 630: what a chat or a feed shows for the link. Same
 * paper, ink and drawings as the pages. In a chat it is only as wide as four fingers, so three things must be readable
 * there: whose page it is, which year, and the shape of that year. English only, because the ink fonts have no Hangul.
 */
import type { ReactNode } from 'react'
import { ImageResponse } from 'next/og'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { svgUri } from '@/lib/social/cardDesign/ink/art/svg'
import { animalSvg } from '@/lib/social/cardDesign/ink/art/zodiac'
import { FONT, INK, INK_2, INK_3, PAPER, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import { ANIMAL_NAMES } from './animals'
import { animalYearFacts, yearFacts } from './facts'
import { leafText, listText } from './format'
import { PICTURE_SIZE } from './tableLayout'
import { CROPS } from './tablePicture'
import type { AnimalYearFacts, Grade, YearAnimal, YearFacts } from './types'

/** The address changes with the year (pictureOf in searchData.ts), so a picture never has to change. */
const KEEP = 'public, max-age=31536000, s-maxage=31536000, immutable'
const SITE = 'destinypal.com/korean-zodiac'
const SHEET = '#f8f3e8'

/** The drawing, as large as the box allows, standing on its lower edge. */
function Drawing({ animal, width, height }: { animal: YearAnimal; width: number; height: number }) {
  const [x, y, w, h] = CROPS[animal]
  const scale = Math.min(width / w, height / h)
  const svg = animalSvg(animal, { ink: INK, accent: SEAL, paper: PAPER }).replace(
    /^<svg[^>]*>/,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">`
  )
  return (
    <div
      style={{ display: 'flex', width, height, alignItems: 'flex-end', justifyContent: 'center' }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a picture, not into a page */}
      <img src={svgUri(svg)} width={Math.round(w * scale)} height={Math.round(h * scale)} alt="" />
    </div>
  )
}

function Sheet({
  animal,
  title,
  children,
}: {
  animal: YearAnimal
  title: readonly string[]
  children: ReactNode
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        height: '100%',
        padding: '44px 64px',
        background: PAPER,
        color: INK,
        fontFamily: FONT.sans,
      }}
    >
      <Drawing animal={animal} width={440} height={500} />
      <div style={{ display: 'flex', flexDirection: 'column', width: 580 }}>
        {title.map((line) => (
          <div
            key={line}
            style={{
              display: 'flex',
              fontFamily: FONT.serif,
              fontSize: 104,
              lineHeight: 1,
              letterSpacing: -2,
              whiteSpace: 'nowrap',
            }}
          >
            {line}
          </div>
        ))}
        {children}
        <div style={{ display: 'flex', marginTop: 26, fontSize: 28, color: INK_3 }}>{SITE}</div>
      </div>
    </div>
  )
}

const BAR: Record<Grade, number> = { 1: 26, 2: 48, 3: 72, 4: 100, 5: 128 }

/** The same twelve strokes as on the page (components/zodiacYear/Glance.tsx). */
function Strokes({ months, daysToUse, dayToGoEasy }: AnimalYearFacts) {
  const best = daysToUse.map(({ month }) => month)
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        height: 132,
        marginTop: 30,
        borderBottom: `4px solid ${INK}`,
      }}
    >
      {months.map(({ grade }, place) => {
        const colour = best.includes(place) ? SEAL : INK
        return (
          <div
            key={place}
            style={{
              display: 'flex',
              width: 28,
              height: BAR[grade],
              border: `4px solid ${colour}`,
              borderBottomWidth: 0,
              borderRadius: '5px 4px 0 0',
              background: place === dayToGoEasy.month ? PAPER : colour,
            }}
          />
        )
      })}
    </div>
  )
}

function animalPicture(animal: YearAnimal, year: number) {
  const facts = animalYearFacts(animal, year)
  const best = facts.daysToUse.map(({ month }) => {
    const { day } = facts.months[month].starts.newYork
    const name = leafText(day, 'en').month
    return day.startsWith(`${year}`) ? name : `${name} ${day.slice(0, 4)}`
  })
  const line = `Best in ${listText(best, 'en')}`
  return (
    <Sheet animal={animal} title={[`The ${ANIMAL_NAMES[animal].en}`, `in ${year}`]}>
      <Strokes {...facts} />
      {/* With the next year's number in it, the line is longer than the twelve strokes above it. */}
      <div
        style={{
          display: 'flex',
          marginTop: 16,
          fontSize: line.length > 26 ? 40 : 44,
          color: INK_2,
          whiteSpace: 'nowrap',
        }}
      >
        {line}
      </div>
    </Sheet>
  )
}

function hubPicture({ animal, year, startsSaju, china, korea }: YearFacts) {
  const leaves = [
    { day: startsSaju.newYork.day, note: 'Saju' },
    { day: china.first, note: 'US, China' },
    { day: korea.first, note: 'Korea' },
  ]
  return (
    <Sheet animal={animal} title={['Year of the', `${ANIMAL_NAMES[animal].en} ${year}`]}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 30 }}>
        {leaves.map(({ day, note }) => {
          const { month, date } = leafText(day, 'en')
          return (
            <div
              key={note}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 180 }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  width: '100%',
                  border: `4px solid ${INK}`,
                  borderRadius: 8,
                  overflow: 'hidden',
                  background: SHEET,
                  fontFamily: FONT.serif,
                  fontSize: 62,
                  lineHeight: 1,
                  whiteSpace: 'nowrap',
                }}
              >
                <div style={{ display: 'flex', width: '100%', height: 16, background: SEAL }} />
                <div style={{ display: 'flex', padding: '16px 0 26px' }}>{`${month} ${date}`}</div>
              </div>
              <div style={{ display: 'flex', marginTop: 10, fontSize: 34, color: INK_2 }}>
                {note}
              </div>
            </div>
          )
        })}
      </div>
    </Sheet>
  )
}

/** Thirteen pictures a year. Kept in memory, so asking for one again and again costs nothing. */
const drawn = new Map<string, Promise<ArrayBuffer>>()

async function draw(page: YearAnimal | 'hub', year: number): Promise<ArrayBuffer> {
  const picture = page === 'hub' ? hubPicture(yearFacts(year)) : animalPicture(page, year)
  const png = await new ImageResponse(picture, { ...PICTURE_SIZE, fonts: inkFonts() }).arrayBuffer()
  if (png.byteLength === 0) throw new Error('The picture is empty')
  return png
}

/** Drawn to the end before we answer: a stream that breaks would be kept for a year. */
export async function yearPicture(page: YearAnimal | 'hub', year: number): Promise<Response> {
  const name = `${page}-${year}`
  const png = drawn.get(name) ?? draw(page, year)
  drawn.set(name, png)
  try {
    return new Response(await png, {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': KEEP },
    })
  } catch (error) {
    drawn.delete(name)
    throw error
  }
}
