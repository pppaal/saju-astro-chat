/**
 * @vitest-environment node
 *
 * The report asks the site calendar itself which days are "Take it easy", and a report made that way
 * never names one of them. With the real sky, one made-up person with and one without a birth time.
 */
import { expect, it, vi } from 'vitest'
import easyDays from '../../fixtures/twoReports/easy-days.json'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { yearEasyDays } = await import('@/app/2027/yearEasyDays')
const { prepareYearly } = await import('@/app/api/year-report/prepareYearly')
const { normalizeYearReportInput } = await import('@/lib/destiny/yearReport/input')
const { parseYearReportContent } = await import('@/lib/destiny/yearReport/reportSchema')
const { A, B, NOW, YEAR } = await import('../../lib/destiny/twoReports/people')

const inputOf = ({ userTimezone, ...birth }: typeof A) =>
  normalizeYearReportInput(
    {
      birthDate: birth.birthDate,
      birthTime: birth.birthTime ?? undefined,
      birthTimeUnknown: !birth.birthTime,
      gender: birth.gender === 'male' ? 'male' : 'female',
      latitude: birth.latitude ?? undefined,
      longitude: birth.longitude ?? undefined,
      timezone: birth.timezone ?? undefined,
    },
    userTimezone ?? undefined,
    YEAR
  )

describeRealEphemeris('days of the site calendar in the report', () => {
  it.each([
    ['with a birth time', A, easyDays.A, '2027-03'],
    ['without a birth time', B, easyDays.B, '2027-05'],
  ])('%s: the same marks as the calendar', async (_, who, easy, month) => {
    const days = await yearEasyDays(inputOf(who).snapshot, NOW)(month)
    expect([...days]).toEqual(easy.filter((d) => d.startsWith(month)))
  })

  it('what is sold is what the example files show', async () => {
    const write = await prepareYearly(inputOf(A), { answer: 'single', year: YEAR, now: NOW })
    const kept = parseYearReportContent(write!())
    const { default: example } = await import('../../fixtures/twoReports/year-single-and-with.json')
    expect(kept).toEqual({ kind: 'v4', answer: 'single', report: example })
  })
})
