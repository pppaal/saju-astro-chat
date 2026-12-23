import { describe, expect, it } from 'vitest'
import {
  breakLines,
  evenLines,
  layoutPicture,
  type Measure,
  type PictureText,
} from '@/lib/compatibility/couplePicture/layout'

/** Every letter half as wide as it is tall: close to our two fonts, and a little wider. */
const measure: Measure = (text, _font, size) => text.length * size * 0.5

const SHORT: PictureText = {
  kicker: 'The Flower and the Mountain',
  line: 'Ethan has a type, and it’s Maya.',
  why: 'Maya’s Sun lines up with Ethan’s Venus, the planet of attraction.',
  captions: ['Ethan', 'Maya'],
  pictures: ['flower', 'mountain'],
  site: 'destinypal.com',
}
const LONG: PictureText = {
  ...SHORT,
  kicker: 'The Garden and the Tall Tree',
  line: 'Bartholomew says nothing. Maria-Guadalupe says nothing. Both remember everything, until Thanksgiving.',
  why: 'Why: in saju these two birth days are one of the five classic matches.',
  captions: ['Bartholomew', 'Maria-Guadalupe'],
}

const textsOf = (layout: ReturnType<typeof layoutPicture>) =>
  layout.drawn.filter((part) => part.what === 'text')

describe('the lines of a sentence', () => {
  const wide = (text: string) => text.length

  it('are as long as they can be', () => {
    expect(breakLines('one two three four', 9, wide)).toEqual(['one two', 'three', 'four'])
    expect(breakLines('', 9, wide)).toEqual([])
  })

  it('are about equally long, so that no word stands alone at the end', () => {
    const text = 'carry a couch up four floors and still be friends by dinner.'
    expect(breakLines(text, 28, wide).at(-1)).toBe('dinner.')
    expect(evenLines(text, 28, wide)).toEqual([
      'carry a couch up four',
      'floors and still be',
      'friends by dinner.',
    ])
  })
})

describe.each(['story', 'post'] as const)('the picture for a %s', (format) => {
  it.each([
    ['short', SHORT],
    ['long names and a long sentence', LONG],
    ['no sentence, no reason', { ...SHORT, line: 'The Flower and the Mountain', why: null }],
  ])('keeps every word on the paper: %s', (_name, text) => {
    const layout = layoutPicture(format, text, measure)
    expect([layout.width, layout.height]).toEqual(format === 'story' ? [1080, 1920] : [1080, 1350])
    for (const part of textsOf(layout)) {
      const width = measure(part.text, part.font, part.size, part.weight)
      const left =
        part.align === 'left'
          ? part.x
          : part.align === 'right'
            ? part.x - width
            : part.x - width / 2
      expect(left, part.text).toBeGreaterThanOrEqual(24)
      expect(left + width, part.text).toBeLessThanOrEqual(1080 - 24)
    }
    // From top to bottom, no line on another one.
    const words = textsOf(layout).filter((part) => part.align === 'left')
    for (let i = 1; i < words.length; i++) {
      expect(words[i].y - words[i - 1].y).toBeGreaterThanOrEqual(words[i].size * 0.95)
    }
  })

  it('writes both names in the same size', () => {
    const captions = textsOf(layoutPicture(format, LONG, measure)).filter(
      (part) => part.align === 'center'
    )
    expect(captions.map((part) => part.text)).toEqual(['Bartholomew', 'Maria-Guadalupe'])
    expect(new Set(captions.map((part) => part.size)).size).toBe(1)
  })

  it('ends with our name and the address', () => {
    expect(
      textsOf(layoutPicture(format, SHORT, measure))
        .slice(-2)
        .map((part) => part.text)
    ).toEqual(['DestinyPal', 'destinypal.com'])
  })
})

it('leaves the first 250 and the last 340 pixels of a story free, where Instagram draws', () => {
  for (const text of [SHORT, LONG]) {
    for (const part of textsOf(layoutPicture('story', text, measure))) {
      expect(part.y - part.size).toBeGreaterThan(250)
      expect(part.y).toBeLessThan(1920 - 340)
    }
  }
})
