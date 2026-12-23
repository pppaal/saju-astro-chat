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

const read = (ethan: string, maya: string) =>
  buildCoupleReport(
    {
      kind: 'dating',
      people: [
        { name: maya, birthDate: EXAMPLE_BIRTHDAYS.maya },
        { name: ethan, birthDate: EXAMPLE_BIRTHDAYS.ethan },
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
    ['en', 'Ethan', 'Maya'],
    ['ko', '이선', '마야'],
  ] as const)('is a piece of a real report (%s)', async (language, ethan, maya) => {
    const report = await read(ethan, maya)
    const { people, pairName, lead, week, turn } = EXAMPLE
    const real = {
      people: report.people.map(({ label, picture, pictureName }) => ({
        label,
        picture,
        pictureName,
      })),
      pairName: report.pairName.text,
      lead: report.lead,
      week: report.week.find(({ topic }) => topic === week.topic),
      turn: report.argument?.turns[turn.speaker],
    }
    const shown = {
      people: people.map(({ label, picture, pictureName }) => ({ label, picture, pictureName })),
      pairName,
      lead,
      week,
      turn,
    }
    // Different? The tables were changed. Copy the new sentences into example.ts.
    expect(inOne(language, shown)).toEqual(inOne(language, real))
  })
})
