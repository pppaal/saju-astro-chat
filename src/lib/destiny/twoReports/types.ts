/**
 * What the screens of the new reports read. Plain data: no functions, no Date objects, safe to store
 * as JSON and to hand from server to browser.
 *
 * Every text stands in English and Korean. Every text here comes from a table in ./text, chosen by a
 * fact of the birth; the text an AI writes from the same facts has its own types in ./ai/types. A part
 * that has no fact behind it is null or missing, so a screen never has to hide an empty heading.
 *
 * The yearly report holds all its versions in one row, so switching between "single" and "with
 * someone" is free. Someone under 19 on January 1 gets the one version `young` and no question.
 *
 * Order on the page: top, scene, year, months, parts (in the given order), sure, calendar.
 */
import type { PropName } from './faceArt'

/** One text in both languages. */
export interface Bi {
  en: string
  ko: string
}

/** A reason. `plain` is open to see. `exact` names the rule with its technical words: one tap away. */
export interface Why {
  plain: Bi
  exact: Bi
}

/** Days as 'YYYY-MM-DD', both included, counted where the reader is. */
export interface Span {
  from: string
  to: string
}

/** The answer to the one question before the report. 'unsaid' gets the single version. */
export type Answer = 'single' | 'with' | 'unsaid'
export type VersionId = 'single' | 'with' | 'young'

export const SIGN_IDS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
] as const
export type SignId = (typeof SIGN_IDS)[number]

/** The place where the person is met, from the chart: a house, or who introduces them. */
export const PLACE_IDS = [
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'h7',
  'h9',
  'h10',
  'h11',
  'h12',
  'older',
  'friend',
  'self',
  'newer',
  'nobody',
] as const
export type PlaceId = (typeof PLACE_IDS)[number]

/**
 * The drawing of screen 1.
 * face: one of twelve portraits, with one thing that fits the place or the job. Only with a birth time.
 * Older for a reader over fifty.
 * thing: an object of the scene. Birth time unknown: never a face.
 * cups: two cups, for someone who has a partner. desk: a letter and a pen, for someone under 19.
 * purse and clock stand over the parts about money and the heavy weeks.
 */
export type TopArt =
  | { kind: 'face'; sign: SignId; older: boolean; prop: PropName | null; alt: Bi }
  | { kind: 'thing'; place: PlaceId; alt: Bi }
  | { kind: 'cups'; alt: Bi }
  | { kind: 'desk' | 'purse' | 'clock'; alt: Bi }

export interface ReportTop {
  /** Small line in colour: "Your 2027". */
  label: Bi
  /** The one sentence with the one date. At most about 45 letters in English. */
  headline: Bi
  /** Null where the scene right under it says it better. The free page always has one. */
  sentence: Bi | null
  why: Why
  art: TopArt
  /** Under a drawing without a face: why there is none and what helps. */
  artNote: Bi | null
  /** The best day of the headline. Null only if no day of the year stands out. */
  date: string | null
  /** The main button. Null for someone under 19, and for two people without a day to send. */
  button: Bi | null
  /** Under the button: "A reading, not a promise." */
  promise: Bi
  /** One line that leads to the other version, for a reader who did not say. */
  otherVersion: { to: VersionId; line: Bi; button: Bi } | null
}

/** The picture a reader sends to a friend: no birthday, no name, no exact date. */
export interface SharePicture {
  art: TopArt
  line: Bi
  /** The message that goes with the picture. */
  message: Bi
}

/** Screen 2: one scene, played on one day. */
export interface Scene {
  /** "Picture Tuesday, August 3" */
  label: Bi
  headline: Bi
  text: Bi
  /** What to say, in quotation marks already. */
  say: Bi
  /** What to look for: `lead` is set bold, `rest` follows it. */
  sign: { lead: Bi; rest: Bi }
  /** Day of the scene. */
  date: string
  /** Heading over the other days, null when there are none. */
  moreTitle: Bi | null
  more: Array<{ date: string; /** "Sept 21" */ day: Bi; /** Starts with the weekday. */ line: Bi }>
  whyTitle: Bi
  /** One reason for the place, the person and each day, in this order. */
  whys: Array<{ about: Bi; why: Why }>
}

/** What kind of year it is: one sentence, then one line each for the parts of life people ask about. */
export interface YearKind {
  headline: Bi
  /** Love, work, money; under 19 school, friends, easy weeks. With the good and the bad time of each. */
  lines: Array<{ name: Bi; text: Bi }>
  why: Why
}

/** Why a month carries its order. The first rule that fits wins, in this order. */
export const MONTH_RULES = ['go', 'ask', 'wait', 'back', 'less', 'slow', 'rest', 'do'] as const
export type MonthRule = (typeof MONTH_RULES)[number]

