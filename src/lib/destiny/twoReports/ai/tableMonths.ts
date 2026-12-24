/** The line of the table report in place of a month whose row has a fault. */
import type { MonthRow } from '../types'
import type { AiLang, WithTableMonths } from './types'

/** The order of the month and the line behind the tap, as the table report shows them. */
const textOf = ({ order, detail }: MonthRow, lang: AiLang): string =>
  `${order[lang]} ${detail[lang]}`

export const withTableMonths: WithTableMonths = (report, months, version, lang) => ({
  ...report,
  months: {
    ...report.months,
    rows: report.months.rows.map((row) => {
      const table = version.months.rows.find(({ month }) => month === row.month)
      return table && months.includes(row.month) ? { ...row, text: textOf(table, lang) } : row
    }),
  },
})
