/** Naming a time by its month, for the free page and for short lines. */
import type { Bi, Span } from '../types'
import { monthOf, monthSpan, overlapDays } from '../facts/dates'
import { b, dateWords, monthWord } from '../words'

/** The bought report names days, the free page only months. */
export type Reach = 'day' | 'month'

/** "on August 3" / "in August". */
export const onDay = (date: string, reach: Reach): Bi =>
  reach === 'day'
    ? b(`on ${dateWords.plain(date).en}`, dateWords.plain(date).ko)
    : b(`in ${monthWord(monthOf(date)).en}`, monthWord(monthOf(date)).ko)

/** The calendar month that holds most of a stretch. */
export function mostOf(year: number, s: Span): number {
  let best = monthOf(s.from)
  for (let m = best; m <= monthOf(s.to); m++)
    if (overlapDays(s, monthSpan(year, m)) > overlapDays(s, monthSpan(year, best))) best = m
  return best
}
