/**
 * The dates for two in one list: the next holiday, two or three days that suit both, and one stretch
 * to keep small. Each has its own mark, its own thing to do and its own reason.
 */
import { dayLabel, monthDay, spanLabel } from '../dates/labels'
import { lettersOf, type DayLetters } from '../dates/letters'
import {
  pickEasyDays,
  pickGoodDays,
  plusDays,
  weekdayOf,
  type DayForTwo,
  type DaysOf,
} from '../dates/pickDays'
import {
  EASY_FIRST,
  EASY_SECOND,
  GOOD_FOR,
  PICKED_UP,
  PICKED_UP_ABOUT,
  SPECIAL_DAYS,
  SPECIAL_LABEL,
  type DayArea,
  type SpecialDay,
  type ToDo,
  type WeekPart,
} from '../text/dates'
import { bi, fill, joined } from '../text/fill'
import type { Bi, IsoDate, MarkedDate, Who } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { warmAreas } from './dayClauses'
import { explained, markOf, sidesOf, Told, whyDay, whyTwoDays } from './dayReasons'
import type { PickUp } from './week'

const AREAS: readonly DayArea[] = ['home', 'people', 'making', 'you', 'work']
const [MONDAY, THURSDAY, FRIDAY, SATURDAY] = [1, 4, 5, 6]
/** Nobody plans a holiday the evening before. */
const HOLIDAY_AHEAD = 3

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

/** Something to do on a day that suits both, by the sides of life its letters touch kindly. */
function toDo(couple: Couple, day: DayLetters, i: number, proposed: Proposed): Bi {
  const start = couple.turn + i
  const rest = AREAS.map((_, step) => AREAS[(start + step) % AREAS.length])
  for (const area of [...warmAreas(couple, day), ...rest]) {
    const line = proposed.first(couple, GOOD_FOR[area][partOf(day.date)], couple.turn)
    if (line) return line
  }
  throw new Error('couple report: more days than things to do')
}

/** A weekend or two days in a week. Never a warning, only what can wait. */
function keepLight(couple: Couple, days: IsoDate[], proposed: Proposed): Bi {
  const weekend = weekdayOf(days[0]) === SATURDAY
  const list = EASY_FIRST[weekend ? 'weekend' : 'week']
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

/** Null when nothing is left to say about the eight weeks. */
export function writeDayList(
  couple: Couple,
  { today, marks: [a, b] }: { today: IsoDate; marks: readonly [DaysOf, DaysOf] },
  pickUps: PickUp[],
  proposed: Proposed
): { days: MarkedDate[] | null; good: DayForTwo[] } {
  const both = (date: IsoDate) => [a.get(date)!, b.get(date)!] as const
  const reasons = (date: IsoDate) => explained(couple, lettersOf(date), sidesOf([both(date)]))
  const picked = pickGoodDays(a, b, { reasons })
  const good = picked.map(({ date }) => date)
  /** A mark without a reason is no help. Only next to fewer than two others is it better than nothing. */
  const holiday = [...a.keys()].sort().find(
    (date) =>
      date >= plusDays(today, HOLIDAY_AHEAD) &&
      specialDay(date) &&
      /** Nothing true can be said about a day the calendar isn't sure of for either of the two. */
      sidesOf([both(date)]).sides.some((side) => side !== null) &&
      (reasons(date) > 0 || good.length < 2)
  )
  const single = [...new Set([...good, ...(holiday ? [holiday] : [])])].sort()

  /** Holidays have their line, and at most one good day comes back to something from the week. */
  const lines = new Map<IsoDate, Bi>()
  for (const date of single) {
    const special = specialDay(date)
    if (special) {
      lines.set(date, proposed.first(couple, special.plans, couple.turn)!)
    }
  }
  for (const { id, holes, on } of pickUps) {
    const date = good.find((day) => !lines.has(day) && on.includes(partOf(day)))
    const text = fill(PICKED_UP[id], holes)
    if (!date || !proposed.isNew(text, PICKED_UP_ABOUT[id])) continue
    lines.set(date, proposed.add(text, PICKED_UP_ABOUT[id]))
    break
  }

  const told = new Told()
  const days = single.map((date): MarkedDate => {
    const marks = sidesOf([both(date)])
    const letters = lettersOf(date)
    return {
      from: date,
      to: date,
      label: labelOf(couple, date),
      mark: markOf(couple, marks)!,
      text: lines.get(date) ?? toDo(couple, letters, good.indexOf(date), proposed),
      why: whyDay(couple, letters, marks, told),
    }
  })
  const light = lightDays(couple, [a, b], single, proposed, told)
  if (light) days.push(light)
  days.sort((p, q) => (p.from < q.from ? -1 : 1))
  return { days: days.length ? days : null, good: picked }
}

/** Two days in a row to keep small. Without a reason for both of them there is none in the list. */
function lightDays(
  couple: Couple,
  [a, b]: readonly [DaysOf, DaysOf],
  taken: IsoDate[],
  proposed: Proposed,
  told: Told
): MarkedDate | null {
  const marksOf = (days: IsoDate[]) => sidesOf(days.map((day) => [a.get(day)!, b.get(day)!]))
  const days = pickEasyDays(
    a,
    b,
    (two) =>
      /** A holiday in the middle of it speaks for the whole of it. */
      !two.some((day) => taken.includes(day)) &&
      two.every((day) => explained(couple, lettersOf(day), marksOf(two)) > 0)
  )
  if (!days) return null
  const marks = marksOf(days)
  const [one, two] = days.map(lettersOf)
  const why = whyTwoDays(couple, [one, two], marks, told)
  if (!why) return null
  return {
    from: days[0],
    to: days[1],
    label: spanLabel(days[0], days[1]),
    mark: markOf(couple, marks)!,
    text: keepLight(couple, days, proposed),
    why,
  }
}
