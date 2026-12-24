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
 *  - A CoupleReport carries no birth date, birth time or city. That is no secret kept, though: the
 *    signs and animals in the reasons leave one or two possible birth dates, so nobody may promise
 *    "your birthday can't be found out". The true sentences are in ./notices.ts.
 *  - Nothing about a person under 18 leaves the phone it was made on.
 *  - Every visible string is an English and Korean pair.
 */

/** Grows when a report has other parts than before. A stored report of an older version still opens. */
export const COUPLE_REPORT_VERSION = 3 as const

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

/** The one door into the text machine (src/lib/compatibility/coupleReport/index.ts). Fast. */
export type BuildCoupleReport = (
  input: CoupleReportInput,
  options: CoupleReportOptions
) => Promise<CoupleReport>

/**
 * The second door: the dates. They come from the marks of our own calendar, day by day for both
 * people, and take a few seconds. So the page asks for them after the report is on the screen.
 */
export type BuildCoupleDates = (
  input: CoupleReportInput,
  options: CoupleReportOptions
) => Promise<SharedDates>

/* ----------------------------------------------------------------- pieces -- */

/**
 * How often a fact turns up. It belongs to that one fact, never to the two people as a whole.
 * Left out when the fact is more common than 1 in 40 (readers find 1 in 20 ordinary), or when fewer
 * than 40 counted pairs had it.
 */
export interface Odds {
  /** 50 means about 1 in 50 pairs of birthdays */
  oneIn: number
  /** exact: follows from the calendar alone. counted: counted on random pairs of birthdays. */
  how: 'exact' | 'counted'
  /** "About 1 in 45 pairs of birthdays." Printed right after the reason. */
  text: Bi
}

/**
 * The small line under a sentence. Always starts with "Why:" and stays in everyday words, at most 27
 * of them in English, the odds not counted.
 */
export interface Why {
  text: Bi
  /** saju: letters of the birth date. sky: planets. both: one of each. */
  from: 'saju' | 'sky' | 'both'
  /** True when the reading is ours and in no old book. `basis.ourRules` says so, once. */
  ours: boolean
  /** One tap away, under "How we know": the names of the planets, signs and days, and whose rule it is. */
  how?: Bi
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
  /**
   * One of the two is under 18 on the day of the report. Then the friends wording is used whatever
   * was tapped, with its own lines, and nothing leaves this phone: no link, no invite, no picture to
   * send, no counselor. The page prints `basis.ageNote` where the send button would be.
   */
  under18: boolean
  /** Older person first. For a crush: the person who filled in the form first. */
  people: [CouplePersonView, CouplePersonView]
  /** Which entry of `people` filled in the form. Null once the report sits behind a link. */
  you: Who | null

  /** First screen: the sentence people quote. At most 15 English words, both people in it. */
  lead: Line
  /**
   * Right under the reason. For two people the answer in one breath: "The pull goes both ways, and
   * you make up fast. Talking takes work." For a crush, always: "This can't tell you if Maya likes
   * you. It can tell you how to ask."
   */
  underLead: Bi | null
  /** First screen, above the sentence: "The Mountain and the Flower". Never better or worse. */
  pairName: PairName
  /** Up to two more rare facts. Empty: the page leaves the part out. */
  alsoRare: Line[]

  /** "You two, in short": right after the first screen. Null for a crush. */
  inShort: InShort | null
  /**
   * "What wins each of you over": pulls[0] is about people[0]. Only dating and married. Null for
   * friends, family, a crush and always when somebody is under 18.
   */
  pulls: [Pull, Pull] | null
  /**
   * Three or four rows. "Who decides" is left out when its fact already opens the report.
   * One or two rows for a crush.
   */
  week: WeekRow[]
  /** Null for a crush, who gets `misread` instead. */
  argument: Argument | null
  /** Only for a crush: one sentence to leave for later, and how the other person would read it. */
  misread: { title: Bi; line: Line } | null
  /**
   * "Where it can hurt": how each of the two is when something hurts, and one sentence to say then.
   * hurt.cards[0] is about people[0]. Null for a crush, without two sure Mars signs, and in a report
   * that was stored before version 3 (there it is missing).
   */
  hurt: { title: Bi; cards: [HurtCard, HurtCard]; why: Why } | null
  /**
   * One text message each. For a crush only the message the visitor can send. Null for dating and
   * married: there the text stands on the card of the person it goes to, see `pulls`.
   */
  notes: { items: NoteToSend[]; why: Why } | null
  /** Only for a crush, the last line of the report, always: "Ask once. If the answer is no, ..." */
  closing: Bi | null
  /**
   * Null in the answer of the first request. The page puts in what the second one brings. Behind a
   * link the dates are there when the sender had them on the screen, else null: leave the part out.
   */
  dates: SharedDates | null

  picture: SharePicture
  messages: ShareMessages
  /** A question for the counselor's box, at most 200 characters. Null under 18 and for a crush. */
  ask: Bi | null
  /** "Where this comes from": what was left out and why, our rules, the promise we do not make. */
  basis: Basis
}

