/**
 * The picture of the example card: real JPEG files in the size of our posts, with the word "Example" on each, drawn by
 * code alone. What the card says is what the picture says.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { productPage, productPictureJpeg } from '@/lib/social/product/picture'
import type { ProductCard } from '@/lib/social/product/types'

const CARDS: ProductCard[] = [
  {
    product: 'calendar',
    who: 'Born April 23, 1987, in Miami',
    title: 'Thursday I flirt',
    lines: ['Best day for a date: Thursday, January 21.', '9 good days.', 'Other dates for you.'],
    alt: '',
    art: {
      kind: 'month',
      name: 'January',
      firstDow: 5,
      marks: Array.from({ length: 31 }, (_, i) => (i === 20 ? 'b' : i % 4 ? '-' : 'g')),
    },
    actors: [{ who: 'rabbit', face: 'love' }],
  },
  {
    product: 'year',
    who: 'Born November 15, 1992, in Houston',
    title: 'February I answer all emails',
    lines: ['First key weeks of 2027: February 3 to March 4.', 'The topic: work.', 'Other weeks.'],
    alt: '',
    art: {
      kind: 'year',
      first: 1,
      word: 'work',
      weeks: [
        { from: 0.07, to: 1.13, lit: true },
        { from: 5.1, to: 6, lit: false },
      ],
    },
    actors: [{ who: 'monkey', face: 'deadpan' }],
  },
  {
    product: 'couple',
    who: 'Born October 1986 and May 2001',
    title: '73. I had less in math.',
    lines: ['Match score: 73 of 100. A solid match.', 'Most: affection, 96.', 'Another number.'],
    alt: '',
    art: {
      kind: 'couple',
      score: 73,
      bars: [
        { label: 'Affection', score: 96 },
        { label: 'Future', score: 90 },
        { label: 'Values', score: 51 },
      ],
    },
    actors: [
      { who: 'tiger', face: 'smug' },
      { who: 'snake', face: 'deadpan' },
    ],
  },
  {
    product: 'card',
    who: 'A made-up visitor',
    title: 'I found my keys.',
    lines: ['Card of the day: The Chariot.', 'Keywords: control, willpower.', 'Another card.'],
    alt: '',
    art: { kind: 'card', card: 7, reversed: false },
    actors: [{ who: 'pig', face: 'grin' }],
  },
]

describe('the picture of an example card', () => {
  it.each(CARDS.map((c) => [c.product, c] as const))(
    '%s: a JPEG in the size of our posts, ink on paper',
    async (_product, card) => {
      const jpeg = await productPictureJpeg(card)
      if (!jpeg) throw new Error('no picture')
      const meta = await sharp(jpeg).metadata()
      expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1350])
      expect(jpeg.length).toBeGreaterThan(60_000)
      expect(jpeg.length).toBeLessThan(4_000_000)
      // the strip with the word "Example" is red, in the lower part of every card
      const { data, info } = await sharp(jpeg)
        .extract({ left: 340, top: 1225, width: 400, height: 50 })
        .raw()
        .toBuffer({ resolveWithObject: true })
      let red = 0
      for (let i = 0; i < data.length; i += info.channels) {
        if (data[i] > 150 && data[i + 1] < 90 && data[i + 2] < 90) red++
      }
      expect(red / (info.width * info.height)).toBeGreaterThan(0.4)
    },
    60_000
  )

  it.each(CARDS.map((c) => [c.product, c] as const))(
    '%s: every sentence, the name and the word "Example" stand in it',
    (_product, card) => {
      const page = productPage(card)
      expect(page.problems).toEqual([])
      expect(page.said).toEqual([card.title, ...card.lines, 'EXAMPLE', card.who])
    }
  )

  it('the same card is the same drawing', () => {
    for (const card of CARDS) expect(productPage(card)).toEqual(productPage(card))
  })

  it('says what does not fit or has no letter', () => {
    const [card] = CARDS
    expect(productPage({ ...card, who: '한글 name' }).problems).not.toEqual([])
    expect(productPage({ ...card, who: 'a name '.repeat(20) }).problems).toContain(
      'the name is too long'
    )
    expect(productPage({ ...card, title: 'word '.repeat(40) }).problems).not.toEqual([])
    expect(productPage({ ...card, lines: ['long words '.repeat(20)] }).problems).toContain(
      'a sentence is too long'
    )
  })

  it('needs no chart engine: the picture route is not built with the star files', () => {
    for (const file of ['picture', 'words', 'types']) {
      const code = readFileSync(join(process.cwd(), `src/lib/social/product/${file}.ts`), 'utf8')
      const loads = [...code.matchAll(/^import (?!type)[^;]*?from '([^']+)'/gms)].map((m) => m[1])
      expect(
        loads.filter((l) => /facts|calendar-engine|astrology|\/saju|destiny|\.\/post/.test(l)),
        file
      ).toEqual([])
    }
  })
})
