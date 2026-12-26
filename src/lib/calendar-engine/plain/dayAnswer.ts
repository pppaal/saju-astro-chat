/**
 * What a day says first, in one place: the line to act on and why it is true for this birthday. The
 * Today card, the day window, the example month, the shared text and the calendar file all ask here, so
 * the same day never gives two answers.
 *
 *  - A day with `acts` (dayActs.ts): the lead row and its because. Those lines are plain and never say
 *    'today', so they go out as they are.
 *  - A day without (a saved month from before, a day without evidence): the older line of the day and the
 *    engine's short reason, in the plain words of plainGloss.
 *
 * Pure: whether the day is today comes in as an argument.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import { gloss } from './plainGloss'
import type { DayAct, PlainDay, PlainEvidence, PlainReason } from './plainTypes'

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

/**
 * Rows of the evidence that have a name a reader can check: the animal, the element, an old named day, the
 * hours. What the engine also counts (patterns of the chart, hidden stems, phases) is a word from a textbook.
 */
const PLAIN_ROW = /^(?:rel:|stem$|branchFlow|marker:|hours)/
/** A planet of the day at the reader's own planet, rising sign or top of the chart. No lots, no nodes. */
const OWN_SKY =
  /^astro:\S+ \S (?:Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Ascendant|MC)$/u

/**
 * The Korean-astrology reasons of the fold: first the ones the window has just named, then the rest of the
 * card's own rows. The card alone keeps three at most, and used to leave out the very reason of the 'Why:'.
 */
export function foldReasons(day: PlainDay): PlainReason[] {
  if (!day.ev) return []
  const { groups, saju } = day.ev
  const named = (day.acts?.keys ?? []).flatMap(
    (k) => groups.find((g) => g.key === k && g.system === 'saju') ?? []
  )
  const rest = saju.filter((r) => PLAIN_ROW.test(r.key) && !r.everyone)
  return [...named, ...rest.filter((r) => !named.some((n) => n.key === r.key))]
}

/**
 * The Western reason of the fold: the contact with the reader's own chart the window has named, else the
 * strongest one. null: nothing the reader could call their own. What is the same for everybody says nothing
 * about the reader, so it is not shown.
 */
export function westReason(ev: PlainEvidence, named: readonly string[] = []): PlainReason | null {
  const own = ev.groups.filter((g) => !g.everyone && OWN_SKY.test(g.key))
  return own.find((g) => named.includes(g.key)) ?? own[0] ?? null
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