export interface PairName {
  /** "The Mountain and the Flower" */
  text: Bi
}

/**
 * What is easy for the two and what takes work, one scene each. The page prints it before
 * everything else, because it is what people want to know first.
 */
export interface InShort {
  /**
   * How the two pull each other. Null for friends, family, everybody under 18, and when a sign of
   * Venus or Mars is not sure.
   */
  pull: InShortLine | null
  easy: InShortLine
  /** Null when nothing we can compute says so. Then the page leaves it out. */
  work: InShortLine | null
}

export interface InShortLine {
  /** "short.easy.Mercury.air+air.0". Never shown. */
  id: string
  /** "Easy: talking" */
  title: Bi
  text: Bi
  /** Null when the headline has just given the same reason. */
  why: Why | null
}

/** What one person likes. Never what the other one does, feels or looks like. */
export interface Pull {
  who: Who
  /** "What wins Dana over", from Venus. Null when Venus changed signs that day: then see `missing`. */
  gets: { id: string; text: Bi } | null
  /** Stands under the same title instead of `gets`: why it is empty, and what would fill it. */
  missing: Bi | null
  /** "What keeps Dana", from the partner's half of the birth day. Always known. */
  keeps: { id: string; text: Bi }
  why: Why
  /**
   * The text that works on this person, without quotation marks. Only the page of the other one of
   * the two shows it. A friend who reads along sees the card without it.
   */
  note: Bi
}

/**
 * decides (how the two day letters meet) and clocks are nearly always there, texting whenever both
 * Mercury signs are sure. The last row is the rarest of who goes first, money (needs both birth
 * times) and family. Friends never get family: the same answer covers brothers and mothers.
 * A crush has texting, and clocks only when the hours lie between 9 am and 9 pm.
 */
export type WeekTopic = 'decides' | 'texting' | 'clocks' | 'start' | 'money' | 'family'

export interface WeekRow extends Omit<Line, 'why'> {
  topic: WeekTopic
  /** Two or three words: "Your phones" */
  title: Bi
  /** Null when "in short" has just given the same reason. */
  why: Why | null
}

/** One small argument from the first word to the last. Every line answers the one before it. */
export interface Argument {
  /** "When you two argue" */
  title: Bi
  /**
   * The small thing that sets it off. Its reason covers the whole part, because all of it is read
   * from the two Mars signs by our rule.
   */
  starts: Line
  /** In the order in which it is said: whoever it sets off, then the other one. */
  turns: [ArgumentTurn, ArgumentTurn]
  /** What the one who answered can say instead. */
  end: ArgumentEnd
}

export interface ArgumentTurn {
  speaker: Who
  /** What the speaker says, without quotation marks. */
  says: Bi
  /** What the other person hears, without quotation marks. */
  hears: Bi
}

export interface ArgumentEnd {
  speaker: Who
  /** Without quotation marks. */
  say: Bi
}

/** How one person is when something hurts. Never that the other one hurts them. */
export interface HurtCard {
  who: Who
  text: Bi
  /**
   * What it looks like on this person's phone, for the other one. The page leaves it out on the card
   * of the reader. Null when the sign of Mercury is not sure.
   */
  tell: Bi | null
  /** What this person can say then, without quotation marks. */
  say: Bi
}

export interface NoteToSend {
  from: Who
  to: Who
  /** The message itself, ready to copy, without quotation marks. */
  text: Bi
  /**
   * Printed under it: "Luis gets a different line. Ask what it says." The page shows each reader
   * only the line that reader can send (`from`), never both. Null for a crush.
   */
  tease: Bi | null
}

/* ------------------------------------------------------------------ dates -- */

/**
 * One list of days in calendar order, each with its own mark and its own reason, then "Your month".
 * A crush has "Days to ask" instead of the list. What is missing is null, and the page leaves it out.
 * Entries that are over are hidden by the page, and a group without entries goes with them.
 */
export interface SharedDates {
  /** The eight weeks that were searched, beginning tomorrow. */
  from: IsoDate
  to: IsoDate
  /**
   * At most five: the next holiday that is three or more days away, up to three days our own calendar
   * marks good or ordinary for both, and two or three days in a row it marks good for neither.
   * Null for a crush.
   */
  days: MarkedDate[] | null
  /** Only for a crush: up to three days to ask for, good or ordinary for both. */
  good: DateGroup | null
  /** Set when no day suits both: "No day in the next eight weeks is marked good for both of you." */
  none: Bi | null
  /** At most one slow month, then the best one: the last line of the dates is a kind one. */
  months: DateGroup | null
  /**
   * A round number of days the two have lived, added together. Never one person's number.
   * Only for a visitor who typed both birthdays: whoever knows one of the two can work out the
   * other from it. So never behind a link, and never when the other person came by invite.
   */
  together?: { date: IsoDate; days: number; text: Bi }
}

export interface DateGroup {
  /** "Good for both" */
  title: Bi
  items: DateItem[]
  /** One reason for the whole group. A day in it can be over already, the reason stays true. */
  why: Why
}

