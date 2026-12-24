/** Days that suit both: one thing to do on each, and one reason for all of them. */
import { dayLabel, monthDay, weekdayName } from '../dates/labels'
import { lettersOf, type DayLetters } from '../dates/letters'
import { weekdayOf, type DayForTwo } from '../dates/pickDays'
import {
  ASK_DAY,
  DATES_TITLE,
  GOOD_FOR,
  PICKED_UP,
  SPECIAL_DAYS,
  WHY_GOOD,
  type DayArea,
  type ToDo,
  type WeekPart,
} from '../text/dates'
import { bi, fill, withArticle, type Row } from '../text/fill'
import type { Bi, DateGroup, IsoDate, Why } from '../types'
import { versionFor, type Couple } from './couple'
import { kindClauses, warmAreas, type DayClause } from './dayClauses'
import { reason, wordsIn } from './reason'
import type { PickUp } from './week'

/** Two of them name a day: "January 4". */
const MOST_WORDS_OF_A_REASON = 27
const AREAS: readonly DayArea[] = ['home', 'people', 'making', 'you', 'work']
const FRIDAY = 5

export function partOf(date: IsoDate): WeekPart {
  const day = weekdayOf(date)
  return day === FRIDAY ? 'friday' : day === 0 || day === 6 ? 'weekend' : 'week'
}

export function specialDay(date: IsoDate): ToDo | undefined {
  const [year, month, day] = date.split('-')
  if (month === '11' && weekdayOf(date) === 4 && Math.ceil(Number(day) / 7) === 4) {
    return SPECIAL_DAYS.thanksgiving
  }
  return SPECIAL_DAYS[`${month}-${day}-${year}`] ?? SPECIAL_DAYS[`${month}-${day}`]
}

export function whyGood(couple: Couple, days: DayLetters[], allGood: boolean): Why {
  const clauses = days.map((day) =>
    kindClauses(couple, day).map((clause) => ({ ...clause, D: monthDay(day.date) }))
  )
  const [first, ...others] = clauses
  if (days.length === 1 && first[0]) {
    return reason(WHY_GOOD.one, { E: withArticle(first[0].of), c: first[0].text }, 'saju')
  }
  const shared = first.find(({ text }) =>
    others.every((list) => list.some((clause) => clause.text.en === text.en))
  )
  if (shared) return reason(WHY_GOOD.all, { E: shared.of, c: shared.text }, 'saju')

  const pairs = clauses.flatMap((list, i) =>
    clauses.slice(i + 1).flatMap((later) => list.flatMap((c) => later.map((d) => [c, d] as const)))
  )
  type Told = DayClause & { D: Bi }
  const worth = ([c, d]: readonly [Told, Told]) =>
    c.strength + d.strength + (c.who !== d.who ? 4 : 0)
  for (const [c, d] of pairs.sort((p, q) => worth(q) - worth(p))) {
    if (c.text.en === d.text.en) continue
    const why = reason(
      WHY_GOOD.two,
      { C: c.D, E: withArticle(c.of), c: c.text, D: d.D, F: withArticle(d.of), d: d.text },
      'saju'
    )
    if (wordsIn(why.text.en) <= MOST_WORDS_OF_A_REASON) return why
  }
  const [best] = clauses.flat().sort((p, q) => q.strength - p.strength)
  if (best) {
    return reason(WHY_GOOD.some, { C: best.D, E: withArticle(best.of), c: best.text }, 'saju')
  }
  return reason(allGood ? WHY_GOOD.markGood : WHY_GOOD.markFine, {}, 'both')
}

export function writeGoodDays(
  couple: Couple,
  days: DayForTwo[],
  pickUps: PickUp[]
): DateGroup | null {
  if (!days.length) return null
  const letters = days.map(({ date }) => lettersOf(date))
  const texts: Array<Bi | null> = days.map(({ date }) => {
    const special = specialDay(date)
    return special ? bi(versionFor(couple.voice, special)) : null
  })
  const taken = new Set<Row>()

  /** At most one day comes back to something from the week. */
  const back = pickUps
    .map((pickUp) => ({
      pickUp,
      at: days.findIndex(({ date }, i) => !texts[i] && pickUp.on.includes(partOf(date))),
    }))
    .find(({ at }) => at >= 0)
  if (back) {
    texts[back.at] = fill(PICKED_UP[back.pickUp.id], back.pickUp.holes)
    if (back.pickUp.id === 'numbers') taken.add(GOOD_FOR.home.week[0].any)
  }

  const todo = (day: DayLetters, i: number): Bi => {
    const start = couple.turn + i
    const rest = AREAS.map((_, step) => AREAS[(start + step) % AREAS.length])
    for (const area of [...warmAreas(couple, day), ...rest]) {
      const lines = GOOD_FOR[area][partOf(day.date)]
      for (let step = 0; step < lines.length; step += 1) {
        const row = versionFor(couple.voice, lines[(couple.turn + step) % lines.length])
        if (taken.has(row)) continue
        taken.add(row)
        return bi(row)
      }
    }
    throw new Error('couple report: more days than things to do')
  }
  const allGood = days.every(({ goodForBoth }) => goodForBoth)
  return {
    title: bi(allGood ? DATES_TITLE.goodBoth : DATES_TITLE.fineBoth),
    items: letters.map((day, i) => ({
      from: day.date,
      to: day.date,
      label: dayLabel(day.date),
      text: texts[i] ?? todo(day, i),
    })),
    why: whyGood(couple, letters, allGood),
  }
}

/** For a crush: a Friday to ask for, because the message says Friday, and one day instead of it. */
export function writeDaysToAsk(couple: Couple, days: DayForTwo[]): DateGroup | null {
  if (!days.length) return null
  return {
    title: bi(DATES_TITLE.ask),
    items: days.map(({ date }) => ({
      from: date,
      to: date,
      label: dayLabel(date),
      text:
        weekdayOf(date) === FRIDAY
          ? bi(ASK_DAY.friday)
          : fill(ASK_DAY.other, { D: weekdayName(date) }),
    })),
    why: whyGood(
      couple,
      days.map(({ date }) => lettersOf(date)),
      days.every(({ goodForBoth }) => goodForBoth)
    ),
  }
}
