/**
 * The yearly report written by an AI: what its steps hand to each other. Types and lists of codes only.
 *
 * All of it happens on the server. Our code works out the facts and the days, and finishes the table report
 * before anything is charged. The AI writes one version in one language. Our code reads the answer, checks
 * it against the same facts and stores it, or stores the table report. An unchecked line never leaves the
 * server and never goes into a log.
 *
 *   sheet/          factSheet: the facts of one person as text, and the days that text may name
 *   parse.ts        parseAnswer: the plain text of the AI as an AiReport, or the faults of its form
 *   check.ts        checkAnswer: the text against its sheet, a list of faults
 *   tableMonths.ts  withTableMonths: the line of the table report in place of a month with faults
 *   types.ts        this file
 *
 * Its neighbours:
 *   ../facts/picks.ts                        the one list of days, for every screen and for the sheet
 *   ../config.ts                             yearAiMode (the switch), yearAiMayWrite (the age)
 *   ../stored.ts                             envelopes 4 and 5, written and read
 *   @/lib/prompts/yearAiReportPrompt         the instruction in both languages, and the second try
 *   @/lib/config/llm-policy                  'year.ai'
 *   @/app/api/year-report/writeYearly        first try, second try, or the table report
 *   @/components/twoReports/AiReport         the page
 */
import type { ReportFacts } from '../facts'
import type { ExtraKind } from '../facts/extraDays'
import type { Answer, CircledDay, Span, VersionId, YearVersion } from '../types'

export type AiLang = 'en' | 'ko'
/** 'unsaid' gets the single version, as on the page. Under 19 there is no version for the AI. */
export type AiVersion = Exclude<VersionId, 'young'>

// ── 1. The sheet ──────────────────────────────────────────────────────────────────────────────

export interface SheetOptions {
  /** The words of the buyer. The sheet may not call somebody single who did not say so. */
  answer: Answer
  lang: AiLang
}

/** A day only the longer text names, ready for the year grid and the calendar file. Never a stretch. */
export interface TextDay extends CircledDay {
  /**
   * An ask at work can fall on the first day of the weeks for asking: `tone` alone does not tell the two
   * calendar entries apart, `kind` does.
   */
  kind: ExtraKind
  to: null
}

/** Dates as 'YYYY-MM-DD', in order of time, each of them once. */
export interface FactSheet {
  lang: AiLang
  version: AiVersion
  /**
   * What the AI gets to read. Age and sex are in it. No birth date, no birth time, no city, no coordinates,
   * no name, no id.
   */
  text: string
  /** Every day of the report year that `text` names. The answer may name these and no others. */
  days: string[]
  /** Days of the year before and the year after, for a sentence that looks back or ahead. */
  past: string[]
  /** Those of `days` on which a stretch of the text begins, and on which one ends: "until the day after". */
  starts: string[]
  ends: string[]
  /** The days the answer may call good: `picksOf().meet` and `extraPicksOf()`. */
  good: string[]
  /** The table report's first choice. Null without a day to meet somebody. */
  main: string | null
  /** The heavy weeks still to come, the same as on the year grid. Each is named with its first day. */
  hard: Span[]
  /** The weeks for asking at work. */
  asks: Span[]
  /** On January 1 of the report year. */
  age: number
  /** False: no rising sign, no hour, no twelve parts of the chart, and no face or place that hangs on them. */
  timeKnown: boolean
  /** The days of `extraPicksOf()` with their words. */
  extra: TextDay[]
}

/** sheet/index.ts. Pure: the same facts give the same sheet. Throws for somebody under 19. */
export type MakeFactSheet = (facts: ReportFacts, options: SheetOptions) => FactSheet

// ── 2. The answer ─────────────────────────────────────────────────────────────────────────────

/** The headings are free: no code may look for "Love" or "Work" among them. */
export interface AiPart {
  heading: string
  /** At least one. */
  paragraphs: string[]
}

export interface AiOverviewLine {
  /** The date in the words of the answer, "April 25 to May 9". Null for a line that starts without one. */
  when: string | null
  text: string
}

export interface AiMonth {
  /** 1 to 12. */
  month: number
  /** Without the name of the month. */
  text: string
}

/**
 * The answer in the order of the page. Every string is plain text without `#`, without `**` and without
 * space at its ends, so a screen prints it as it is.
 */
export interface AiReport {
  title: string
  /** Two or three sentences, usually one paragraph. */
  opening: string[]
  /** One to six lines. */
  overview: { heading: string; lines: AiOverviewLine[] }
  /** Everything between the overview and the months. */
  parts: AiPart[]
  /** Twelve rows, January first. `lead` stands between the heading and January, often empty. */
  months: { heading: string; lead: string[]; rows: AiMonth[] }
  /** Everything after December, at least one part. The last one says what is sure and what is not. */
  after: AiPart[]
}