/** A day of the list, or a few in a row. */
export interface MarkedDate extends DateItem {
  /** What our calendar marks for the two: "Good for both", "Better for Chris than for Dana" */
  mark: Bi
  /** Never points the other way than the mark of the person it names. */
  why: Why
}

/** One day, a few days in a row, or one saju month. */
export interface DateItem {
  from: IsoDate
  /** Same as `from` for a single day. */
  to: IsoDate
  /**
   * "Friday, January 15", "New Year's Eve, December 31" or "January 22 to 24". A month has its year:
   * "June 5 to July 6, 2027"
   */
  label: Bi
  /** One thing to do or to leave for later. Never a warning about something bad. */
  text: Bi
}

/* ---------------------------------------------------------------- sharing -- */

/**
 * Everything the picture and the link preview print. No number and no birth data. For a crush the
 * other person stands in it as the picture of the birth day ("the Mountain"), never by name.
 */
export interface SharePicture {
  /** "Ethan & Maya" */
  names: Bi
  pairName: Bi
  pictures: [DayPicture, DayPicture]
  /** The lead sentence. */
  line: Bi
  /** The reason in at most 12 English words, without a number. */
  why: Bi
  /**
   * For the picture under the argument, which never carries a name: of the two pairs of sentences
   * the one that needs no explanation. Null for a crush, under 18 and without an argument.
   */
  argument: ArgumentTurn | null
}

export interface ShareMessages {
  /** Label of the main button: "Send this to Ethan". For a crush: "Ask a friend first". */
  button: Bi
  /** About the person who gets it, ends with a question. The link is added by the page. */
  message: Bi
  /**
   * The same with the visitor's own count: "{n} of {m}" is filled in by the page. From one tick on,
   * never "I ticked 0 of 5".
   */
  messageWithTicks: Bi
  /** Sent back from the shared page: "I read ours. {n} of {m} are true." */
  reply: Bi
  /** First line of the shared page: "Maya made this from your two birthdays." */
  linkTop: Bi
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
  /** Where the name above the headline comes from. Missing in a report stored before version 2. */
  pictures?: Bi
  leftOut: LeftOut[]
  /** What in this report is ours and in no old book, in a sentence or two. */
  ourRules: Bi[]
  /**
   * Set when the birth day changes near the given or unknown time. It hints at a birth time, so it
   * follows the same rule as `together`: only for a visitor who typed both birthdays.
   */
  dayNote?: Bi
  /** Set when one of the two is under 18. Printed where the send button would be. Never stored. */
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

/**
 * `refused` is no error: it is the answer to "dating", "married" or "a crush" when one of the two is
 * under 18 and the other is not. The page prints the sentence and offers "Friends or family".
 */
export type CoupleReportResponse =
  | { report: CoupleReport; refused?: undefined }
  | { report?: undefined; refused: { why: 'under18'; text: Bi } }

/**
 * POST /api/compatibility/couple/dates, same body as the report. Takes a few seconds.
 *
 * `sealed` is the same block as one string with our signature, without `together`. The page hands it
 * back when it makes a link, so the server neither works for seconds again nor stores a text that a
 * browser could have changed. Null when no link may be made (under 18).
 */
export interface CoupleDatesResponse {
  dates: SharedDates
  sealed: string | null
}

/**
 * POST /api/compatibility/couple/share
 *
 * The server builds the report again from the births, so no text from a browser is ever stored.
 *  - result: stores the finished report as a StoredCoupleReport, no births. Refused (403) when one
 *    of the two is under 18.
 *  - invite: stores the name and birth of the visitor who presses the button, never of a person who
 *    was typed in or came by link. Only with `agreed: true`, refused (403) when under 18.
 */
export type CoupleShareRequest =
  | ({
      what: 'result'
      sealedDates?: string | null
      /** Puts the dates behind a link that was made before they were there. No second link. */
      again?: CoupleUndoRequest | null
    } & CoupleReportRequest)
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

/** DELETE /api/compatibility/couple/share takes a link back at once. Proves whose link it is. */
export interface CoupleUndoRequest {
  token: string
  undo: string
}

/** GET /api/compatibility/couple/share?token= : what a friend's browser may know. */
export interface CoupleInviteView {
  /** Null when the link is gone or is something else. `kind` is null for a link of the old report. */
  invite: { name: string | null; kind: Exclude<CoupleKind, 'crush'> | null } | null
}

/**
 * The report as it may lie behind a link: nobody is "you", nobody is under 18, and the two parts are
 * gone that would give a birthday away at once (`together`, `dayNote`). For a crush the other
 * person's name is gone, too: the picture of the birth day stands in everywhere.
 */
export interface StoredCoupleReport extends CoupleReport {
  you: null
  under18: false
  dates: (SharedDates & { together?: undefined }) | null
  basis: Basis & { dayNote?: undefined; ageNote?: undefined }
}

/** Stored behind /r/[token] for 90 days. */
export interface CoupleSharePayload {
  v: 1
  kind: 'couple'
  report: StoredCoupleReport
  /** Who made the link. The reader is the other one, except for a crush, where a friend reads. */
  from: Who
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
