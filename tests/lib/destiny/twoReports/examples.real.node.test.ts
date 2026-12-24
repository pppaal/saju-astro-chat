/**
 * @vitest-environment node
 *
 * Three finished reports and their free parts as files. The tests of the screens read them, so they are
 * made by the real tables and the real sky, never by hand. After a change of the texts: `npx vitest run <this file> --update`.
 */
import { format, resolveConfig } from 'prettier'
import { expect, it, vi } from 'vitest'
import easyDays from '../../../fixtures/twoReports/easy-days.json'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { readYear, buildYearFree, buildYearlyReport } = await import('@/lib/destiny/twoReports')
const { A, B, NOW, YEAR, YOUNG } = await import('./people')

const CASES = [
  ['year-single-and-with', A, easyDays.A],
  ['year-no-birth-time', B, easyDays.B],
  ['year-under-19', YOUNG, []],
] as const

/** Written the way the repository keeps its files, so that no formatter changes them afterwards. */
async function expectFile(name: string, value: unknown) {
  const path = `../../../fixtures/twoReports/${name}.json`
  const style = await resolveConfig(new URL(path, import.meta.url))
  const text = await format(JSON.stringify(value, null, 2), { ...style, parser: 'json' })
  await expect(text).toMatchFileSnapshot(path)
}

describeRealEphemeris('the example files', () => {
  it.each(CASES)('%s is what the tables write today', async (name, input, easy) => {
    const facts = await readYear(input, { year: YEAR, now: NOW, easyDays: new Set(easy) })
    await expectFile(name, buildYearlyReport(facts))
    await expectFile(`${name}.free`, buildYearFree(facts))
  })
})
