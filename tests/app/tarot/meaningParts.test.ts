// The long card texts are cut into paragraphs. Nothing may be lost, added or changed on the way.

import { describe, expect, it } from 'vitest'
import { meaningParts } from '@/app/tarot/cards/[slug]/meaningParts'
import { tarotDeck } from '@/lib/tarot/data'

const texts = tarotDeck.flatMap((card) =>
  ([card.upright, card.reversed] as const).flatMap((side) => [
    { card: card.name, locale: 'en' as const, meaning: side.meaning },
    { card: card.name, locale: 'ko' as const, meaning: side.meaningKo ?? '' },
  ])
)

describe('meaningParts', () => {
  it('keeps every word of all 78 cards, both sides, both languages', () => {
    expect(texts).toHaveLength(312)
    for (const { card, locale, meaning } of texts) {
      const joined = meaningParts(meaning, locale)
        .map(({ about, text }) => (about ? `${about} ${text}` : text))
        .join(' ')
      expect(joined, `${card} (${locale})`).toBe(meaning)
    }
  })

  it('starts with the whole, then names at least one part of life', () => {
    for (const { card, locale, meaning } of texts) {
      const parts = meaningParts(meaning, locale)
      const where = `${card} (${locale})`
      expect(parts[0].about, where).toBeUndefined()
      expect(parts.filter((part) => part.about).length, where).toBeGreaterThanOrEqual(1)
      expect(parts.length, where).toBeGreaterThanOrEqual(3)
      expect(parts.length, where).toBeLessThanOrEqual(7)
    }
  })

  it('leaves no wall: the longest paragraph is about ten lines on a phone', () => {
    for (const { card, locale, meaning } of texts) {
      const longest = Math.max(...meaningParts(meaning, locale).map(({ text }) => text.length))
      expect(longest, `${card} (${locale})`).toBeLessThanOrEqual(locale === 'en' ? 480 : 260)
    }
  })

  it('cuts where the text turns to a part of life, and after the last of them', () => {
    expect(
      meaningParts(
        'A new start. Pack light. In love, say it first. Do it soon. In career, ask for the job. Trust yourself. Go.',
        'en'
      )
    ).toEqual([
      { text: 'A new start. Pack light.' },
      { about: 'In love,', text: 'say it first. Do it soon.' },
      { about: 'In career,', text: 'ask for the job.' },
      { text: 'Trust yourself. Go.' },
    ])
    expect(meaningParts('새로운 시작이에요. 직업에서는 물어보세요. 믿으세요.', 'ko')).toEqual([
      { text: '새로운 시작이에요.' },
      { about: '직업에서는', text: '물어보세요.' },
      { text: '믿으세요.' },
    ])
  })

  it('cuts a long paragraph between the sentences nearest to its middle', () => {
    const [short, long] = [`${'a'.repeat(99)}.`, `${'b'.repeat(249)}.`]
    expect(meaningParts([short, short, long].join(' '), 'en')).toEqual([
      { text: `${short} ${short}` },
      { text: long },
    ])
    expect(meaningParts([short, short].join(' '), 'en')).toHaveLength(1)
  })
})