// ── 3. The check ──────────────────────────────────────────────────────────────────────────────

export const FAULT_CODES = [
  /** No title, no opening, too few or too many parts, months missing or out of order, no last part. */
  'form',
  /** Too short or too long. */
  'length',
  /** A day the sheet does not name, or one that no calendar has. */
  'date',
  /** "Monday, July 13" on a Tuesday. */
  'weekday',
  /** "a Rat day" that is none. */
  'animal',
  /** Called a good day on top, but not one of `good`. */
  'goodDay',
  /** Heavy weeks that are left out, or not named with their first day. */
  'hardWeek',
  /** A word from the list: poetry, a promise, health, money amounts, the other language. */
  'word',
  /** Something about the reader or a year that is not so: the age, a husband, the animal of the year. */
  'reader',
  /** The same sentence twice. */
  'repeat',
  /** Something that needs a birth time, for a person without one. */
  'needsTime',
] as const
export type FaultCode = (typeof FAULT_CODES)[number]

export interface Fault {
  code: FaultCode
  /** The month whose row holds it. Null: anywhere else, or in the text as a whole. */
  month: number | null
  /**
   * The place and what is wrong with it, in the language of the answer. It goes into the second try and
   * holds words of the draft: it is never logged. A log gets the codes.
   */
  detail: string
}

export interface ParseResult {
  /** Null: the form is too broken to be shown. The faults say why. */
  report: AiReport | null
  /** Only 'form'. */
  faults: Fault[]
}
/** parse.ts. Pure, never throws, whatever the text is. */
export type ParseAnswer = (text: string, lang: AiLang) => ParseResult

export interface CheckResult {
  report: AiReport | null
  /** The faults of the form first. Empty: the text may be stored. */
  faults: Fault[]
  /**
   * The months to take from the table report, when every fault lies in the row of a month. Empty when there
   * is no fault, and empty when a single one lies elsewhere.
   */
  months: number[]
  /** The days of the report year the text names. The page draws only those of `sheet.extra` that are here. */
  named: string[]
}
/** check.ts. Reads the text with parseAnswer and holds it against its sheet. Pure, never throws. */
export type CheckAnswer = (text: string, sheet: FactSheet) => CheckResult

/** tableMonths.ts. `version` is the same version of the finished table report. */
export type WithTableMonths = (
  report: AiReport,
  months: readonly number[],
  version: YearVersion,
  lang: AiLang
) => AiReport

// ── 4. The instruction ────────────────────────────────────────────────────────────────────────

/** yearAiReportPrompt.ts */
export interface YearAiPrompt {
  system: (lang: AiLang) => string
  /** The first request: the sheet and nothing else about the person. */
  user: (sheet: FactSheet) => string
  /** The second try, after the draft in the same conversation: change only these places. */
  again: (faults: readonly Fault[], lang: AiLang) => string
}

// ── 5. The stored form ────────────────────────────────────────────────────────────────────────

/**
 * Envelope 5: { v: 5, answer, report, ai }. `report` is the whole table report of envelope 4: the grid,
 * the calendar file, the picture for a friend, the faces and the other version come from there. No new
 * column. The reader of all envelopes keeps the kind 'v4' for both and hands over `ai`, which is missing for
 * envelope 4 and for a damaged one: whoever does not know the longer text shows the table report.
 */
export const YEARLY_AI_ENVELOPE_VERSION = 5 as const

export interface StoredAi {
  /** Written in one language only. In the other one the page shows the table report. */
  lang: AiLang
  version: AiVersion
  text: AiReport
  /** Those of `sheet.extra` that the text names, for the year grid and the calendar file. */
  days: TextDay[]
  /** The months whose line comes from the table report. */
  tableMonths: number[]
}

// ── 6. How it ended ───────────────────────────────────────────────────────────────────────────

/**
 * One code for each bought report while the switch is on. This code, the codes of the faults and the time
 * it took are all a log gets: no text, no facts, no birth data.
 */
export const AI_OUTCOMES = [
  // Envelope 5 is stored.
  'ai_first_try',
  'ai_second_try',
  'ai_table_months',
  // Envelope 4 is stored, the table report. Nobody pays twice and nobody waits for a refund.
  'table_under_age',
  'table_unavailable',
  'table_faults',
  'table_refused',
  'table_empty',
  'table_cut_off',
  'table_timeout',
  'table_error',
  // Nothing could be stored, and the credits are back.
  'not_stored',
] as const
export type AiOutcome = (typeof AI_OUTCOMES)[number]

/** writeYearly.ts: always something to store, whatever the AI does. It never throws. */
export interface WrittenYearly {
  /** The envelope as it is stored. */
  content: string
  outcome: AiOutcome
}
