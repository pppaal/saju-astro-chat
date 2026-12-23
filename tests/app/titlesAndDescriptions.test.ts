/**
 * Titles and descriptions made from data: whole sentences, no Chinese or Korean signs in English, none twice.
 *
 * @vitest-environment node
 */
import type { Metadata } from 'next'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}))
vi.mock('next/font/local', () => ({ default: () => ({ variable: '', className: '' }) }))

import { generateMetadata as pairMeta } from '@/app/compatibility/zodiac/[pair]/page'
import { generateMetadata as animalMeta } from '@/app/fortune/[animal]/page'
import { allPairSlugs } from '@/lib/compatibility/zodiacCompat'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { firstSentences } from '@/lib/seo/firstSentences'

const textOf = ({ title, description }: Metadata) => ({
  title: typeof title === 'string' ? title : ((title as { absolute?: string })?.absolute ?? ''),
  description: description ?? '',
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the 78 pairs of animals', () => {
  it('say in the title what they are, and end with a full sentence', async () => {
    const all = await Promise.all(
      allPairSlugs().map(async (pair) =>
        textOf(await pairMeta({ params: Promise.resolve({ pair }) }))
      )
    )
    expect(all).toHaveLength(78)
    for (const key of ['title', 'description'] as const) {
      expect(new Set(all.map((text) => text[key])).size, key).toBe(78)
    }
    for (const { title, description } of all) {
      expect(title).toMatch(/^\w+ and \w+ Compatibility: (Chinese )?Zodiac Match \d+\/100$/)
      expect(title.length, title).toBeLessThanOrEqual(60)
      expect(description).toMatch(/\.$/)
      expect(description.length, description).toBeLessThanOrEqual(155)
      expect(title + description).not.toMatch(/[가-힣一-龥]/)
    }
  })
})

describe('the 12 animals today', () => {
  it('end with a full sentence, on every day of a round of 60', async () => {
    vi.useFakeTimers()
    for (let day = 0; day < 60; day += 1) {
      vi.setSystemTime(new Date(Date.UTC(2026, 11, 24 + day, 18)))
      for (const { slug, en } of ZODIAC_ANIMALS) {
        const { title, description } = textOf(
          await animalMeta({ params: Promise.resolve({ animal: slug }) })
        )
        expect(title.startsWith(`${en} Zodiac Today`), title).toBe(true)
        expect(description, description).toMatch(/[.!?]$/)
        expect(description.length, description).toBeLessThanOrEqual(155)
      }
    }
  })
})

describe('firstSentences', () => {
  it('keeps whole sentences, or whole words when the first sentence is too long', () => {
    expect(firstSentences('One. Two is here! Three?', 17)).toBe('One. Two is here!')
    expect(firstSentences('One. Two is here! Three?', 100)).toBe('One. Two is here! Three?')
    expect(firstSentences('A very long sentence without an end', 12)).toBe('A very long')
  })
})
