/**
 * The stretches of the year in which meeting somebody is most likely by the old rules, each with the
 * days worth printing. At most three, never two in the same saju month.
 */
import type { Span } from '../types'
import type { ReportContext } from './context'
import { goodDays, type Contact, type GoodDay } from './days'
import { addDays, overlap, overlapDays, spanDays } from './dates'
import { houseSpans, type LoveSignId, type SajuMonth } from './months'

export type SkySign =
  | { id: 'venusHouse'; house: 5 | 7 | 11 }
  | { id: 'contact'; body: string; aspect: string; target: string; date: string }

export interface MeetingWindow extends Span {
  /** strong: saju and the planets both point here. maybe: saju alone. */
  strength: 'strong' | 'maybe'
  love: LoveSignId[]
  sky: SkySign[]
  score: number
  /** Best first. Never empty. */
  days: GoodDay[]
  /** Stem and branch of the saju month. */
  pillar: string
}

interface SkySpan extends Span {
  sign: SkySign
  weight: number
}

function skySpans(c: ReportContext, contacts: readonly Contact[]): SkySpan[] {
  const out: SkySpan[] = []
  if (c.asc !== null)
    for (const s of houseSpans(c, 'Venus', c.span))
      if (s.house === 5 || s.house === 7 || s.house === 11)
        out.push({
          from: s.from,
          to: s.to,
          sign: { id: 'venusHouse', house: s.house },
          weight: s.house === 7 ? 3 : 2,
        })
  for (const x of contacts) {
    if (!x.good || (x.body !== 'Venus' && x.body !== 'Jupiter')) continue
    const across = x.target === 'Ascendant' && x.aspect === 'opposition'
    if (!(c.asc === null || x.body === 'Jupiter' || x.aspect === 'conjunction' || across)) continue
    const reach = x.body === 'Jupiter' ? 7 : 3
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

export function meetingWindows(
  c: ReportContext,
  months: readonly SajuMonth[],
  contacts: readonly Contact[],
  take = 3
): MeetingWindow[] {
  if (c.minor) return []
  const out: MeetingWindow[] = []
  for (const w of candidates(months, skySpans(c, contacts))) {
    if (out.length >= take) break
    const pillar = w.month.stem + w.month.branch
    if (out.some((o) => overlapDays(o, w) > 0 || o.pillar === pillar)) continue
    let span = atLeastAWeek(w, w.month)
    let days = goodDays(c, span, contacts)
    if (!days.length) {
      // No day inside passes: reach up to five days further, same saju month, for the nearest one.
      const wide = overlap({ from: addDays(span.from, -5), to: addDays(span.to, 5) }, w.month)
      const [best] = wide ? goodDays(c, wide, contacts) : []
      if (!best) continue
      span = {
        from: best.date < span.from ? best.date : span.from,
        to: best.date > span.to ? best.date : span.to,
      }
      days = goodDays(c, span, contacts)
    }
    out.push({
      ...span,
      strength: w.strength,
      love: w.month.love,
      sky: w.sky,
      score: Math.round(w.score * 100) / 100,
      days,
      pillar,
    })
  }
  return out.sort((a, b) => a.from.localeCompare(b.from))
}
