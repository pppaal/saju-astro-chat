/** Money: the best time to be paid and the time to keep it together. */
import type { Span } from '../types'
import type { ReportContext } from './context'
import { addDays, overlap, spanDays } from './dates'
import { GROUP_OF, houseSpans, type RoleId, type SajuMonth } from './months'

export interface MoneyStretch extends Span {
  role: RoleId
  /** Letters of the saju month, for the technical reason. */
  pillar: string
  /** Venus stands in the money part of the chart in these days. */
  venus: boolean
}

export interface MoneyFacts {
  /** Months whose letter stands for money, at most two, in order. Empty: all lie in weeks to wait. */
  good: MoneyStretch[]
  /** A month whose letter stands for people who want a share. */
  careful: MoneyStretch | null
}

/** Shorter than this, and nobody can plan with it. */
const MIN_DAYS = 10

/** The longest part of a stretch outside the closed weeks, or null. */
function openPart(s: Span, closed: readonly Span[]): Span | null {
  let parts: Span[] = [{ from: s.from, to: s.to }]
  for (const h of closed)
    parts = parts.flatMap((p) => {
      const o = overlap(p, h)
      if (!o) return [p]
      return [
        { from: p.from, to: addDays(o.from, -1) },
        { from: addDays(o.to, 1), to: p.to },
      ].filter((q) => q.from <= q.to)
    })
  const [best] = parts.sort((a, b) => spanDays(b) - spanDays(a) || a.from.localeCompare(b.from))
  return best && spanDays(best) >= MIN_DAYS ? best : null
}

export function moneyFacts(
  c: ReportContext,
  months: readonly SajuMonth[],
  /** Weeks in which nothing is asked for: the waiting weeks at work and the heavy weeks. */
  closed: readonly Span[]
): MoneyFacts | null {
  if (c.minor) return null
  const venus = c.asc === null ? [] : houseSpans(c, 'Venus', c.span).filter((s) => s.house === 2)
  const ranked = (group: 'wealth' | 'companion', shut: readonly Span[]) =>
    months
      .filter((m) => GROUP_OF[m.role] === group)
      .flatMap((m) => {
        const whole = openPart(m, shut)
        if (!whole) return []
        const near = venus.map((v) => overlap(v, whole)).find((o) => o && spanDays(o) >= MIN_DAYS)
        // Venus helps the month to earn. For the month to be careful it says nothing.
        const helped = group === 'wealth' && !!near
        const topic = GROUP_OF[m.topic] === group
        const stretch: MoneyStretch = {
          ...(helped && near ? near : whole),
          role: m.role,
          pillar: m.stem + m.branch,
          venus: helped,
        }
        const score =
          Number(topic) + 2 * Number(helped) + Number(m.helper) * 0.5 + Number(m.role === '겁재')
        return [{ stretch, score }]
      })
      .sort((a, b) => b.score - a.score || a.stretch.from.localeCompare(b.stretch.from))
  return {
    good: ranked('wealth', closed)
      .slice(0, 2)
      .map((x) => x.stretch)
      .sort((a, b) => a.from.localeCompare(b.from)),
    careful: ranked('companion', [])[0]?.stretch ?? null,
  }
}
