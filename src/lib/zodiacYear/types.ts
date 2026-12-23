/**
 * What the yearly animal pages are made of: the hub (/korean-zodiac), one page per animal (/korean-zodiac/ox) and the
 * table of twelve (/korean-zodiac/table/ox-rabbit-rabbit).
 *
 * Facts and words never mix.
 * - Facts come from the engine only: days, minutes, relations, grades. Nobody types a date by hand.
 * - Words are written by hand, in English and Korean with the same meaning. Every day or year named in the words must
 *   also stand in the facts of the same page (a test checks this).
 *
 * The addresses carry no year. In December the pages move on to the next year, once its words are complete.
 */
import type { DailyRelation } from '@/lib/fortune/zodiacDaily'
import type { SajuElement } from '@/lib/saju/elementBridge'

/**
 * The twelve animals in wheel order, as our addresses spell them. Older pages say "sheep" for the Goat
 * (/fortune/sheep, /compatibility/zodiac/ox-sheep), so links to them must translate this one word.
 */
export const YEAR_ANIMALS = [
  'rat',
  'ox',
  'tiger',
  'rabbit',
  'dragon',
  'snake',
  'horse',
  'goat',
  'monkey',
  'rooster',
  'dog',
  'pig',
] as const
export type YearAnimal = (typeof YEAR_ANIMALS)[number]

/** A text the visitor reads. English is shown today, Korean is kept as its pair. */
export interface Localized {
  en: string
  ko: string
}

// ── Days and moments ──

/** A calendar day without a time zone: '2027-02-06'. */
export type Day = string

/** What a clock in one city shows. `time` is 'HH:MM', 24 hours. */
export interface Clock {
  day: Day
  time: string
}

/** One moment, to the minute. `utc` is '2027-02-04T01:46Z'; the cities are worked out from it. */
export interface Moment {
  utc: string
  newYork: Clock
  losAngeles: Clock
  seoul: Clock
}

/** The same moment for the hub's table of cities. */
export interface MomentEverywhere extends Moment {
  chicago: Clock
  denver: Clock
  honolulu: Clock
  beijing: Clock
}

export interface DayRange {
  first: Day
  last: Day
}

// ── The year itself ──

export interface YearFacts {
  year: number
  animal: YearAnimal
  /** From the stem of the year: 2027 is a yin fire year. */
  element: SajuElement
  polarity: 'yang' | 'yin'
  /** The same animal with the same element comes back every 60 years. */
  lastSame: number
  nextSame: number
  /** By saju the year starts and ends at Ipchun, the moment the sun reaches 315 degrees. */
  startsSaju: MomentEverywhere
  endsSaju: MomentEverywhere
  /** By the lunar calendar. The US follows China's day. Korea can be a day later, as in 2027. */
  china: DayRange
  korea: DayRange
}

// ── One animal in that year ──

/** 1 (go easy) to 5 (goes with you). Always relationGrade() of the relation, the same table as /fortune. */
export type Grade = 1 | 2 | 3 | 4 | 5

/** The kind of a month, one per grade from 5 down to 1. */
export type MonthKind = 'with-you' | 'feeds-you' | 'steady' | 'slower' | 'go-easy'

/** How this animal meets the animal of the year. */
export interface YearMeeting {
  relation: DailyRelation
  grade: Grade
  /** Weaker relations the same two animals also have: the Dog and the Goat are 'xing' and also 'pa'. */
  also: DailyRelation[]
  /** When the two belong to a trio: its third animal, and the place of that animal's month in `months`. */
  trio: { third: YearAnimal; month: number } | null
  element: SajuElement
  yearElement: SajuElement
  /** The last year with the same meeting, twelve years earlier. */
  lastTime: number
}

/**
 * How the element on top of a birth year (its stem) meets the one on top of the page's year.
 * 'pairs' and 'across' are the two special ones and win over the rest. 'same' is the very same stem (1997 and 2027 are
 * both yin fire), 'same-element' its other half (1996 is yang fire).
 */
export type StemMeeting =
  | 'pairs'
  | 'across'
  | 'same'
  | 'same-element'
  | 'fed-by-year'
  | 'feeds-year'
  | 'shaped-by-year'
  | 'shapes-year'

