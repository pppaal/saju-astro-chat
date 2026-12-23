/**
 * The free couple report: /compatibility/free, its share links and its picture.
 *
 * This file is the contract between the text machine (facts, picking rules, sentence tables,
 * API route) and the page (form, report, send sheet, picture, /r/[token]).
 *
 *   two births -> engine facts -> picking rules -> fixed sentences -> CoupleReport -> page
 *
 * Rules every part keeps:
 *  - The same two people always get the same report. No model call, no random choice, and no clock
 *    read inside: `now` comes in as a parameter.
 *  - It does not matter who is entered first (except for a crush, where the text speaks to the
 *    person who filled in the form).
 *  - The page prints what is in here and never writes its own sentence about the two people.
 *  - A CoupleReport carries no birth date, birth time or city. Behind a link lies only a
 *    StoredCoupleReport: without the two parts from which one birthday could be worked out.
 *  - Every visible string is an English and Korean pair.
 */

export const COUPLE_REPORT_VERSION = 1 as const

/** One visible string in both languages. */
export interface Bi {
  en: string
  ko: string
}

/** Calendar date as YYYY-MM-DD, already in the time zone of the visitor. */
export type IsoDate = string

/* ------------------------------------------------------------------ input -- */

/** The one question of the form: "What are you two?" */
export type CoupleKind = 'dating' | 'married' | 'crush' | 'friends'

/**
 * Which set of sentences is used.
 *  - couple: dating and married
 *  - crush: speaks to the person who filled in the form. It says how the other one texts and when
 *    to ask, and never how the other one feels.
 *  - friends: friends and family, and always when somebody is under 18. No romance at all.
 */
export type CoupleForm = 'couple' | 'crush' | 'friends'

export interface CouplePlace {
  label: string
  latitude: number
  longitude: number
  /** IANA name, for example America/Chicago */
  timeZone: string
}

export interface CouplePersonInput {
  /** Empty or missing: the text uses the picture of the birth day ("the Mountain"). */
  name?: string | null
  /** YYYY-MM-DD, from 1900 on, not in the future */
  birthDate: string
  /** HH:mm. Null or missing means unknown and is never replaced by noon in the text. */
  birthTime?: string | null
  /** Null or missing means unknown: planets get a wide margin and near misses are left out. */
  place?: CouplePlace | null
}

export interface CoupleReportInput {
  kind: CoupleKind
  /** [the person who fills in the form, the other person] */
  people: [CouplePersonInput, CouplePersonInput]
}

export interface CoupleReportOptions {
  /** The only source of "today". Dates, ages and the next eight weeks follow from it. */
  now: Date
  /** Time zone of the visitor. Also used for a person without a city. */
  timeZone: string
}

/** The one door into the text machine (src/lib/compatibility/coupleReport/index.ts). */
export type BuildCoupleReport = (
  input: CoupleReportInput,
  options: CoupleReportOptions
) => Promise<CoupleReport>

/* ----------------------------------------------------------------- pieces -- */

/**
 * How often a fact turns up. It belongs to that one fact, never to the two people as a whole.
 * Left out when the fact is more common than 1 in 10, or when fewer than 40 counted pairs had it.
 */
export interface Odds {
  /** 20 means about 1 in 20 pairs of birthdays */
  oneIn: number
  /** exact: follows from the calendar alone. counted: counted on random pairs of birthdays. */
  how: 'exact' | 'counted'
  /** "About 1 in 20 pairs of birthdays." Printed right after the reason. */
  text: Bi
}

/**
 * The small line under a sentence. Starts with "Why:", or with "Our rule:" when the reading is
 * ours and in no old book. At most 25 English words, the odds not counted.
 */
export interface Why {
  text: Bi
  /** saju: letters of the birth date. sky: planets. both: one of each. */
  from: 'saju' | 'sky' | 'both'
  /** True when the text starts with "Our rule:" */
  ours: boolean
  odds?: Odds
}

/** One thing said about the two people. */
export interface Line {
  /** Stable name of the table row, for example "lead.sun-venus.easy.2". Never shown. */
  id: string
  text: Bi
  why: Why
}

/** Index into CoupleReport.people */
export type Who = 0 | 1

/** One of the ten traditional pictures of a birth day. */
export type DayPicture =
  | 'tree'
  | 'flower'
  | 'sun'
  | 'candle'
  | 'mountain'
  | 'garden'
  | 'steel'
  | 'jewel'
  | 'river'
  | 'rain'

export interface CouplePersonView {
  /** The typed name, trimmed, or null. The page never makes one up. */
  name: string | null
  /** What the sentences call this person: the name, else "the Mountain". */
  label: Bi
  picture: DayPicture
  /** "The Mountain" */
  pictureName: Bi
}

