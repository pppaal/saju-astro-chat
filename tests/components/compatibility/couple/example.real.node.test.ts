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
import { inputOf, OPTIONS, randomPair } from '../../../lib/compatibility/coupleReport/people'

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
      turn: report.argument?.turns.find(({ speaker }) => speaker === turn.speaker),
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

  it('shows only parts that other pairs get with two dates and nothing more', async () => {
    let withoutArgument = 0
    for (let i = 0; i < 500; i += 1) {
      const pair = randomPair(5000 + i, { times: 'none', cities: false })
      const report = await buildCoupleReport(inputOf(i % 2 ? 'dating' : 'married', pair), OPTIONS)
      expect(report.people.every(({ picture, pictureName }) => picture && pictureName.en)).toBe(
        true
      )
      expect(report.pairName.text.en).toBeTruthy()
      expect(report.lead.why.text.en).toBeTruthy()
      expect(report.inShort?.easy.text.en).toBeTruthy()
      if (report.argument) continue
      // Mars changed its sign on one of the two birthdays. Then the report says what is missing.
      withoutArgument += 1
      expect(report.basis.leftOut.map(({ missing }) => missing)).toContain('time')
      expect(report.basis.leftOut.map(({ text }) => text.en).join(' ')).toMatch(/argu/)
    }
    expect(withoutArgument / 500).toBeLessThan(0.07)
  })
})
