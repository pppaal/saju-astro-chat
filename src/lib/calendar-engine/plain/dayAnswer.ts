/**
 * What a day says first, in one place: the line to act on and why it is true for this birthday. The
 * Today card, the day window, the example month, the shared text and the calendar file all ask here, so
 * the same day never gives two answers.
 *
 *  - A day with `acts` (dayActs.ts): the lead row and its because. Those lines are plain and never say
 *    'today', so they go out as they are.
 *  - A day without (a saved month from before, or no reason that is sure with an unknown birth time):
 *    the older line of the day and the engine's short reason, in the plain words of plainGloss.
 *
 * Pure: whether the day is today comes in as an argument.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import { gloss } from './plainGloss'
import { SIGN_TIES, ui } from './plainWords'
import type { DayAct, MonthKey, PlainDay, PlainReason } from './plainTypes'

export interface DayAnswer {
  line: string
  /** null: this day has no reason to show. */
  why: string | null
}

export interface DayAnswerOptions {
  /** true: the older line may say 'today'. */
  isToday?: boolean
  lunarYearAnimal?: string
}

/** The because of a row under the 'Why:' of the day. null: the 'Why:' has said it already. */
export const becauseOf = (act: DayAct): string | null =>
  act.short === undefined ? act.why : act.short

/** The rows of a day with the one on the mark's side first. Empty without `acts`. */
export function actRows(
  day: PlainDay
): Array<DayAct & { side: 'do' | 'leave'; because: string | null }> {
  const a = day.acts
  if (!a) return []
  const order = a.lead === 'do' ? (['do', 'leave'] as const) : (['leave', 'do'] as const)
  return order.flatMap((side) => {
    const act = a[side]
    return act ? [{ ...act, side, because: becauseOf(act) }] : []
  })
}

export interface SignTableRow {
  part: string
  name: string
  text: string
  /** The counted reason behind this row; missing when it was too small to count. */
  reason?: PlainReason
}

/** The day beside the reader's own element and their animals, one row each. Empty on a month saved before. */
export function signTable(day: PlainDay, key: MonthKey | undefined, L: AppLocale): SignTableRow[] {
  const { acts, ev } = day
  if (!acts?.ties || !key) return []
  const groups = ev?.groups ?? []
  const rows: SignTableRow[] = key.signs.map((s, i) => ({
    part: s.part,
    name: s.animal,
    text: SIGN_TIES[acts.ties?.[i] ?? 'none'][L],
    reason: groups.find((g) => /^rel:/.test(g.key) && g.key.endsWith(`|${s.at}|b`)),
  }))
  if (acts.own && key.own)
    rows.unshift({
      part: ui('you', L),
      name: key.own,
      text: acts.own,
      reason: groups.find((g) => g.key === 'stem'),
    })
  return rows
}

/**
 * The Korean-astrology reasons of the fold: first the ones the window has just named, then the rest of the
 * card's own rows. The card alone keeps three at most, and used to leave out the very reason of the 'Why:'.
 */
export function foldReasons(day: PlainDay): PlainReason[] {
  if (!day.ev) return []
  const { groups, saju } = day.ev
  const named = (day.acts?.keys ?? []).flatMap((k) => groups.find((g) => g.key === k) ?? [])
  return [...named, ...saju.filter((r) => !named.some((n) => n.key === r.key))]
}

export function dayAnswer(
  day: PlainDay,
  locale: AppLocale,
  { isToday = false, lunarYearAnimal }: DayAnswerOptions = {}
): DayAnswer {
  const lead = actRows(day)[0]
  if (lead) return { line: lead.text, why: lead.why }
  const words = (s: string) =>
    gloss(isToday ? s : undateText(s, locale === 'ko'), locale, { lunarYearAnimal })
  const why = day.ev ? (day.ev.because.short ?? day.ev.because.text) : null
  return { line: words(day.lineParts?.rest ?? day.line), why: why ? words(why) : null }
}
