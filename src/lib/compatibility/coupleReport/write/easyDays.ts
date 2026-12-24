/** Two or three days in a row to keep small. Never a warning, only what can wait. */
import { spanLabel, weekdayName } from '../dates/labels'
import { lettersOf } from '../dates/letters'
import { plusDays, weekdayOf } from '../dates/pickDays'
import { ELEMENT_NAME } from '../facts/letters'
import { DATES_TITLE, EASY_FIRST, EASY_SECOND, WHY_EASY } from '../text/dates'
import { bi, fill, joined, pickRow } from '../text/fill'
import type { DateGroup, IsoDate, Who, Why } from '../types'
import { hold, type Couple } from './couple'
import { capital, hardClauses, type HardClause } from './dayClauses'
import { reason } from './reason'

const SATURDAY = 6

function whyEasy(couple: Couple, days: IsoDate[]): Why {
  const clauses = days.flatMap((date) => hardClauses(couple, lettersOf(date)))
  /** Best a pair in which both people and two days come up. */
  const worth = (c: HardClause, d: HardClause) =>
    c.strength +
    d.strength +
    (new Set([...c.who, ...d.who]).size > 1 ? 5 : 0) +
    (c.day.date !== d.day.date ? 4 : 0)
  const [pair] = clauses
    .flatMap((c, i) => clauses.slice(i + 1).map((d) => [c, d] as const))
    /** "It’s also a Metal day" has no room for two people at once. */
    .filter(([c, d]) => c.day.date !== d.day.date || d.who.length === 1)
    .sort(([c, d], [e, f]) => worth(e, f) - worth(c, d))
  if (pair) {
    const [c, d] = pair
    if (c.rest && c.rest.en === d.rest?.en && c.day.element === d.day.element) {
      const [D, E] = [c, d].map(({ day }) => weekdayName(day.date))
      const Z = capital(ELEMENT_NAME[c.day.element])
      return reason(WHY_EASY.sameElement, { D, E, Z, r: c.rest }, 'saju')
    }
    const t = c.day.date === d.day.date ? d.also : d.text
    return reason(WHY_EASY.two, { s: c.text, t }, 'saju')
  }
  if (clauses[0]) return reason(WHY_EASY.one, { s: clauses[0].text }, 'saju')
  return reason(WHY_EASY.mark, {}, 'both')
}

export function writeEasyDays(
  couple: Couple,
  window: { from: IsoDate; to: IsoDate } | null
): DateGroup | null {
  if (!window) return null
  const { from, to } = window
  const days = [0, 1, 2].map((step) => plusDays(from, step)).filter((date) => date <= to)
  const weekend = days.length === 2 && weekdayOf(from) === SATURDAY
  const [first] = pickRow(EASY_FIRST[weekend ? 'weekend' : 'week'], couple.turn)
  const who = (couple.turn % 2) as Who
  const second = fill(EASY_SECOND[couple.people[who].animal], hold(couple, { N: who }))
  return {
    title: bi(DATES_TITLE.easy),
    items: [{ from, to, label: spanLabel(from, to), text: joined(bi(first), second) }],
    why: whyEasy(couple, days),
  }
}