export interface BirthYear {
  year: number
  element: SajuElement
  polarity: 'yang' | 'yin'
  /** The birthday reached in the page's year: 30 for 1997 in 2027. */
  turns: number
  stemMeeting: StemMeeting
  /** First and last day by the lunar calendar in China and the US. */
  lunar: DayRange
  /** Korea's days, only when one of the two is different (1997 starts on February 8). */
  lunarKorea: DayRange | null
  /** By saju: from Ipchun of this year until Ipchun of the next. */
  saju: { from: Moment; until: Moment }
  /** The animal of everybody born earlier that January or February. */
  before: YearAnimal
  /**
   * Birthdays for which saju and the lunar calendar name different animals: full days in New York time, without the
   * day of Ipchun itself (there the hour decides). Null when there is no such day.
   */
  between: { days: DayRange; bySaju: YearAnimal; byLunar: YearAnimal } | null
}

/** One of the twelve saju months of the year. The first starts with the year, at Ipchun. */
export interface AnimalMonth {
  monthAnimal: YearAnimal
  starts: Moment
  /** The last full day before the next month starts, New York time. */
  through: Day
  relation: DailyRelation
  grade: Grade
  kind: MonthKind
}

/**
 * A day picked by one open rule, printed on the page:
 * - to use: in each of the three best months the first Saturday or Sunday whose own animal goes with this one
 *   (grade 5), or the first such weekday when the month has no such weekend. Best months: grade 5 first, then grade 4.
 * - to go easy: in the month of the animal across, the first day of that same animal, never a holiday or its eve.
 * - September 11 is never picked for either.
 * The grade must equal the one /fortune gives this animal on that date.
 */
export interface PickedDay {
  day: Day
  /** 0 is Sunday. */
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6
  dayAnimal: YearAnimal
  relation: DailyRelation
  grade: Grade
  /** Its place in `months`. */
  month: number
  /** The holiday on that day (Mother’s Day), if there is one. */
  holiday: Localized | null
}

/** Samjae: three years in a row, once every twelve, that Korean custom says to take quietly. */
export interface Samjae {
  years: [number, number, number]
  /** Where the page's year stands in them, or null when it isn't one of the three. */
  stage: 'enters' | 'stays' | 'leaves' | null
}

/** One birthday on the border, for the question "Born February 7, 1997: Ox or Rat?" */
export interface BorderBirthday {
  day: Day
  china: YearAnimal
  korea: YearAnimal
  saju: YearAnimal
}

export interface AnimalYearFacts {
  year: YearFacts
  animal: YearAnimal
  meeting: YearMeeting
  /** From 1936 to the page's year, oldest first. */
  birthYears: BirthYear[]
  /** Twelve, in order. */
  months: AnimalMonth[]
  daysToUse: [PickedDay, PickedDay, PickedDay]
  dayToGoEasy: PickedDay
  samjae: Samjae
  border: BorderBirthday
}

/** An outside page that carries a claim which our calendar can't show. */
export interface SourceLink {
  href: string
  label: Localized
}

/**
 * The hand-written half. No health, death or money, no promises. Only the year, a month or a day acts, never one animal
 * against another: at a family table that would be a verdict on two people.
 * What is the same for all twelve (names of the kinds, the rule for the days, samjae, what a birth year can't tell)
 * stands once in words/shared.ts and is filled from the facts, so it isn't repeated here.
 */
export interface AnimalYearWords {
  /** From lines.ts: the hub's list, the table of twelve, the preview picture. */
  line: Localized
  /** For search results and link previews. At most 155 letters in English. */
  description: Localized
  /** Right under the headline: the answer for someone who reads nothing else. Two sentences. */
  answer: Localized
  /** How this animal meets the year. Two short paragraphs. */
  meeting: [Localized, Localized]
  /** The shape of its twelve months. */
  months: Localized
  /** One sentence for each of the three best months and for the month to go easy, by the animal of the month. */
  monthNotes: Partial<Record<YearAnimal, Localized>>
  /** What to do with the three days and the easy one. */
  days: Localized
  /** The answer to "Born on February 7, 1997?". */
  border: Localized
  /** What only this page can tell: a birth year with a story of its own, a custom, a number. */
  story: { title: Localized; text: Localized; source?: SourceLink }
}

export interface PageMeta {
  path: string
  /** Without the site's name, which the layout adds. */
  title: Localized
  /** At most 155 letters in English. */
  description: Localized
  h1: Localized
}