/* ------------------------------------------------------------- the report -- */

export interface CoupleReport {
  v: typeof COUPLE_REPORT_VERSION
  kind: CoupleKind
  form: CoupleForm
  /** True when the friends wording was used although another answer was given (under 18). */
  friendsOnly: boolean
  /** Older person first. For a crush: the person who filled in the form first. */
  people: [CouplePersonView, CouplePersonView]
  /** Which entry of `people` filled in the form. Null once the report sits behind a link. */
  you: Who | null

  /** First screen: the sentence people quote. At most 15 English words, both names in it. */
  lead: Line
  /** First screen, above the sentence: "The Mountain and the Flower". Never better or worse. */
  pairName: PairName
  /** Up to two more facts that at most 1 in 20 pairs has. Empty: the page leaves the part out. */
  alsoRare: Line[]

  /** Four rows for nearly every couple. Two for a crush, sometimes three when times are missing. */
  week: WeekRow[]
  argument: Argument
  /** gives[0]: what people[0] gives. gives[1]: what people[1] gives. Null for a crush. */
  gives: [Line, Line] | null
  /** One text message each. For a crush only the message the visitor can send. */
  notes: { items: NoteToSend[]; why: Why }
  dates: SharedDates

  picture: SharePicture
  messages: ShareMessages
  /** "Where this comes from": what was left out and why, our rules, the promise we do not make. */
  basis: Basis
}

export interface PairName {
  /** "The Mountain and the Flower" */
  text: Bi
  /** Right under the send button: what the pictures are and whose is which. */
  who: Bi
  /** Exact: two different pictures 1 in 50, the same picture twice 1 in 100. */
  odds: Odds
}

/**
 * decides (how the two day letters meet) and clocks are always there, texting nearly always. The
 * fourth row is the rarest of who goes first, money (needs both birth times) and family.
 * Friends never get family: the same answer covers brothers and mothers.
 * A crush has texting and clocks only.
 */
export type WeekTopic = 'decides' | 'texting' | 'clocks' | 'start' | 'money' | 'family'

export interface WeekRow extends Line {
  topic: WeekTopic
  /** Two or three words: "Your phones" */
  title: Bi
}

export interface Argument {
  /** "The argument you keep having". For a crush: "Where you'd misread each other". */
  title: Bi
  /** The small thing that sets it off. */
  starts: Line
  /** One entry per speaker, people[0] first. */
  turns: [ArgumentTurn, ArgumentTurn]
  /**
   * One entry per listener, people[0] first: the sentence that ends it for that person.
   * For a crush the page prints only the entry of the other person.
   */
  ends: [ArgumentEnd, ArgumentEnd]
  endsWhy: Why
  /** When to talk instead, from the hours of the two day animals. */
  bestTime: Line
}

export interface ArgumentTurn {
  speaker: Who
  /** What the speaker says, without quotation marks. */
  says: Bi
  /** What the other person hears, without quotation marks. */
  hears: Bi
}

export interface ArgumentEnd {
  listener: Who
  /** The sentence to say to the listener, without quotation marks. */
  say: Bi
  /** moon: sure from the birth date. venus: used when the Moon sign cannot be told. */
  source: 'moon' | 'venus'
}

export interface NoteToSend {
  from: Who
  to: Who
  /** The message itself, ready to copy, without quotation marks. */
  text: Bi
}

/* ------------------------------------------------------------------ dates -- */

export interface SharedDates {
  /** The eight weeks that were searched. */
  from: IsoDate
  to: IsoDate
  /** Zero to three, in calendar order. The page hides days that are over. */
  good: GoodDay[]
  /** Two or three days in a row. Missing for about 1 in 13 pairs. */
  easy?: DateSpan
  /** The one best month of the coming year. Missing when nothing stands out. */
  best?: DateSpan
  /** At most one month to go slow, and only when it is hard for both. */
  slow?: DateSpan
  /**
   * A round number of days the two have lived, added together. Never one person's number.
   * Only for a visitor who typed both birthdays: whoever knows one of the two can work out the
   * other from it. So never behind a link, and never when the other person came by invite.
   */
  together?: { date: IsoDate; days: number; text: Bi }
}

export interface GoodDay {
  date: IsoDate
  /** "Friday, January 15" */
  label: Bi
  /** What to use it for, as something to do. */
  goodFor: Bi
  why: Why
}

/** A few days or one saju month. */
export interface DateSpan {
  from: IsoDate
  to: IsoDate
  /** "January 22 to 24" or "June 5 to July 6, 2027" */
  label: Bi
  /** One thing to do or to leave out. Never a warning about something bad. */
  advice: Bi
  why: Why
}

