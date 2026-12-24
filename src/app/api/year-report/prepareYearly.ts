/**
 * The new yearly report for the pay route. Everything that can fail is worked out here, before anything
 * is charged. What is left for after the charge reads tables only: no model, no network, no clock.
 */
import { yearEasyDays } from '@/app/2027/yearEasyDays'
import { buildYearlyReport, readYearWithCalendar, ReportFactsError } from '@/lib/destiny/twoReports'
import { serializeYearly } from '@/lib/destiny/twoReports/stored'
import type { Answer } from '@/lib/destiny/twoReports/types'
import type { NormalizedYearReportInput } from '@/lib/destiny/yearReport/input'
import { logger } from '@/lib/logger'

/** Writes the report as it is stored. Null: the planets are not available, so nothing may be sold. */
export async function prepareYearly(
  { factsInput, snapshot }: NormalizedYearReportInput,
  { answer, year, now }: { answer: Answer; year: number; now: Date }
): Promise<(() => string) | null> {
  try {
    const facts = await readYearWithCalendar(factsInput, { year, now }, yearEasyDays(snapshot, now))
    return () => serializeYearly({ answer, report: buildYearlyReport(facts) })
  } catch (err) {
    if (!(err instanceof ReportFactsError)) throw err
    logger.warn('[year-report] planets not available, nothing charged', { err: err.message })
    return null
  }
}
