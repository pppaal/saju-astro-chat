/**
 * The dates for two in one list: the days that are good for both, then one that is better for one of
 * them, and one day to keep small. Each has its own mark, something to do together and a true reason.
 */
import { dayLabel, monthDay } from '../dates/labels'
import { lettersOf } from '../dates/letters'
import {
  pickEasyDay,
  pickGoodDays,
  daysFrom,
  plusDays,
  weekdayOf,
  type DaysOf,
} from '../dates/pickDays'
import {
  EASY_FIRST,
  EASY_SECOND,
  GOOD_FOR,
  HOLIDAY_EASY,
  NEAR_VALENTINE,
  PICKED_UP,
  PICKED_UP_ABOUT,
  SPECIAL_DAYS,
  SPECIAL_LABEL,
  type SpecialDay,
  type ToDo,
  type WeekPart,
} from '../text/dates'
import { bi, fill, joined } from '../text/fill'
import type { Bi, IsoDate, MarkedDate, Who } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { explained, sidesOf, Told, writeMark } from './dayReasons'
import type { PickUp } from './week'

const [MONDAY, THURSDAY, FRIDAY, SATURDAY] = [1, 4, 5, 6]
/** Nobody plans a holiday the evening before. */
const HOLIDAY_AHEAD = 3
const MOST_GOOD_DAYS = 3
/** Among days that are good for both, the one next to Valentine's Day is worth more to a couple. */
const VALENTINE_POINTS = 5

export function partOf(date: IsoDate): WeekPart {
  const day = weekdayOf(date)
  return day === FRIDAY ? 'friday' : day === 0 || day === SATURDAY ? 'weekend' : 'week'
}

export function specialDay(date: IsoDate): SpecialDay | undefined {
  const [year, month, day] = date.split('-')
  const [weekday, week] = [weekdayOf(date), Math.ceil(Number(day) / 7)]
  if (month === '11' && weekday === THURSDAY && week === 4) return SPECIAL_DAYS.thanksgiving
  if (month === '09' && weekday === MONDAY && week === 1) return SPECIAL_DAYS.labor
  if (month === '05' && weekday === MONDAY && Number(day) > 24) return SPECIAL_DAYS.memorial
  return SPECIAL_DAYS[`${month}-${day}-${year}`] ?? SPECIAL_DAYS[`${month}-${day}`]
}

const forFriends = ({ voice }: Couple) => voice === 'friends' || voice === 'young'

function labelOf(couple: Couple, date: IsoDate): Bi {
  const special = specialDay(date)
  const name =
    special &&
    (forFriends(couple) && special.nameForFriends !== undefined
      ? special.nameForFriends
      : special.name)
  return name ? fill(SPECIAL_LABEL, { M: bi(name), D: monthDay(date) }) : dayLabel(date)
}

/** What this report proposed already, by its words and by what it is about. */
export class Proposed {
  private readonly said = new Set<string>()
  private readonly about = new Set<NonNullable<ToDo['about']>>()

  private static sentences = (text: string) => text.split(/(?<=[.?!]”?)\s+/)

  isNew = (text: Bi, about: ToDo['about']) =>
    !(about && this.about.has(about)) &&
    !Proposed.sentences(text.en).some((sentence) => this.said.has(sentence))

  add(text: Bi, about: ToDo['about']): Bi {
    if (about) this.about.add(about)
    for (const sentence of Proposed.sentences(text.en)) this.said.add(sentence)
    return text
  }

  /** The first line that is new, beginning with number `turn` of the list. */
  first(couple: Couple, lines: readonly ToDo[], turn: number): Bi | null {
    for (const step of lines.keys()) {
      const line = lines[(turn + step) % lines.length]
      const text = bi(versionFor(couple.voice, line))
      if (this.isNew(text, line.about)) return this.add(text, line.about)
    }
    return null
  }
}

/** February 13 and 15, for a couple. */
function nearValentine(couple: Couple, date: IsoDate): readonly ToDo[] | null {
  if (forFriends(couple)) return null
  if (date.endsWith('-02-13')) return NEAR_VALENTINE.before
  return date.endsWith('-02-15') ? NEAR_VALENTINE.after : null
}

/** Never a warning, only what can wait. */
function keepLight(couple: Couple, date: IsoDate, proposed: Proposed): Bi {
  const list = EASY_FIRST[partOf(date) === 'week' ? 'week' : 'weekend']
  const who = (couple.turn % 2) as Who
  const seconds = [who, otherOf(who)].map((N) => {
    const { about, any } = EASY_SECOND[couple.people[N].animal]
    return { about, text: fill(any, hold(couple, { N })) }
  })
  const first = proposed.first(couple, list, couple.turn)
  const second = seconds.find(({ about, text }) => proposed.isNew(text, about))
  if (second) proposed.add(second.text, second.about)
  return joined(...[first, second?.text ?? null].filter((part) => part !== null))
}

type Marks = readonly [DaysOf, DaysOf]
type ExplainedDay = { date: IsoDate } & Pick<MarkedDate, 'mark' | 'why'>
/** A day with nothing new to say makes room for the next one so many times. */
const MOST_TRIES = 4

const sidesOn = ([a, b]: Marks, date: IsoDate) => sidesOf([a.get(date)!, b.get(date)!])
const isEasyOn = (marks: Marks, date: IsoDate) => sidesOn(marks, date)[0] === 'slow'

