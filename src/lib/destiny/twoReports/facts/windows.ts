/**
 * The stretches of the year in which meeting somebody is most likely by the old rules, each with the
 * one day that is printed. At most three, never two in the same saju month or calendar month.
 */
import type { Span } from '../types'
import type { ReportContext } from './context'
import { goodDays, type Contact, type GoodDay } from './days'
import { addDays, dayGap, inside, monthOf, overlap, overlapDays, spanDays } from './dates'
import { houseSpans, type LoveSignId, type SajuMonth } from './months'

export type SkySign =
  /** With the days Venus really spends there, also where they reach into another year. */
  | { id: 'venusHouse'; house: 5 | 7 | 11; from: string; to: string }
  | { id: 'contact'; body: string; aspect: string; target: string; date: string }

export interface MeetingWindow extends Span {
  /** strong: saju and the planets both point here. maybe: saju alone. */
  strength: 'strong' | 'maybe'
  love: LoveSignId[]
  sky: SkySign[]
  score: number
  /** The best day of the stretch in a month no better stretch has taken. */
  day: GoodDay
  /** Stem and branch of the saju month. */
  pillar: string
}

/** Venus stays in one house for four weeks as a rule, and for four months when it turns back. */
const VENUS_REACH = 130
/** Days around the exact one in which a contact counts. */
const reachOf = (body: string): number => (body === 'Jupiter' ? 7 : 3)

/** Does this sign hold on that day? */
export const skyHolds = (s: SkySign, date: string): boolean =>
  s.id === 'venusHouse' ? inside(date, s) : dayGap(s.date, date) <= reachOf(s.body)

interface SkySpan extends Span {
  sign: SkySign
  weight: number
}

function skySpans(c: ReportContext, contacts: readonly Contact[]): SkySpan[] {
  const out: SkySpan[] = []
  if (c.asc !== null) {
    const wide = {
      from: addDays(c.span.from, -VENUS_REACH),
      to: addDays(c.span.to, VENUS_REACH),
    }
    for (const { house, ...whole } of houseSpans(c, 'Venus', wide)) {
      if (house !== 5 && house !== 7 && house !== 11) continue
      const own = overlap(whole, c.span)
      if (own)
        out.push({
          ...own,
          sign: { id: 'venusHouse', house, ...whole },
          weight: house === 7 ? 3 : 2,
        })
    }
  }
  for (const x of contacts) {
    if (!x.good || (x.body !== 'Venus' && x.body !== 'Jupiter')) continue
    const across = x.target === 'Ascendant' && x.aspect === 'opposition'
    if (!(c.asc === null || x.body === 'Jupiter' || x.aspect === 'conjunction' || across)) continue
    const reach = reachOf(x.body)
    out.push({
      from: addDays(x.date, -reach),
      to: addDays(x.date, reach),
      sign: { id: 'contact', body: x.body, aspect: x.aspect, target: x.target, date: x.date },
      weight:
        x.body === 'Jupiter' || x.aspect === 'conjunction' || x.aspect === 'opposition' ? 3 : 2,
    })
  }
  return out
}

interface Candidate extends Span {
  strength: MeetingWindow['strength']
  sky: SkySign[]
  score: number
  month: SajuMonth
}

function candidates(months: readonly SajuMonth[], sky: readonly SkySpan[]): Candidate[] {
  const out: Candidate[] = []
  for (const month of months) {
    if (!month.loveWeight || spanDays(month) < 7) continue
    for (const k of sky) {
      const o = overlap(month, k)
      if (!o || spanDays(o) < 4) continue
      const also = sky.filter((q) => q !== k && overlap(q, o))
      const extra = also.reduce((sum, q) => sum + q.weight * 0.3, 0)
      out.push({
        ...o,
        strength: 'strong',
        sky: [k.sign, ...also.map((q) => q.sign)],
        score: (month.loveWeight + k.weight + extra) * (spanDays(o) < 7 ? 0.7 : 1),
        month,
      })
    }
    out.push({
      from: month.from,
      to: month.to,
      strength: 'maybe',
      sky: [],
      score: month.loveWeight * 0.6,
      month,
    })
  }
  return out.sort((a, b) => b.score - a.score || a.from.localeCompare(b.from))
}

/** Under a week: widen inside the same saju month, so the reader gets a week, not a long weekend. */
function atLeastAWeek(s: Span, month: Span): Span {
  if (spanDays(s) >= 7) return { from: s.from, to: s.to }
  const end = addDays(s.from, 6)
  const to = end > month.to ? month.to : end
  if (spanDays({ from: s.from, to }) >= 7) return { from: s.from, to }
  const start = addDays(to, -6)
  return { from: start < month.from ? month.from : start, to }
}

export interface WindowOptions {
  take?: number
  /** Weeks without a meeting: the heaviest ones of the year, and for two people the touchy time. */
  avoid?: readonly Span[]
}

export function meetingWindows(
  c: ReportContext,
  months: readonly SajuMonth[],
  contacts: readonly Contact[],
  { take = 3, avoid = [] }: WindowOptions = {}
): MeetingWindow[] {
  if (c.minor) return []
  const out: MeetingWindow[] = []
  const free = (d: GoodDay) => !out.some((o) => monthOf(o.day.date) === monthOf(d.date))
  const daysIn = (span: Span) => goodDays(c, span, contacts, avoid).filter(free)
  for (const w of candidates(months, skySpans(c, contacts))) {
    if (out.length >= take) break
    const pillar = w.month.stem + w.month.branch
    if (out.some((o) => overlapDays(o, w) > 0 || o.pillar === pillar)) continue
    let span = atLeastAWeek(w, w.month)
    let days = daysIn(span)
    if (!days.length) {
      // No day inside passes: reach up to five days further, same saju month, for the nearest one.
      const wide = overlap({ from: addDays(span.from, -5), to: addDays(span.to, 5) }, w.month)
      const [best] = wide ? daysIn(wide) : []
      if (!best) continue
      span = {
        from: best.date < span.from ? best.date : span.from,
        to: best.date > span.to ? best.date : span.to,
      }
      days = daysIn(span)
    }
    // Only a day on which a planet really helps carries its name; without one saju stands alone.
    const backed = days.filter((d) => w.sky.some((s) => skyHolds(s, d.date)))
    if (backed.length) days = backed
    out.push({
      ...span,
      strength: backed.length ? 'strong' : 'maybe',
      love: w.month.love,
      sky: backed.length ? w.sky : [],
      score: Math.round(w.score * 100) / 100,
      day: days[0],
      pillar,
    })
  }
  return out.sort((a, b) => a.from.localeCompare(b.from))
}
