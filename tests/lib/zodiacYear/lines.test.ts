import { describe, expect, it } from 'vitest'
import { ANIMAL_NAMES } from '@/lib/zodiacYear/animals'
import { YEAR_LINES } from '@/lib/zodiacYear/lines'
import { YEAR_ANIMALS } from '@/lib/zodiacYear/types'

const all = Object.entries(YEAR_LINES).flatMap(([year, lines]) =>
  YEAR_ANIMALS.map((animal) => ({ year, animal, ...lines[animal] }))
)

describe('one line per animal and year', () => {
  it.each(all)('$year $animal: short, two languages, curly apostrophes, calm', ({ en, ko }) => {
    expect(en.length).toBeLessThanOrEqual(130)
    expect(en).not.toMatch(/[가-힣'!]/)
    expect(ko).toMatch(/[가-힣]/)
    expect(ko).not.toMatch(/!/)
  })

  it.each(all)(
    '$year $animal: no verdict on another animal at the table',
    ({ year, animal, en }) => {
      const words = en.replace(/\ba Goat year\b|\bthe Goat year\b/gi, 'the year')
      const others = YEAR_ANIMALS.filter((one) => one !== animal).map((one) => ANIMAL_NAMES[one].en)
      for (const other of others) expect(words).not.toMatch(new RegExp(`\\b${other}s?\\b`))
      expect(en).not.toContain(String(Number(year) + 1))
    }
  )

  it('no line stands twice', () => {
    expect(new Set(all.map(({ en }) => en)).size).toBe(all.length)
    expect(new Set(all.map(({ ko }) => ko)).size).toBe(all.length)
  })
})