/* ---------------------------------------------------------------- sharing -- */

/** Everything the picture and the link preview print. No number and no birth data. */
export interface SharePicture {
  /** "Maya & Ethan" */
  names: Bi
  pairName: Bi
  pictures: [DayPicture, DayPicture]
  /** The lead sentence. */
  line: Bi
  /** The reason in at most 12 English words, without a number. */
  why: Bi
}

export interface ShareMessages {
  /** Label of the main button: "Send this to Ethan" */
  button: Bi
  /** About the person who gets it, ends with a question. The link is added by the page. */
  message: Bi
  /** Used after ticking lines: "{n} of {m}" is filled in by the page with its own count. */
  messageWithTicks: Bi
  /** Sent back from the shared page: "I read ours. {n} of {m} are true." */
  reply: Bi
  /** Title and text of the link preview. */
  linkTitle: Bi
  linkText: Bi
}

/* ------------------------------------------------------------------ basis -- */

export type MissingInput = 'time' | 'city'

export interface LeftOut {
  person: Who
  missing: MissingInput
  /** "Without Dana's birth time we leave out money and ..." */
  text: Bi
}

export interface Basis {
  /** Two or three sentences: what was read and how. */
  method: Bi
  leftOut: LeftOut[]
  /** The rules in this report that are ours and not in any old book. */
  ourRules: Bi[]
  /**
   * Set when the birth day changes near the given or unknown time. It hints at a birth time, so it
   * follows the same rule as `together`: only for a visitor who typed both birthdays.
   */
  dayNote?: Bi
  /** Set when the friends wording was forced. */
  ageNote?: Bi
  /** "This report describes what two old traditions read in a chart. ..." */
  promise: Bi
}

/* -------------------------------------------------------------------- API -- */

/**
 * POST /api/compatibility/couple
 *
 * One request with both births. `first` is always the visitor. `second` can be the token of the
 * invite link the visitor came with: then the server reads that person's birth itself, never sends
 * it to the browser, and leaves out `dates.together` and `basis.dayNote`.
 */
export interface CoupleReportRequest {
  kind: CoupleKind
  first: CouplePersonInput
  second: CouplePersonInput | InviteRef
  timeZone: string
}

/** Token of a link made with "I'll add mine, they add theirs". */
export interface InviteRef {
  invite: string
}

export interface CoupleReportResponse {
  report: CoupleReport
}

/**
 * POST /api/compatibility/couple/share
 *
 * The server builds the report again from the births, so no text from a browser is ever stored.
 *  - result: stores the finished report as a StoredCoupleReport, no births
 *  - invite: stores the name and birth of the visitor who presses the button, never of a person who
 *    was typed in or came by link. Only with `agreed: true`, refused when under 18.
 */
export type CoupleShareRequest =
  | ({ what: 'result' } & CoupleReportRequest)
  | {
      what: 'invite'
      /** A crush is never put into an invite. */
      kind: Exclude<CoupleKind, 'crush'>
      person: CouplePersonInput
      /** The visitor pressed the button under the sentence that says what is kept. */
      agreed: true
    }

export interface CoupleShareResponse {
  token: string
  /** Full address to send. */
  url: string
  /** Only the browser that made the link gets this. With it the link can be taken back. */
  undo: string
}

/** DELETE /api/compatibility/couple/share: takes a link back at once. */
export interface CoupleUndoRequest {
  token: string
  undo: string
}

/** GET /api/compatibility/couple/share?token= : what a friend's browser may know. */
export interface CoupleInviteView {
  /** Null when the link is gone or is something else. */
  invite: { name: string | null; kind: Exclude<CoupleKind, 'crush'> } | null
}

/** The report as it may lie behind a link: nobody is "you", and nothing leads to a birthday. */
export interface StoredCoupleReport extends CoupleReport {
  you: null
  dates: SharedDates & { together?: undefined }
  basis: Basis & { dayNote?: undefined }
}

/** Stored behind /r/[token] for 90 days. */
export interface CoupleSharePayload {
  v: 1
  kind: 'couple'
  report: StoredCoupleReport
  /** Hash of CoupleShareResponse.undo. Never leaves the server. */
  undoHash: string
}

/** Stored behind /compatibility/free?invite=[token] for 90 days. Read on the server only. */
export interface CoupleInvitePayload {
  v: 1
  kind: 'couple-invite'
  relation: Exclude<CoupleKind, 'crush'>
  person: CouplePersonInput
  /** Hash of CoupleShareResponse.undo. Never leaves the server. */
  undoHash: string
}
