import { describe, expect, it } from 'vitest'
import { TarotPrefetchSchema } from '@/lib/api/validator'
import { tarotThemes } from '@/lib/tarot/tarot-spreads-data'

describe('TarotPrefetchSchema', () => {
  it('takes every spread that the tarot page offers', () => {
    const asked = tarotThemes.flatMap((theme) =>
      theme.spreads.map((spread) => ({ categoryId: theme.id, spreadId: spread.id }))
    )
    expect(asked.length).toBeGreaterThan(0)
    for (const body of asked) {
      expect(TarotPrefetchSchema.safeParse(body).success, JSON.stringify(body)).toBe(true)
    }
  })

  it('refuses a name that is missing, empty or too long', () => {
    for (const spreadId of [undefined, '', 'x'.repeat(65), 7]) {
      expect(TarotPrefetchSchema.safeParse({ categoryId: 'daily', spreadId }).success).toBe(false)
    }
  })
})
