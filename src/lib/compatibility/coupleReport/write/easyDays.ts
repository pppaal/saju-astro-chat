/** Two or three days in a row to keep small. Never a warning, only what can wait. */
import { spanLabel } from '../dates/labels'
import { lettersOf } from '../dates/letters'
import { plusDays, weekdayOf } from '../dates/pickDays'
import { DATES_TITLE, EASY_FIRST, EASY_SECOND, WHY_EASY } from '../text/dates'
import { bi, fill, joined, pickRow } from '../text/fill'
import type { DateGroup, IsoDate, Who, Why } from '../types'
import { hold, type Couple } from './couple'
import { hardClauses, type HardClause } from './dayClauses'
import { reason } from './reason'

const SATURDAY = 6

function whyEasy(couple: Couple, days: IsoDate[]): Why {
  const clauses = days.flatMap((date) => hardClauses(couple, lettersOf(date)))
  const worth = (c: HardClause, d: HardClause) =>
    c.strength + d.strength + (c.who !== d.who ? 5 : 0) + (c.day.date !== d.day.date ? 4 : 0)
  const [pair] = clauses
    .flatMap((c, i) => clauses.slice(i + 1).map((d) => [c, d] as const))
    .sort(([c, d], [e, f]) => worth(e, f) - worth(c, d))
  if (pair) return reason(WHY_EASY.two, { s: pair[0].middle, t: pair[1].end }, 'saju')
  if (clauses[0]) return reason(WHY_EASY.one, { t: clauses[0].end }, 'saju')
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
