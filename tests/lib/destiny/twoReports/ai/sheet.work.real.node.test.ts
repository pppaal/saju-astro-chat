/**
 * @vitest-environment node
 *
 * The work part of the fact sheet: what the Goat of 2027 does to the animal of the birth month. An upper
 * letter that pairs with the year is a reason of its own and says nothing about the two animals.
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { factSheet } = await import('@/lib/destiny/twoReports/ai/sheet')
const { readYear } = await import('@/lib/destiny/twoReports')
const { CITIES, NOW, person, YEAR } = await import('../people')

const part = (text: string, heading: string) =>
  text.split(/^## /m).find((x) => x.startsWith(heading)) ?? ''

describeRealEphemeris('the Goat year beside the animal of the birth month', () => {
  /** Birth month animal, and whether its upper letter is the one that pairs with the year's. */
  it.each([
    ['Horse', '1990-06-20', 'pairs with your work animal, the Horse', true],
    ['Horse', '1988-06-20', 'pairs with your work animal, the Horse', false],
    ['Rabbit', '1988-03-20', 'gets along with your work animal, the Rabbit', false],
    ['Monkey', '1999-08-19', null, true],
    ['Monkey', '1992-08-20', null, false],
    ['Dog', '1993-10-25', null, true],
    ['Dog', '1992-10-25', null, false],
    ['Pig', '1992-11-20', null, false],
  ] as const)(
    '%s, born %s',
    async (animal, born, joins, upper) => {
      const facts = await readYear(person(born, '10:30', 'female', CITIES[2]), {
        year: YEAR,
        now: NOW,
      })
      const text = part(factSheet(facts, { answer: 'single', lang: 'en' }).text, 'Work')
      expect(text).toContain(`your work animal (birth month) is a ${animal}`)
      const why = text.split('\n').find((x) => x.includes('Why:')) ?? ''
      const pair = why.match(/the Goat (?:pairs|gets along) with your work animal, the \w+/)?.[0]
      expect(pair ?? null).toBe(joins && `the Goat ${joins}`)
      expect(why.includes('pairs with Yang Water, your upper letter for work')).toBe(upper)
      // The pair of the upper letters says nothing about the animals.
      if (!joins && !upper) expect(why).toContain('the Goat does not pair with your work animal')
    },
    30_000
  )
})