export interface MonthRow {
  /** 1 to 12 */
  month: number
  /** "Jan" / "1월" */
  name: Bi
  rule: MonthRule
  /** Meet, Ask, Wait, Slow. Null for an ordinary month. `tone` picks the look of the tag. */
  tag: { text: Bi; tone: 'meet' | 'ask' | 'wait' | 'slow' } | null
  /** The one order of this month. */
  order: Bi
  /** The one day the order names, if it names one. */
  date: string | null
  /** The days inside which the order holds. */
  span: Span
  /** Behind the tap: the words to say (in quotation marks), or null. */
  say: Bi | null
  /** Behind the tap: one more line, what it looks like or what to do first. */
  detail: Bi
  /** Behind the tap: one reason; `exact` is the second tap. */
  why: Why
}

export type PartId = 'person' | 'together' | 'work' | 'money' | 'you' | 'hard' | 'before'

/** The parts under the twelve months. All have the same shape, so one component draws them. */
export interface ReportPart {
  id: PartId
  label: Bi
  headline: Bi
  /** A small drawing over the text. Never the one of screen 1 again. */
  art: TopArt | null
  /** One to three short paragraphs. */
  lines: Bi[]
  /** Names and what the chart says about them, for example Face, Work. */
  facts: Array<{ name: Bi; text: Bi }>
  /** Words to say, in quotation marks already. */
  say: Bi | null
  why: Why | null
}

export interface SurePart {
  title: Bi
  groups: Array<{ title: Bi; items: Bi[] }>
  /** "A reading, not a promise." and what this is not. */
  last: Bi
}

/** The year grid circles these days and nothing else; the calendar file has one entry for each. */
export interface CircledDay {
  date: string
  /** Set for an order that holds for several days. */
  to: string | null
  month: number
  tone: 'meet' | 'ask' | 'wait' | 'slow'
  /** Short, for the list under the grid and the title of the calendar entry. */
  title: Bi
  /** Only for the text of the calendar entry; not on the page. */
  note: Bi
}

/** A stretch or a date the grid colours behind the circled days. Not in the calendar file. */
export interface YearMark extends Span {
  tone: 'best' | 'hard' | 'touchy' | 'wait' | 'turn'
  title: Bi
}

export interface YearVersion {
  version: VersionId
  top: ReportTop
  share: SharePicture | null
  scene: Scene | null
  year: YearKind
  months: { title: Bi; lead: Bi; rows: MonthRow[]; button: Bi }
  parts: ReportPart[]
  sure: SurePart
  calendar: { title: Bi; days: CircledDay[]; marks: YearMark[] }
}

/**
 * What stays free on /2027: the drawing, the sentence, the month and its reason, and what kind of year it
 * is. No day. The picture for a friend is free as well: it never had a day on it.
 */
export interface YearFree {
  version: VersionId
  label: Bi
  headline: Bi
  sentence: Bi
  why: Why
  art: TopArt
  artNote: Bi | null
  promise: Bi
  share: SharePicture | null
  /** The same as in the bought report, with months in the place of days. */
  year: YearKind
  /** One finished month out of the bought report, chosen among those without a date. */
  sample: Pick<MonthRow, 'month' | 'name' | 'order' | 'say' | 'detail' | 'why'> | null
  /**
   * How many days the bought report names for this headline: those of the scene, or under 19 the months
   * with days to speak up. A number, never a date. 0: the headline has no day.
   */
  days: number
  /** The parts this person's report has under the twelve months: names only. */
  parts: PartId[]
}

export const TWO_REPORTS_YEAR_KIND = 'two-reports-year' as const

export interface YearlyReport {
  kind: typeof TWO_REPORTS_YEAR_KIND
  /** Goes up when a stored report could no longer be drawn by the screens. */
  v: 1
  year: number
  /** The reader's day on which the report was made, 'YYYY-MM-DD'. Later days of the year were still open. */
  madeOn: string
  /** Where the days are counted, an IANA time zone. */
  datesTz: string
  timeKnown: boolean
  /** One line above the report if ten minutes of birth time change the face or the place. */
  timeEdge: Bi | null
  versions: Partial<Record<VersionId, YearVersion>>
}

interface MissingWords {
  title: Bi
  add: Bi
  skip: Bi
}

/** Fixed words of the question before the report. */
export interface QuestionWords {
  title: Bi
  single: Bi
  with: Bi
  /** Asked only when the birth time is missing. */
  time: MissingWords
  /** Asked only when the time is there and the city is not. */
  city: MissingWords
}

/** The version for an answer. Null only for a damaged row. */
export function versionFor(
  report: Pick<YearlyReport, 'versions'>,
  answer: Answer | null | undefined
): YearVersion | null {
  const { single, with: couple, young } = report.versions
  if (young) return young
  return (answer === 'with' ? couple : single) ?? single ?? couple ?? null
}