/** The days themselves, without those in `left`: a holiday, up to three good ones, one to keep small. */
function pickDays(couple: Couple, today: IsoDate, marks: Marks, left: ReadonlySet<IsoDate>) {
  const [a, b] = marks
  const sides = (date: IsoDate) => sidesOn(marks, date)
  const told = (date: IsoDate) => explained(couple, lettersOf(date), sides(date))
  const allowed = (date: IsoDate) => !left.has(date) && told(date) > 0
  const isEasy = (date: IsoDate) => isEasyOn(marks, date)
  const isBest = (date: IsoDate) => sides(date).every((side) => side === 'good')

  /** A holiday is only in the list with a mark that has a reason, like every other day. */
  const holiday = [...a.keys()]
    .sort()
    .find((date) => date >= plusDays(today, HOLIDAY_AHEAD) && specialDay(date) && allowed(date))
  const party = holiday && !isEasy(holiday) ? [holiday] : []
  const farFromIt = (date: IsoDate) => party.every((day) => Math.abs(daysFrom(day, date)) > 2)
  const isOpen = (date: IsoDate) => allowed(date) && !specialDay(date) && farFromIt(date)
  const worth = (date: IsoDate) =>
    told(date) + (isBest(date) && nearValentine(couple, date) ? VALENTINE_POINTS : 0)
  const good = pickGoodDays(a, b, { allowed: isOpen, most: MOST_GOOD_DAYS - party.length, worth })
  const picked = good.map(({ date }) => date)

  /** Two days that are better for Ana: then one of them makes room for one that is better for Ben. */
  const betterFor = (who: Who) => (date: IsoDate) => !isBest(date) && sides(date)[who] === 'good'
  for (const who of [0, 1] as const) {
    const mine = picked.filter(betterFor(who))
    if (mine.length < 2 || [...party, ...picked].some(betterFor(otherOf(who)))) continue
    const kept = picked.filter((date) => date !== mine[mine.length - 1])
    const isFair = (date: IsoDate) =>
      isOpen(date) &&
      betterFor(otherOf(who))(date) &&
      kept.every((day) => Math.abs(daysFrom(day, date)) > 2)
    const [fair] = pickGoodDays(a, b, { allowed: isFair, most: 1, worth })
    if (fair) picked.splice(0, picked.length, ...kept, fair.date)
  }

  /** One day to keep small is enough, and a holiday can be the one. */
  const easy = holiday && isEasy(holiday) ? holiday : pickEasyDay(a, b, { allowed })
  /** The days that are good for both, those that are better for one, and the one to keep small. */
  const rank = (date: IsoDate) => (isEasy(date) ? 2 : isBest(date) ? 0 : 1)
  return [...party, ...picked, ...(easy ? [easy] : [])].sort(
    (p, q) => rank(p) - rank(q) || (p < q ? -1 : 1)
  )
}

/** The days with their marks and reasons. No reason stands twice, and none against another one. */
function explainDays(couple: Couple, today: IsoDate, marks: Marks): ExplainedDay[] {
  const left = new Set<IsoDate>()
  for (let tries = 1; ; tries++) {
    const days = pickDays(couple, today, marks, left)
    const reasons = new Told()
    const sorted = days.flatMap((date) => {
      const found = writeMark(couple, lettersOf(date), sidesOn(marks, date), reasons)
      return found ? [{ date, ...found }] : []
    })
    if (sorted.length === days.length || tries === MOST_TRIES) return sorted
    for (const date of days) if (!sorted.some((day) => day.date === date)) left.add(date)
  }
}

/** Null when nothing is left to say about the eight weeks. */
export function writeDayList(
  couple: Couple,
  { today, marks }: { today: IsoDate; marks: Marks },
  pickUps: PickUp[],
  proposed: Proposed
): MarkedDate[] | null {
  const marked = explainDays(couple, today, marks)
  const dates = marked.map(({ date }) => date)
  const isEasy = (date: IsoDate) => isEasyOn(marks, date)
  const early = (date: IsoDate) =>
    sidesOn(marks, date).every((side) => side === 'good') ? nearValentine(couple, date) : null

  /** Holidays have their line, and at most one good day comes back to something from the week. */
  const lines = new Map<IsoDate, Bi>()
  for (const date of dates) {
    const plans = isEasy(date)
      ? specialDay(date) && HOLIDAY_EASY
      : (specialDay(date)?.plans ?? early(date))
    const line = plans && proposed.first(couple, plans, couple.turn)
    if (line) lines.set(date, line)
  }
  for (const { id, holes, on } of pickUps) {
    const date = dates.find((day) => !isEasy(day) && !lines.has(day) && on.includes(partOf(day)))
    const text = fill(PICKED_UP[id], holes)
    if (!date || !proposed.isNew(text, PICKED_UP_ABOUT[id])) continue
    lines.set(date, proposed.add(text, PICKED_UP_ABOUT[id]))
    break
  }

  const days = marked.map(
    ({ date, mark, why }): MarkedDate => ({
      from: date,
      to: date,
      label: labelOf(couple, date),
      mark,
      text:
        lines.get(date) ??
        (isEasy(date)
          ? keepLight(couple, date, proposed)
          : proposed.first(couple, GOOD_FOR[partOf(date)], couple.turn)!),
      why,
    })
  )
  return days.length ? days : null
}
