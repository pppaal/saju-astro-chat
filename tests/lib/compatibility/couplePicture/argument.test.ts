import { describe, expect, it } from 'vitest'
import {
  layoutArgument,
  type ArgumentPictureText,
} from '@/lib/compatibility/couplePicture/argument'
import type { Drawn, Measure } from '@/lib/compatibility/couplePicture/layout'
import { argumentPictureText } from '@/lib/compatibility/couplePicture/text'
import { ARGUE_REPLIES, ARGUE_SCENES } from '@/lib/compatibility/coupleReport/text/argue'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { CRUSH, DATING, FRIENDS, UNDER18 } from '../../../components/compatibility/couple/fixtures'

/** A little wider than our fonts: Latin letters half as wide as high, Korean ones as wide as high. */
const measure: Measure = (text, _font, size) =>
  [...text].reduce((sum, letter) => sum + (/[가-힣]/.test(letter) ? 1 : 0.5), 0) * size

const words = (locale: 'en' | 'ko') => {
  const { saying, hearing, question, from } = COUPLE_WORDS[locale].argumentPicture
  return { locale, saying, hearing, question, from, site: 'example.com' }
}

/** Each sentence the picture can show with everything the other one can hear in it, in both languages. */
const PAIRS = [...Object.values(ARGUE_SCENES), ...Object.values(ARGUE_REPLIES)]
  .flat()
  .flatMap(({ says, hears }) =>
    [hears.quick, hears.slow].flatMap((heard) => [
      { locale: 'en' as const, says: says[0], hears: heard[0] },
      { locale: 'ko' as const, says: says[1], hears: heard[1] },
    ])
  )
const textFor = ({ locale, says, hears }: (typeof PAIRS)[number]): ArgumentPictureText => {
  const { locale: _, ...rest } = words(locale)
  return { ...rest, says, hears, pictures: ['candle', 'garden'] }
}

describe.each(['story', 'post'] as const)('the picture of the argument for a %s', (format) => {
  it('has room for every sentence of the tables, clear of the drawings and of each other', () => {
    for (const pair of PAIRS) {
      const { width, height, drawn } = layoutArgument(format, textFor(pair), measure)
      const said = `${pair.says} / ${pair.hears}`
      expect([width, height]).toEqual(format === 'story' ? [1080, 1920] : [1080, 1350])
      const texts = drawn.filter((part) => part.what === 'text')
      const art = drawn.filter((part) => part.what === 'art')
      expect(art).toHaveLength(2)
      const boxOf = (part: Extract<Drawn, { what: 'text' }>) => {
        const wide = measure(part.text, part.font, part.size, part.weight)
        const left = part.align === 'right' ? part.x - wide : part.x
        return {
          left,
          right: left + wide,
          top: part.y - part.size * 0.75,
          bottom: part.y + part.size * 0.22,
        }
      }
      const boxes = texts.map(boxOf)
      boxes.forEach((box, i) => {
        expect(box.left, said).toBeGreaterThanOrEqual(60)
        expect(box.right, said).toBeLessThanOrEqual(1080 - 60)
        for (const { x, y, size } of art) {
          const apart =
            box.right <= x || box.left >= x + size || box.bottom <= y || box.top >= y + size
          expect(apart, `${said} on a drawing`).toBe(true)
        }
        for (const other of boxes.slice(i + 1)) {
          const apart =
            box.bottom <= other.top ||
            other.bottom <= box.top ||
            box.right <= other.left ||
            other.right <= box.left
          expect(apart, `${said}: two lines on each other`).toBe(true)
        }
        if (format === 'story') {
          expect(box.top, said).toBeGreaterThan(250)
          expect(box.bottom, said).toBeLessThan(1920 - 340)
        }
      })
      const quotes = texts.filter(({ font }) => font === 'serif')
      expect(quotes.map(({ text }) => text).join(' ')).toBe(`${pair.says} ${pair.hears}`)
      expect(new Set(quotes.map(({ size }) => size)).size, 'one size for both').toBe(1)
      expect(quotes[0].size, said).toBeGreaterThanOrEqual(76)
    }
  })

  it('has what is heard in a dashed frame on paper, and nothing of the other half in it', () => {
    for (const pair of PAIRS) {
      const { drawn } = layoutArgument(format, textFor(pair), measure)
      const [frame, ...others] = drawn.filter((part) => part.what === 'frame')
      expect(others).toEqual([])
      const texts = drawn.filter((part) => part.what === 'text')
      const inFrame = texts.filter(({ y }) => y > frame.y && y < frame.y + frame.height)
      const { hearing } = words(pair.locale)
      expect(inFrame.map(({ text }) => text).join(' ')).toBe(`${hearing} ${pair.hears}`)
    }
  })

  it('never has a name, a birthday or any digit on it', () => {
    for (const pair of PAIRS) {
      expect(JSON.stringify(textFor(pair))).not.toMatch(/\d/)
    }
    for (const report of [DATING, FRIENDS]) {
      for (const locale of ['en', 'ko'] as const) {
        const text = argumentPictureText(report, words(locale))
        expect(text).not.toBeNull()
        expect(JSON.stringify(text)).not.toMatch(/\d|Maya|Ethan|마야|이선/)
      }
    }
  })
})

it('gives each half the colour and the drawing of the one it is about', () => {
  const text = argumentPictureText(DATING, words('en'))
  expect(text).toMatchObject({
    saying: 'One of us says',
    says: 'It’s fine.',
    hearing: 'The other hears',
    hears: 'Guess what you did.',
    question: 'Which one are you?',
    // Maya, the second of the two, speaks.
    pictures: ['mountain', 'flower'],
    from: 'Read from two birthdays',
  })
})

it('does not exist for a crush, under 18, or in a report from before', () => {
  const old = { picture: { ...DATING.picture, argument: undefined as never } }
  for (const report of [CRUSH, UNDER18, old]) {
    expect(argumentPictureText(report, words('en'))).toBeNull()
  }
})
