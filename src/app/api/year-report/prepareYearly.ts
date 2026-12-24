/**
 * The new yearly report for the pay route. Everything that can fail is worked out here, before anything
 * is charged. What is left for after the charge reads tables only: no model, no network, no clock. With
 * YEAR_AI the table report is finished here as well, and the AI has its facts: see ./writeYearly.
 */
import { yearEasyDays } from '@/app/2027/yearEasyDays'
import { buildYearlyReport, readYearWithCalendar, ReportFactsError } from '@/lib/destiny/twoReports'
import { factSheet } from '@/lib/destiny/twoReports/ai/sheet'
import type { AiLang, AiOutcome } from '@/lib/destiny/twoReports/ai/types'
import { yearAiMayWrite, yearAiMode } from '@/lib/destiny/twoReports/config'
import { namedDaysOfText } from '@/lib/destiny/twoReports/facts/picks'
import type { ReportFacts } from '@/lib/destiny/twoReports'
import { serializeYearly } from '@/lib/destiny/twoReports/stored'
import type { Answer } from '@/lib/destiny/twoReports/types'
import type { NormalizedYearReportInput } from '@/lib/destiny/yearReport/input'
import { isClaudeAvailable } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'
import { noteOutcome, type AiJob } from './writeYearly'

interface PrepareOptions {
  answer: Answer
  year: number
  now: Date
  /** The language the buyer reads. The AI writes in no other one. */
  lang: AiLang
  /** Asked only while the switch says 'owner'. */
  isOwner: () => Promise<boolean>
}

async function aiWanted(isOwner: () => Promise<boolean>): Promise<boolean> {
  const mode = yearAiMode()
  return mode === 'on' || (mode === 'owner' && (await isOwner().catch(() => false)))
}

/** False under 19, and false whenever the age cannot be told for sure. */
function isAdult({ context }: ReportFacts, birthDate: string): boolean {
  if (!context) return false
  return yearAiMayWrite({ birthDate, today: context.today, minor: context.minor })
}

/**
 * How the report comes to be after the charge: a function that writes it from the tables, or everything the
 * AI needs. Null: the planets are not available, so nothing may be sold.
 */
export async function prepareYearly(
  { factsInput, snapshot }: NormalizedYearReportInput,
  { answer, year, now, lang, isOwner }: PrepareOptions
): Promise<(() => string) | AiJob | null> {
  const withAi = await aiWanted(isOwner)
  try {
    const easyDays = yearEasyDays(snapshot, now)
    const facts = await (withAi
      ? readYearWithCalendar(factsInput, { year, now }, easyDays, namedDaysOfText)
      : readYearWithCalendar(factsInput, { year, now }, easyDays))
    const fromTables = () => serializeYearly({ answer, report: buildYearlyReport(facts) })
    if (!withAi) return fromTables

    const withoutAi = (outcome: AiOutcome) => () => {
      noteOutcome(outcome)
      return fromTables()
    }
    if (!isAdult(facts, snapshot.birthDate)) return withoutAi('table_under_age')
    if (!isClaudeAvailable()) return withoutAi('table_unavailable')
    const report = buildYearlyReport(facts)
    try {
      const sheet = factSheet(facts, { answer, lang })
      return { answer, report, table: serializeYearly({ answer, report }), sheet }
    } catch {
      return withoutAi('table_error')
    }
  } catch (err) {
    if (!(err instanceof ReportFactsError)) throw err
    logger.warn('[year-report] planets not available, nothing charged', { err: err.message })
    return null
  }
}
