/** For a crush: two or three days to ask for, and one reason for all of them. */
import { dayLabel, monthDay, weekdayName } from '../dates/labels'
import { lettersOf, type DayLetters } from '../dates/letters'
import { weekdayOf, type DayForTwo } from '../dates/pickDays'
import { ASK_DAY, DATES_TITLE, WHY_GOOD } from '../text/dates'
import { bi, fill, withArticle } from '../text/fill'
import type { Bi, DateGroup, Why } from '../types'
import type { Couple } from './couple'
import { kindClauses, type DayClause } from './dayClauses'
import { reason, wordsIn } from './reason'

/** Two of them name a day: "January 4". */
const MOST_WORDS_OF_A_REASON = 27
const FRIDAY = 5

function whyGood(couple: Couple, days: DayLetters[], allGood: boolean): Why {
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

/** A Friday to ask for, because the message says Friday, and one day instead of it. */
export function writeDaysToAsk(couple: Couple, days: DayForTwo[]): DateGroup | null {
  if (!days.length) return null
  const firstOther = days.find(({ date }) => weekdayOf(date) !== FRIDAY)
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
    why: whyGood(
      couple,
      days.map(({ date }) => lettersOf(date)),
      days.every(({ goodForBoth }) => goodForBoth)
    ),
  }
}
