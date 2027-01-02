/**
 * Every sentence of the example card, whatever the calculation says: it passes the same rules as every post, fits
 * into the picture, and speaks of nothing that would be wrong on another day.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import type { KindId } from '@/lib/calendar-engine/plain/plainTypes'
import { kindTitle } from '@/lib/calendar-engine/plain/dayKinds'
import { productPage } from '@/lib/social/product/picture'
import type { ProductArt, ProductCard } from '@/lib/social/product/types'
import {
  CARD_PEOPLE,
  CARD_SAYINGS,
  captionsOf,
  clockName,
  linesOf,
  mainMonth,
  PRODUCT_REPLIES,
  jokeOf,
  sayingsOf,
  secondFace,
  type ProductValues,
} from '@/lib/social/product/words'
import { bannedHits, copySafetyHits } from '@/lib/social/publicTextRules'
import { textWidth } from '@/lib/social/toon/stage/text'
import { tarotDeck } from '@/lib/tarot/data'

const KINDS: readonly KindId[] = [
  'date',
  'family',
  'friends',
  'work',
  'project',
  'favor',
  'talk',
  'chores',
  'paper',
  'study',
  'sport',
  'travel',
  'rest',
]
const AREAS = ['you', 'people', 'work', 'home', 'making'] as const
const GRADES = ['Takes some work', 'A solid match', 'A strong match', 'A rare match'] as const

/** Every kind of result: all kinds of days on the longest weekday, all areas in the longest month, all scores. */
const VALUES: ProductValues[] = [
  ...KINDS.flatMap((kind) =>
    ['2027-09-29', '2027-01-09', '2027-03-04'].map(
      (best): ProductValues => ({
        product: 'calendar',
        values: {
          best,
          kind,
          title: kindTitle(kind, 'best', 'do', false, 'en'),
          good: 11,
          easy: 10,
        },
      })
    )
  ),
  ...AREAS.flatMap((area) =>
    [
      ['2027-09-08', '2027-10-07'],
      ['2027-02-04', '2027-03-04'],
      ['2027-11-30', '2027-12-31'],
    ].map(([from, to]): ProductValues => ({ product: 'year', values: { from, to, area } }))
  ),
  ...[41, 58, 60, 67, 68, 77, 78, 99].map(
    (score, i): ProductValues => ({
      product: 'couple',
      values: {
        score,
        grade: GRADES[i % 4],
        best: { label: 'Chemistry', score: 100 },
        low: { label: 'Affection', score: 44 },
      },
    })
  ),
  ...CARD_SAYINGS.map((c): ProductValues => {
    const card = tarotDeck.find((t) => t.id === c.id)
    if (!card) throw new Error(`no card ${c.id}`)
    return {
      product: 'card',
      values: {
        id: c.id,
        name: card.name,
        reversed: c.reversed,
        keywords: (c.reversed ? card.reversed : card.upright).keywords.slice(0, 3),
      },
    }
  }),
]

const ART: Record<ProductCard['product'], ProductArt> = {
  calendar: {
    kind: 'month',
    name: 'September',
    firstDow: 5,
    marks: Array.from({ length: 31 }, (_, i) => (i === 28 ? 'b' : i % 3 ? '-' : 'g')),
  },
  year: {
    kind: 'year',
    first: 1,
    word: 'people',
    weeks: [
      { from: 7.2, to: 8.2, lit: true },
      { from: 9, to: 10, lit: false },
    ],
  },
  couple: {
    kind: 'couple',
    score: 58,
    bars: [
      { label: 'Chemistry', score: 100 },
      { label: 'Affection', score: 88 },
      { label: 'Values', score: 44 },
    ],
  },
  card: { kind: 'card', card: 11, reversed: false },
}
const WHO: Record<ProductCard['product'], string> = {
  calendar: 'Born September 28, 2000, in Salt Lake City',
  year: 'Born September 28, 2000, in Salt Lake City',
  couple: 'Born September 2000 and September 1998',
  card: 'A made-up visitor',
}

const cardsOf = (v: ProductValues): ProductCard[] =>
  [false, true].flatMap((quiet) =>
    sayingsOf(v, 0, quiet).map((s, i) => ({
      product: v.product,
      who: WHO[v.product],
      title: s.text,
      lines: linesOf(v, i),
      alt: '',
      art: ART[v.product],
      actors:
        v.product === 'couple'
          ? [
              { who: 'dragon', face: s.face },
              { who: 'ox', face: secondFace(s.face) },
            ]
          : [{ who: 'dragon', face: s.face }],
    }))
  )
const ALL = VALUES.flatMap((v) => cardsOf(v).map((card) => ({ v, card })))

