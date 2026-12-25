/** What the report page says: names for everything the engine compares, and sentences cut in the right place. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { typeset } from '@/lib/report/facts/labels'
import { areaName, firstSentence, KNOWN_AREAS } from '@/lib/report/facts/themeFacts'
import { verdictOf } from '@/lib/report/facts/typeFacts'
import { wordFacts } from '@/lib/report/facts/wordFacts'

describe('the things saju and the stars are compared on', () => {
  it('all have a plain name, also the ones the engine learned last', () => {
    const adapter = readFileSync('src/components/report/integrated/adapter.ts', 'utf8')
    const table = adapter.slice(adapter.indexOf('const CAT:')).split(/\n {2}\}/)[0]
    const keys = [...table.matchAll(/^ {4}(\w+): \{/gm)].map(([, key]) => key)
    expect(keys.length).toBeGreaterThan(15)
    expect(KNOWN_AREAS).toEqual(expect.arrayContaining(keys))
  })

  it('keep the engine’s own word when there is no plain one yet', () => {
    expect(areaName({ key: 'wealth', category: 'Wealth Capacity' }, 'en')).toBe('Money')
    expect(areaName({ key: 'new' as never, category: 'Something new' }, 'en')).toBe('Something new')
  })
})

describe('the first sentence', () => {
  it.each([
    ['One. Two. Three.', 'One.', 'Two. Three.'],
    ['Only one.', 'Only one.', ''],
    ['At 3.5 degrees it works. More.', 'At 3.5 degrees it works.', 'More.'],
    [
      'Inner (e.g. calm. Really.) and outer. More.',
      'Inner (e.g. calm. Really.) and outer.',
      'More.',
    ],
    ['You say "yes." Then you go.', 'You say "yes."', 'Then you go.'],
    ['둘 다 같아요. 그래서 좋아요.', '둘 다 같아요.', '그래서 좋아요.'],
  ])('of %j', (text, first, rest) => {
    expect(firstSentence(text)).toEqual({ first, rest })
  })
})

describe('typeset', () => {
  it('turns quotes, dots and doubled Chinese signs into plain English writing', () => {
    expect(
      typeset(
        { a: ['It\'s "you"', 'calm · kind'], b: { c: 'Wood (木) grows', n: 3, x: null } },
        'en'
      )
    ).toEqual({ a: ['It’s “you”', 'calm, kind'], b: { c: 'Wood grows', n: 3, x: null } })
  })

  it('leaves Korean as it is', () => {
    expect(typeset({ a: '재물 · 연애' }, 'ko')).toEqual({ a: '재물 · 연애' })
  })
})

describe('sentences of the engine', () => {
  it('lose the label in front and the counted numbers', () => {
    const verdict = verdictOf(
      'A mutually complementary identity. The two systems say different things. Across several areas of life, Saju and astrology align in 5, complement in 6, clash in 1, and 2 don’t connect.'
    )
    expect(verdict).toBe('The two systems say different things.')
    expect(verdictOf()).toBe('')
  })
})

describe('the list of words', () => {
  it.each(['en', 'ko'] as const)(
    'explains each once, without arrows and without the old page (%s)',
    (lang) => {
      const words = wordFacts(lang)
      expect(words.length).toBeGreaterThan(20)
      expect(new Set(words.map(({ term }) => term)).size).toBe(words.length)
      for (const { term, meaning } of words) {
        expect(meaning, term).not.toMatch(/[→↑①-⑳❓]|undefined/)
        expect(meaning.length, term).toBeGreaterThan(20)
      }
    }
  )
})
