/**
 * How a bought yearly report lies in its row (YearReport.content). Envelope 4 is the table report: all
 * versions and both languages are inside, so switching between "single" and "with someone" costs nothing
 * and asks nobody. Envelope 5 is the same with the text of an AI beside it: one version, one language.
 * The older envelopes 1 to 3 belong to yearReport/reportSchema.ts and are not touched.
 */
import {
  YEARLY_AI_ENVELOPE_VERSION,
  type AiMonth,
  type AiOverviewLine,
  type AiPart,
  type AiReport,
  type StoredAi,
  type TextDay,
} from './ai/types'
import type { ExtraKind } from './facts/extraDays'
import {
  TWO_REPORTS_YEAR_KIND,
  type Answer,
  type Bi,
  type CircledDay,
  type YearlyReport,
  type YearVersion,
} from './types'

export const YEARLY_ENVELOPE_VERSION = 4 as const

export interface StoredYearly {
  /** What the reader said before paying. Decides which version opens first, never what is stored. */
  answer: Answer
  report: YearlyReport
  /** The checked text of the AI. Missing for envelope 4 and for a damaged text: the table report opens. */
  ai?: StoredAi
}

export const ANSWERS = ['single', 'with', 'unsaid'] as const satisfies readonly Answer[]
export const isAnswer = (value: unknown): value is Answer =>
  (ANSWERS as readonly unknown[]).includes(value)

/** `v` stands first: that is how the reader of all envelopes tells them apart. */
export const serializeYearly = ({ answer, report, ai }: StoredYearly): string =>
  JSON.stringify(
    ai
      ? { v: YEARLY_AI_ENVELOPE_VERSION, answer, report, ai }
      : { v: YEARLY_ENVELOPE_VERSION, answer, report }
  )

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

// ── the text of the AI ─────────────────────────────────────────────

const isText = (x: unknown): x is string => typeof x === 'string' && x.trim() !== ''
const listOf = <T>(x: unknown, is: (item: unknown) => item is T, least = 0): x is T[] =>
  Array.isArray(x) && x.length >= least && x.every(is)

const isPart = (x: unknown): x is AiPart =>
  isObject(x) && isText(x.heading) && listOf(x.paragraphs, isText, 1)
const isLine = (x: unknown): x is AiOverviewLine =>
  isObject(x) && isText(x.text) && (x.when === null || isText(x.when))
const isMonth = (x: unknown): x is AiMonth =>
  isObject(x) && typeof x.month === 'number' && isText(x.text)
const isMonthNumber = (x: unknown): x is number =>
  Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 12

function isAiReport(x: unknown): x is AiReport {
  if (!isObject(x) || !isObject(x.overview) || !isObject(x.months)) return false
  const { rows } = x.months
  return (
    isText(x.title) &&
    listOf(x.opening, isText, 1) &&
    isText(x.overview.heading) &&
    listOf(x.overview.lines, isLine, 1) &&
    listOf(x.parts, isPart, 1) &&
    isText(x.months.heading) &&
    listOf(x.months.lead, isText) &&
    listOf(rows, isMonth) &&
    rows.length === 12 &&
    rows.every((row, i) => row.month === i + 1) &&
    listOf(x.after, isPart, 1)
  )
}

/** By hand: the module with the list brings the whole calculation with it. */
const KINDS: Readonly<Record<ExtraKind, true>> = { work: true, money: true, talk: true }
const TONES: Readonly<Record<CircledDay['tone'], true>> = {
  meet: true,
  ask: true,
  wait: true,
  slow: true,
}
const isKey = (table: object, x: unknown): boolean =>
  typeof x === 'string' && Object.keys(table).includes(x)

const isTextDay = (x: unknown): x is TextDay =>
  isObject(x) &&
  typeof x.date === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
  x.to === null &&
  isMonthNumber(x.month) &&
  isKey(KINDS, x.kind) &&
  isKey(TONES, x.tone) &&
  isPair(x.title) &&
  isPair(x.note)

/** Whole or not at all: a text with a hole in it is never drawn, there is a finished report beside it. */
function readAi(x: unknown, report: YearlyReport): StoredAi | null {
  if (!isObject(x)) return null
  const { lang, version, text, days, tableMonths } = x
  if (lang !== 'en' && lang !== 'ko') return null
  if ((version !== 'single' && version !== 'with') || !report.versions[version]) return null
  if (!isAiReport(text) || !listOf(days, isTextDay) || !listOf(tableMonths, isMonthNumber))
    return null
  return { lang, version, text, days, tableMonths }
}

/** A parsed envelope, or null if it is another one or damaged. */
export function readYearly(envelope: Record<string, unknown>): StoredYearly | null {
  const { v, answer, report } = envelope
  if ((v !== YEARLY_ENVELOPE_VERSION && v !== YEARLY_AI_ENVELOPE_VERSION) || !isObject(report))
    return null
  if (report.kind !== TWO_REPORTS_YEAR_KIND || report.v !== 1 || !isObject(report.versions))
    return null
  const versions = Object.values(report.versions)
  if (!versions.length || !versions.every(isVersion)) return null
  const yearly = report as unknown as YearlyReport
  const ai = v === YEARLY_AI_ENVELOPE_VERSION ? readAi(envelope.ai, yearly) : null
  return {
    answer: isAnswer(answer) ? answer : 'unsaid',
    report: yearly,
    ...(ai && { ai }),
  }
}
