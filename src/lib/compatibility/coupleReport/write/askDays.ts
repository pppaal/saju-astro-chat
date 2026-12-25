/** For a crush: two or three days to ask for, and one reason for all of them. */
import { dayLabel, monthDay, weekdayName } from '../dates/labels'
import { lettersOf, type DayLetters } from '../dates/letters'
import { weekdayOf, type DayForTwo } from '../dates/pickDays'
import { ASK_DAY, DATES_TITLE, WHY_GOOD } from '../text/dates'
import { DAYS_AGAINST } from '../text/days'
import { bi, fill, joined, withArticle } from '../text/fill'
import type { Bi, DateGroup, IsoDate, Why } from '../types'
import type { Couple } from './couple'
import { kindClauses, type DayClause } from './dayClauses'
import { sayAgainst } from './dayReasons'
import { reason, wordsIn } from './reason'

/** Two of them name a day: "January 4". */
const MOST_WORDS_OF_A_REASON = 27
const FRIDAY = 5

/** Every day in here has a clause of its own, see `canAskFor`. */
function whyGood(couple: Couple, days: DayLetters[]): Why {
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
  const whys = pairs
    .filter(([c, d]) => c.text.en !== d.text.en)
    .sort((p, q) => worth(q) - worth(p))
    .map(([c, d]) => {
      const [E, F] = [withArticle(c.of), withArticle(d.of)]
      return reason(WHY_GOOD.two, { C: c.D, E, c: c.text, D: d.D, F, d: d.text }, 'saju')
    })
  const length = ({ text }: Why) => wordsIn(text.en)
  return (
    whys.find((why) => length(why) <= MOST_WORDS_OF_A_REASON) ??
    whys.sort((p, q) => length(p) - length(q))[0]
  )
}

/** One tap away: what speaks against these days, for both people. */
function howOf(couple: Couple, days: DayLetters[]): Bi | undefined {
  const said = days.flatMap((day) => {
    const x = sayAgainst(couple, day)
    return x ? [fill(DAYS_AGAINST.day, { D: monthDay(day.date), x })] : []
  })
  return said.length ? joined(...said, bi(DAYS_AGAINST.end)) : undefined
}

/** Only a day with something kind to say about one of the two. */
export const canAskFor = (couple: Couple, date: IsoDate) =>
  kindClauses(couple, lettersOf(date)).length > 0

/** A Friday to ask for, because the message says Friday, and under it one day instead of it. */
export function writeDaysToAsk(couple: Couple, found: DayForTwo[]): DateGroup | null {
  if (!found.length) return null
  const isFriday = ({ date }: DayForTwo) => weekdayOf(date) === FRIDAY
  const days = [...found].sort((p, q) => Number(isFriday(q)) - Number(isFriday(p)))
  const firstOther = days.find((day) => !isFriday(day))
  const letters = days.map(({ date }) => lettersOf(date))
  const how = howOf(couple, letters)
  return {
    title: bi(DATES_TITLE.ask),
    items: days.map(({ date }) => ({
      from: date,
      to: date,
      label: dayLabel(date),
      text:
        weekdayOf(date) === FRIDAY
          ? bi(ASK_DAY.friday)
          : fill(date === firstOther?.date ? ASK_DAY.other : ASK_DAY.otherToo, {
              D: weekdayName(date),
            }),
    })),
    why: { ...whyGood(couple, letters), ...(how && { how }) },
  }
}