describe('the tables of the example card', () => {
  it('have at least three things to say for every kind of day, every area and every score', () => {
    for (const v of VALUES) {
      const n = sayingsOf(v, 0, false).length
      expect(n, JSON.stringify(v)).toBeGreaterThanOrEqual(v.product === 'card' ? 1 : 3)
    }
  })

  it('in May nobody asks: no title starts with "May I", and there is still enough to say', () => {
    for (const area of AREAS) {
      const v: ProductValues = {
        product: 'year',
        values: { from: '2027-05-06', to: '2027-05-30', area },
      }
      const titles = [0, 1, 2, 3, 4, 5].map((n) => sayingsOf(v, n, false)[0].text)
      for (const t of titles) expect(t).toMatch(/^May(?! I\b)/)
      expect(new Set(titles).size, area).toBeGreaterThanOrEqual(3)
    }
  })

  it('speak like somebody would', () => {
    for (const { card } of ALL) {
      expect(card.lines.join(' ')).not.toMatch(/makes (?:an)?other|is another draw|The topic in/i)
      expect(card.lines.join(' ')).not.toMatch(/\bMost: |\bLeast: /)
    }
  })

  it('the second and the third sentence stand in one row each, so the drawing keeps its room', () => {
    for (const { v, card } of ALL) {
      // the keywords of a tarot card are not ours, two cards have long ones
      for (const line of card.lines.slice(v.product === 'card' ? 2 : 1)) {
        expect(textWidth('talk', line, 32), line).toBeLessThanOrEqual(710)
      }
    }
  })

  it('start with another title each day and keep the order of the table', () => {
    const v = VALUES[0]
    const first = [0, 1, 2, 3].map((n) => sayingsOf(v, n, false)[0].text)
    expect(new Set(first).size).toBeGreaterThan(2)
    expect(sayingsOf(v, 5, false)).toEqual(sayingsOf(v, 5, false))
  })

  it('the joke is the same whatever month, day or number stands in it', () => {
    expect(jokeOf('May: me, me, me')).toBe(jokeOf('July: me, me, me'))
    expect(jokeOf('Sunday I bring the potato salad')).toBe('I bring the potato salad')
    expect(jokeOf('64. We round up.')).toBe(jokeOf('61. We round up.'))
    expect(jokeOf('May is mine')).not.toBe(jokeOf('May is about me'))
  })

  it('a solemn day gets the plain fact and a calm face', () => {
    for (const v of VALUES) {
      const quiet = sayingsOf(v, 3, true)
      expect(quiet).toHaveLength(1)
      expect(quiet[0].face).toBe('calm')
    }
    expect(sayingsOf(VALUES[0], 3, true)[0].text).toBe('Wednesday the 29th')
  })

  it('pass the rules of every post, on holidays too', () => {
    for (const { card } of ALL) {
      for (const text of [card.title, ...card.lines]) {
        const field = text === card.title
        expect(bannedHits(text, { field }), text).toEqual([])
        expect(copySafetyHits(text, { field }), text).toEqual([])
        expect(copySafetyHits(text, { field, onHoliday: true }), text).toEqual([])
      }
    }
  })

  it('fit into the picture with letters of the font, none too small', () => {
    for (const { card } of ALL) {
      const page = productPage(card)
      expect(page.problems, card.title).toEqual([])
      expect(page.said).toContain('EXAMPLE')
      for (const line of card.lines) expect(page.said).toContain(line)
    }
  })

  it('no money, no advice, nothing about the reader', () => {
    for (const { card } of ALL) {
      const text = [card.title, ...card.lines].join(' ')
      expect(text).not.toMatch(/[$€£]|\b(price|credits?|buy|free trial|should|must|will)\b/i)
      // the made-up person talks about the own day, never about the reader's
      expect(card.title).not.toMatch(/\b(your|you are|you’re|you'll|you’ll|you have)\b/i)
      expect(text).not.toMatch(/undefined|null|NaN|\{/)
    }
  })

  it('only the 2027 card says 2027', () => {
    for (const { v, card } of ALL) {
      const caption = JSON.stringify(captionsOf(v.product, card, 'X.', 1))
      const text = [card.title, ...card.lines, caption].join(' ')
      expect(text.includes('2027'), card.title).toBe(v.product === 'year')
    }
  })
})

describe('the captions', () => {
  it('say "example" first, name the person, and carry an address only on Instagram', () => {
    for (const { v, card } of ALL) {
      for (const n of [0, 1, 2, 3, 4]) {
        const c = captionsOf(v.product, card, 'A made-up woman, born May 14, 1994.', n)
        for (const text of [c.threads, c.instagram]) {
          expect(text.split('\n')[0]).toMatch(/\bexample\b/i)
          expect(text).toContain('A made-up woman')
          expect(bannedHits(text), text).toEqual([])
          expect(copySafetyHits(text), text).toEqual([])
        }
        expect(c.threads).not.toMatch(/destinypal|http|#/i)
        expect(c.threads.length).toBeLessThan(400)
        expect(c.instagram).toMatch(/destinypal\.com\/[a-z0-9/]+$/)
        expect(c.tags).toHaveLength(4)
        expect(c.tags.every((t) => /^[a-z0-9]+$/.test(t))).toBe(true)
      }
    }
  })

  it('the couple card says what its big number is, and no caption says who it is twice', () => {
    for (const v of VALUES.filter((v) => v.product === 'couple')) {
      expect(linesOf(v, 0)[0]).toBe(`Match score: ${v.values.score} of 100. ${v.values.grade}.`)
    }
    for (const v of VALUES.filter((v) => v.product === 'card')) {
      for (let n = 0; n < 3; n++) {
        const { threads } = captionsOf('card', { lines: linesOf(v, n) }, CARD_PEOPLE, n)
        expect(threads.match(/made-up visitor/g)).toHaveLength(1)
      }
    }
  })

  it('the replies with the link name no price and pass the rules', () => {
    for (const text of Object.values(PRODUCT_REPLIES).flat()) {
      expect(bannedHits(text), text).toEqual([])
      expect(copySafetyHits(text), text).toEqual([])
      expect(text).toMatch(/free/i)
    }
  })
})

describe('small words', () => {
  it('clock and month', () => {
    expect([clockName('00:05'), clockName('12:00'), clockName('19:40')]).toEqual([
      '12:05 a.m.',
      '12:00 p.m.',
      '7:40 p.m.',
    ])
    // the month with most of the days gives the title its name
    expect(mainMonth('2027-05-05', '2027-06-04')).toBe('2027-05-05')
    expect(mainMonth('2027-05-25', '2027-06-20')).toBe('2027-06-20')
    expect(mainMonth('2027-06-05', '2027-06-27')).toBe('2027-06-05')
  })
})
