/**
 * How a bought yearly report lies in its row (YearReport.content): envelope v4. All versions and both
 * languages are inside, so switching between "single" and "with someone" costs nothing and asks
 * nobody. The older envelopes v1 to v3 belong to yearReport/reportSchema.ts and are not touched.
 */
import {
  TWO_REPORTS_YEAR_KIND,
  type Answer,
  type Bi,
  type YearlyReport,
  type YearVersion,
} from './types'

export const YEARLY_ENVELOPE_VERSION = 4 as const

export interface StoredYearly {
  /** What the reader said before paying. Decides which version opens first, never what is stored. */
  answer: Answer
  report: YearlyReport
}

export const ANSWERS = ['single', 'with', 'unsaid'] as const satisfies readonly Answer[]
export const isAnswer = (value: unknown): value is Answer =>
  (ANSWERS as readonly unknown[]).includes(value)

/** `v` stands first: that is how the reader of all envelopes tells them apart. */
export const serializeYearly = ({ answer, report }: StoredYearly): string =>
  JSON.stringify({ v: YEARLY_ENVELOPE_VERSION, answer, report })

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object'
const isPair = (x: unknown): x is Bi =>
  isObject(x) && typeof x.en === 'string' && typeof x.ko === 'string'

/** Enough to draw every screen without an error. The texts themselves come from our own tables. */
function isVersion(x: unknown): x is YearVersion {
  if (!isObject(x) || !isObject(x.top) || !isObject(x.months) || !isObject(x.calendar)) return false
  return (
    isPair(x.top.headline) &&
    isObject(x.top.art) &&
    isObject(x.year) &&
    Array.isArray(x.year.lines) &&
    Array.isArray(x.months.rows) &&
    Array.isArray(x.parts) &&
    isObject(x.sure) &&
    Array.isArray(x.sure.groups) &&
    Array.isArray(x.calendar.days)
  )
}

/** A parsed envelope, or null if it is another one or damaged. */
export function readYearly(envelope: Record<string, unknown>): StoredYearly | null {
  const { v, answer, report } = envelope
  if (v !== YEARLY_ENVELOPE_VERSION || !isObject(report)) return null
  if (report.kind !== TWO_REPORTS_YEAR_KIND || report.v !== 1 || !isObject(report.versions))
    return null
  const versions = Object.values(report.versions)
  if (!versions.length || !versions.every(isVersion)) return null
  return {
    answer: isAnswer(answer) ? answer : 'unsaid',
    report: report as unknown as YearlyReport,
  }
}
