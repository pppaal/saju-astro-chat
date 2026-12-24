/**
 * @vitest-environment node
 *
 * The fact sheets of six made-up people, word for word. A changed sheet is a changed report: look at the
 * difference, then run this file with --update.
 */
import path from 'node:path'
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { factSheet } = await import('@/lib/destiny/twoReports/ai/sheet')
const { readYear } = await import('@/lib/destiny/twoReports')
const { SHEET_NOW, SHEET_PEOPLE } = await import('./sheetPeople')

const golden = (name: string) =>
  path.resolve(__dirname, '../../../../fixtures/twoReports/sheet', name)

describeRealEphemeris('the fact sheets of six people', () => {
  it.each(SHEET_PEOPLE)('person $id', async ({ id, input, easyDays, answer, lang }) => {
    const facts = await readYear(input, { year: 2027, now: SHEET_NOW, easyDays })
    const { text, ...rest } = factSheet(facts, { answer, lang })
    await expect(text).toMatchFileSnapshot(golden(`${id}.txt`))
    await expect(`${JSON.stringify(rest, null, 2)}\n`).toMatchFileSnapshot(golden(`${id}.json`))
  })
})