/**
 * What two animals are to each other, by the same rule as the grades. The Tiger and the Pig, and the Snake and the
 * Monkey, are partners by tradition whose months are slow for each other all the same: 'stubborn-partner'.
 */
export type PairTone = 'partner' | 'stubborn-partner' | 'trio' | 'across'

export interface AnimalYearLinks {
  /** Today's page of this animal. */
  today: string
  /** Pair pages: the fixed partner first, then the trio, then the animal across. */
  pairs: { href: string; animal: YearAnimal; tone: PairTone }[]
  /** The table of twelve with this animal already in its place. */
  table: string
}

/** What every page of one year has: the hub, an animal, the sheet to print. */
export interface YearPage {
  meta: PageMeta
  facts: { year: YearFacts }
  /** True days, set by hand: the first day online and the last day somebody checked or changed the page. */
  published: Day
  checked: Day
}

export interface AnimalYearPage extends YearPage {
  facts: AnimalYearFacts
  words: AnimalYearWords
  links: AnimalYearLinks
}

/** Parts of an animal page in reading order. They are also the anchors (/korean-zodiac/ox#months). */
export const ANIMAL_PAGE_PARTS = [
  'the-year',
  'months',
  'days',
  'birthdays',
  'story',
  'samjae',
  'limits',
  'sources',
] as const

// ── The hub ──

/** The three borders of one year, for the check that runs in the browser. Days of that same year, 'MM-DD'. */
export interface YearBorder {
  year: number
  /** Ipchun in New York time. */
  ipchun: string
  /** Its day in Los Angeles, only when it is another one (one year in five). */
  ipchunWest: string | null
  china: string
  korea: string
}

/** The answer of the birthday check. */
export interface AnimalCheck {
  /** What a plain list of birth years says. */
  plain: YearAnimal
  china: YearAnimal
  korea: YearAnimal
  saju: YearAnimal
  /** Only the year is known, and a birthday in January or February could change the answer. */
  needsDay: boolean
  /** Born on the day of Ipchun: the hour and the place decide. `saju` then holds the animal after that moment. */
  hourDecides: boolean
}

/** What the last digit of a birth year says: its element, and how that meets the page's year. */
export interface BirthDigit {
  digit: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
  element: SajuElement
  polarity: 'yang' | 'yin'
  stemMeeting: StemMeeting
}

export interface ZodiacYearHubFacts {
  year: YearFacts
  /** The new moon behind both lunar dates: one moment, two calendar days. */
  newMoon: MomentEverywhere
  /** Twelve rows in wheel order. */
  animals: {
    animal: YearAnimal
    birthYears: number[]
    relation: DailyRelation
    grade: Grade
    samjae: Samjae
  }[]
  /** Ten rows, 0 to 9. */
  digits: BirthDigit[]
  /** Years since 1936 when China and Korea started the lunar year on different days. */
  splitYears: { year: number; china: Day; korea: Day }[]
  borders: YearBorder[]
}

/** The hub's own texts for one year. What stays the same every year is in words/shared.ts. */
export interface HubWords {
  title: Localized
  h1: Localized
  description: Localized
  /** The first lines: when the year starts, for someone who reads nothing else. */
  lead: Localized
  animals: Localized
  starts: Localized
  january: Localized[]
  korea: Localized[]
  /** `lines[7]` is for birth years that end in 7. Each has to suit a small child and a very old person. */
  digits: { lead: Localized; lines: Localized[] }
  seollal: Localized[]
}

export interface ZodiacYearHubPage extends YearPage {
  facts: ZodiacYearHubFacts
  words: HubWords
  /** One line per animal, from lines.ts. */
  lines: Record<YearAnimal, Localized>
}

/** One page to print. Its words are in words/sheet.ts. */
export interface ZodiacYearSheet extends YearPage {
  facts: ZodiacYearHubFacts
}

// ── The table of twelve (the picture people send) ──

export const TABLE_MAX_SEATS = 12

/** Who sits at one table: animals only, in wheel order, repeats allowed. No names, no years, no birthdays. */
export interface ZodiacTable {
  seats: YearAnimal[]
}

/** What we count. Never which animal and never which year. */
export type ZodiacTableEvent =
  | 'zodiac.table_seen'
  | 'zodiac.table_made'
  | 'zodiac.table_sent'
  | 'zodiac.table_opened'
  | 'zodiac.table_joined'
