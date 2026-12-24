/**
 * What the form page shows as an example is what the machine really writes.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
import { EXAMPLE, EXAMPLE_BIRTHDAYS } from '@/components/compatibility/couple/example'
import { buildCoupleReport } from '@/lib/compatibility/coupleReport'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'

const read = (paula: string, sam: string) =>
  buildCoupleReport(
    {
      kind: 'dating',
      people: [
        { name: paula, birthDate: EXAMPLE_BIRTHDAYS.paula },
        { name: sam, birthDate: EXAMPLE_BIRTHDAYS.sam },
      ],
    },
    { now: new Date('2026-12-23T18:00:00Z'), timeZone: 'America/New_York' }
  )

/** Only one language of all pairs in it. The names differ between the two. */
const inOne = (language: 'en' | 'ko', piece: unknown): unknown =>
  JSON.parse(JSON.stringify(piece), (_key, value) =>
    value && typeof value === 'object' && language in value ? value[language] : value
  )

describeRealEphemeris('the example on the form page', () => {
  it.each([
    ['en', 'Paula', 'Sam'],
    ['ko', '폴라', '샘'],
  ] as const)('is a piece of a real report (%s)', async (language, paula, sam) => {
    const report = await read(paula, sam)
    const { people, pairName, lead, inShort, turn } = EXAMPLE
    const real = {
      people: report.people.map(({ label, picture, pictureName }) => ({
        label,
        picture,
        pictureName,
      })),
      pairName: report.pairName.text,
      lead: report.lead,
      inShort: report.inShort,
      turn: report.argument?.turns[turn.speaker],
    }
    const shown = {
      people: people.map(({ label, picture, pictureName }) => ({ label, picture, pictureName })),
      pairName,
      lead,
      inShort,
      turn,
    }
    // Different? The tables were changed. Copy the new sentences into example.ts.
    expect(inOne(language, shown)).toEqual(inOne(language, real))
  })
})
