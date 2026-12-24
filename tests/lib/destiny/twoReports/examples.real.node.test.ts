/**
 * @vitest-environment node
 *
 * Three finished reports and their free parts as files. The tests of the screens read them, so they are
 * made by the real tables and the real sky, never by hand. After a change of the texts: `npx vitest run <this file> --update`.
 */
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

describeRealEphemeris('the example files', () => {
  it.each(CASES)('%s is what the tables write today', async (name, input, easy) => {
    const facts = await readYear(input, { year: YEAR, now: NOW, easyDays: new Set(easy) })
    const text = `${JSON.stringify(buildYearlyReport(facts), null, 2)}\n`
    await expect(text).toMatchFileSnapshot(`../../../fixtures/twoReports/${name}.json`)
    const free = `${JSON.stringify(buildYearFree(facts), null, 2)}\n`
    await expect(free).toMatchFileSnapshot(`../../../fixtures/twoReports/${name}.free.json`)
  })
})
