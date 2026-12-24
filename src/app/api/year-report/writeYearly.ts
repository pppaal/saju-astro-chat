/**
 * The bought yearly report, written by the AI from our facts (switch YEAR_AI). The credits are taken when
 * this starts, and it always ends with something to store: the checked text of the AI, or the table report
 * that was finished before the charge. Only when nothing can be stored do the credits go back, and that is
 * the business of `keep`, as for every report.
 *
 * The draft never leaves the server: the browser gets signs of life and the last frame. It never goes into
 * a log either: a log gets the codes, the seconds and the id of the report.
 */
import { NextResponse } from 'next/server'
import { resolveLlmPolicy } from '@/lib/config/llm-policy'
import { checkAnswer } from '@/lib/destiny/twoReports/ai/check'
import { withTableMonths } from '@/lib/destiny/twoReports/ai/tableMonths'
import type {
  AiOutcome,
  CheckResult,
  Fault,
  FaultCode,
  FactSheet,
  WrittenYearly,
} from '@/lib/destiny/twoReports/ai/types'
import { serializeYearly, type StoredYearly } from '@/lib/destiny/twoReports/stored'
import { keepWaitingTop } from '@/lib/destiny/twoReports/waitingTop'
import { callClaude, ClaudeRefusalError } from '@/lib/llm/claude'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { logger } from '@/lib/logger'
import { recordCounter } from '@/lib/metrics/index'
import { yearAiReportPrompt as prompt } from '@/lib/prompts/yearAiReportPrompt'

/** What prepareYearly has ready before the charge. */
export interface AiJob extends Pick<StoredYearly, 'answer' | 'report'> {
  /** The table report as it is stored. */
  table: string
  sheet: FactSheet
}

/** All from the start of the request. The function of the route dies at 300 seconds. */
const WRITING_ENDS_MS = 170_000
const REQUEST_ENDS_MS = 280_000
/** A second try with less time than this would only be cut off. */
const SECOND_TRY_MIN_MS = 60_000

type TableOutcome = Extract<AiOutcome, `table_${string}`>

const POLICY = 'year.ai'
const requestOf = ({ sheet }: AiJob) =>
  ({
    feature: POLICY,
    systemPrompt: prompt.system(sheet.lang),
    maxTokens: resolveLlmPolicy(POLICY).maxOutputTokens,
  }) as const

/** One line and one count for each bought report while the switch is on. */
export function noteOutcome(outcome: AiOutcome, more: Record<string, unknown> = {}): void {
  recordCounter('year_report.ai', 1, { outcome })
  logger.info('[year-report] written', { outcome, ...more })
}

/** Why a text that ended by itself is still no whole text. Null: it is one. */
function brokenOff(stopReason: string | null, text: string): TableOutcome | null {
  if (stopReason === 'refusal') return 'table_refused'
  if (stopReason === 'max_tokens') return 'table_cut_off'
  if (!text.trim()) return 'table_empty'
  return stopReason === null ? 'table_cut_off' : null
}

/** The draft goes back once with the list of its faults. Same row, same request, no second charge. */
async function secondTry(
  job: AiJob,
  draft: string,
  faults: readonly Fault[],
  time: number
): Promise<CheckResult | TableOutcome> {
  const { sheet } = job
  // The policy lifts every shorter timeout, and a retry gets a fresh one: only a signal of our own holds.
  const late = new AbortController()
  const timer = setTimeout(() => late.abort(), time)
  try {
    const { text, stopReason } = await callClaude({
      ...requestOf(job),
      label: 'year.ai.again',
      priorTurns: [
        { role: 'user', content: prompt.user(sheet) },
        { role: 'assistant', content: draft },
      ],
      userPrompt: prompt.again(faults, sheet.lang),
      abortSignal: late.signal,
      retryOnTransportError: false,
    })
    return brokenOff(stopReason, text) ?? checkAnswer(text, sheet)
  } catch (err) {
    if (late.signal.aborted) return 'table_timeout'
    return err instanceof ClaudeRefusalError ? 'table_refused' : 'table_error'
  } finally {
    clearTimeout(timer)
  }
}

interface Finished extends WrittenYearly {
  /** The codes of the first draft, each of them once. */
  faults?: FaultCode[]
  /** What the other side answered when nothing came of the request: 401, 529. */
  status?: number
}

