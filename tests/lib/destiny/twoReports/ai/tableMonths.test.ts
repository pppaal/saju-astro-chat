import { describe, expect, it } from 'vitest'
import { parseAnswer } from '@/lib/destiny/twoReports/ai/parse'
import { withTableMonths } from '@/lib/destiny/twoReports/ai/tableMonths'
import type { AiReport } from '@/lib/destiny/twoReports/ai/types'
import type { YearVersion } from '@/lib/destiny/twoReports/types'
import example from '@/../tests/fixtures/twoReports/year-single-and-with.json'
import { sheetOf, textOf, type Person } from './texts'

const version = example.versions.single as unknown as YearVersion
const reportOf = (person: Person): AiReport => {
  const { report } = parseAnswer(textOf(person), sheetOf(person).lang)
  if (!report) throw new Error('no report')
  return report
}

describe('months from the table report', () => {
  it('takes the named months and leaves the others', () => {
    const report = reportOf(1)
    const before = structuredClone(report)
    const next = withTableMonths(report, [2, 11], version, 'en')
    for (const [i, row] of next.months.rows.entries()) {
      const { order, detail } = version.months.rows[i]
      expect(row).toEqual(
        [2, 11].includes(i + 1)
          ? { month: i + 1, text: `${order.en} ${detail.en}` }
          : before.months.rows[i]
      )
    }
    expect({ ...next, months: null }).toEqual({ ...before, months: null })
    // The text that was checked stays as it was.
    expect(report).toEqual(before)
  })

  it('in Korean', () => {
    const { order, detail } = version.months.rows[4]
    expect(withTableMonths(reportOf(5), [5], version, 'ko').months.rows[4].text).toBe(
      `${order.ko} ${detail.ko}`
    )
  })

  it('no month, no change', () => {
    expect(withTableMonths(reportOf(1), [], version, 'en')).toEqual(reportOf(1))
  })
})