/** From the first draft to what is stored. */
async function finish(job: AiJob, draft: string, timeLeft: () => number): Promise<Finished> {
  const { answer, report, sheet, table } = job
  const withText = (
    { report: text, named, months }: CheckResult,
    outcome: AiOutcome
  ): WrittenYearly | null => {
    const tables = report.versions[sheet.version]
    if (!text || !tables) return null
    const { lang, version } = sheet
    const days = sheet.extra.filter(({ date }) => named.includes(date))
    const ai = {
      lang,
      version,
      text: months.length ? withTableMonths(text, months, tables, lang) : text,
      days,
      tableMonths: months,
    }
    return { content: serializeYearly({ answer, report, ai }), outcome }
  }

  const first = checkAnswer(draft, sheet)
  const good = !first.faults.length && withText(first, 'ai_first_try')
  if (good) return good

  const faults = [...new Set(first.faults.map(({ code }) => code))]
  const time = timeLeft()
  const second = time >= SECOND_TRY_MIN_MS ? await secondTry(job, draft, first.faults, time) : null
  const checked = second && typeof second !== 'string' ? second : null
  const repaired = checked && !checked.faults.length && withText(checked, 'ai_second_try')
  if (repaired) return { ...repaired, faults }

  for (const check of [checked, first]) {
    const patched = check?.months.length && withText(check, 'ai_table_months')
    if (patched) return { ...patched, faults }
  }
  return {
    content: table,
    outcome: typeof second === 'string' ? second : 'table_faults',
    faults,
  }
}

export interface WriteOptions {
  job: AiJob
  reportId: string
  /** When the request came in, in milliseconds. */
  startedAt: number
  signal: AbortSignal
  /** Stores the report, or gives the credits back once. False: there is nothing to read. */
  keep: (content: string) => Promise<boolean>
}

/**
 * Lets the AI write and answers with a stream that carries the id of the report and no text. Whoever closes
 * the page finds the report later: writing, checking and storing go on.
 */
export async function streamYearly(options: WriteOptions): Promise<Response> {
  const { job, reportId, startedAt, signal, keep } = options
  const spent = () => Date.now() - startedAt
  const fromTables = (outcome: TableOutcome): Finished => ({ content: job.table, outcome })

  // The first one to have something to store ends it. Whatever comes later is thrown away.
  let stored: Promise<boolean> | null = null
  const store = ({ content, outcome, ...codes }: Finished): Promise<boolean> => {
    if (stored) return stored
    noteOutcome(outcome, { reportId, seconds: Math.round(spent() / 1000), ...codes })
    return (stored = keep(content))
  }

  // A model can think for minutes and keep the line alive: nothing below would ever end by itself.
  const tooLate = setTimeout(
    () => {
      store(fromTables('table_timeout')).catch(() =>
        logger.warn('[year-report] not stored', { reportId })
      )
    },
    Math.max(0, WRITING_ENDS_MS - spent())
  )

  const top = job.report.versions[job.sheet.version]?.top
  if (top) void keepWaitingTop(reportId, top)

  let stopReason: string | null = null
  try {
    return await streamClaudeAsSSE({
      ...requestOf(job),
      label: 'year.ai',
      userPrompt: prompt.user(job.sheet),
      sendText: false,
      abortSignal: signal,
      keepGeneratingOnDisconnect: true,
      additionalHeaders: { 'X-Year-Report-Id': reportId },
      onStreamComplete: (end) => {
        stopReason = end.stopReason
      },
      onComplete: async (draft, meta) => {
        clearTimeout(tooLate)
        if (stored) return
        // The stream swallows what is thrown in here, and the row would hang: so nothing may leave.
        const broken = meta?.incomplete ? 'table_error' : brokenOff(stopReason, draft)
        const written = broken
          ? fromTables(broken)
          : await finish(job, draft, () => REQUEST_ENDS_MS - spent()).catch(() =>
              fromTables('table_error')
            )
        await store(written)
      },
      onFailure: async () => {
        clearTimeout(tooLate)
        const ended = stopReason && brokenOff(stopReason, '')
        await store(fromTables(ended || 'table_error'))
      },
    })
  } catch (err) {
    // Nothing has gone out yet. The buyer gets the table report, and `keep` pays back if that fails too.
    clearTimeout(tooLate)
    const status = (err as { status?: unknown } | null)?.status
    const code = typeof status === 'number' ? { status } : {}
    return (await store({ ...fromTables('table_error'), ...code }))
      ? NextResponse.json({ reportId, status: 'completed', charged: true })
      : NextResponse.json({ error: 'year_report_failed' }, { status: 500 })
  }
}
