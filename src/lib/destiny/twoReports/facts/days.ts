/** Which days are good for meeting people, and why. */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { exactFastContacts } from '@/lib/calendar-engine/exactContacts'
import { SIGN_RULERS_BY_SIGN } from '@/lib/astrology/foundation/dignities'
import { periodRelations } from '@/lib/destiny/periodFacts'
import type { Span } from '../types'
import { signIndex, type ReportContext } from './context'
import { addDays, dayGap, eachDay, inside, isFamilyDay } from './dates'
import { charmBranchOf, RUB } from './months'

export const SIGN_NAMES = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const

const SLOW = new Set(['Saturn', 'Uranus', 'Neptune', 'Pluto'])
const HARD = new Set(['conjunction', 'square', 'opposition'])

export interface Contact {
  date: string
  body: string
  aspect: string
  target: string
  good: boolean
}

/** Ruler of the sign opposite the rising sign: it stands for the partner. */
export function partnerRuler(asc: number): string {
  return SIGN_RULERS_BY_SIGN[SIGN_NAMES[(signIndex(asc) + 6) % 12]]
}

/** Exact dates to your own Venus, rising point and partner planet. */
export function peopleContacts(c: ReportContext, span: Span = c.span): Contact[] {
  const points = [{ name: 'Venus', longitude: c.longitudes.Venus }]
  if (c.asc !== null) {
    points.push({ name: 'Ascendant', longitude: c.asc })
    const ruler = partnerRuler(c.asc)
    if (ruler !== 'Venus') points.push({ name: ruler, longitude: c.longitudes[ruler] })
  }
  const kindly = (body: string) => body === 'Venus' || body === 'Sun'
  const fast: Contact[] = exactFastContacts({
    points,
    ascLongitude: c.asc,
    timeZone: c.tz,
    firstDate: span.from,
    lastDate: span.to,
  })
    .filter((x) => x.body !== 'Moon')
    .map((x) => ({
      date: x.date,
      body: x.body,
      aspect: x.aspect,
      target: x.target,
      good:
        x.aspect === 'trine' ||
        x.aspect === 'sextile' ||
        (x.aspect === 'conjunction' && kindly(x.body)) ||
        (x.target === 'Ascendant' && x.aspect === 'opposition' && kindly(x.body)),
    }))

  const names = new Set(points.map((p) => p.name))
  const slow: Contact[] = []
  for (const t of c.astro.transits) {
    if (!names.has(t.target)) continue
    const jupiter = t.body === 'Jupiter'
    if (!jupiter && !(SLOW.has(t.body) && HARD.has(t.aspect))) continue
    const from = jupiter ? span.from : addDays(span.from, -3)
    const to = jupiter ? span.to : addDays(span.to, 3)
    for (const e of t.events)
      if (e.kind === 'exact' && e.date >= from && e.date <= to)
        slow.push({
          date: e.date,
          body: t.body,
          aspect: t.aspect,
          target: t.target,
          good: jupiter && t.aspect !== 'square',
        })
  }
  return [...fast, ...slow].sort((a, b) => a.date.localeCompare(b.date))
}

export type DayReason =
  | { id: 'join' }
  | { id: 'half' }
  | { id: 'charm' }
  | { id: 'sky'; body: string; aspect: string; target: string }

export interface GoodDay {
  date: string
  score: number
  reasons: DayReason[]
}

interface ScoredDay extends GoodDay {
  /** A hard contact or a clash: such a day is never sold as easy. */
  press: boolean
}

export function scoreDay(c: ReportContext, date: string, contacts: readonly Contact[]): ScoredDay {
  const p = dayPillarOf(date)
  const kinds = periodRelations(c.natal, p.stem, p.branch)
    .filter((r) => r.natalPillar === 'day')
    .map((r) => r.kind as string)
  const reasons: DayReason[] = []
  let score = 0
  let press = false
  if (kinds.includes('지지육합')) {
    score += 1.5
    reasons.push({ id: 'join' })
  } else if (kinds.includes('반합')) {
    score += 0.7
    reasons.push({ id: 'half' })
  } else if (kinds.some((k) => RUB.has(k))) {
    // An animal that does not get along with yours is no day to sell, charm or not.
    score -= 0.7
    press = true
  }
  if (!press && charmBranchOf(c) === p.branch) {
    score += 1
    reasons.push({ id: 'charm' })
  }
  if (kinds.includes('지지충')) {
    score -= 1.5
    press = true
  }
  for (const x of contacts) {
    const gap = dayGap(x.date, date)
    const heavy = SLOW.has(x.body)
    if (gap > (heavy ? 2 : 1)) continue
    if (heavy) {
      score -= 2
      if (gap <= 1) press = true
      continue
    }
    const big = x.body === 'Venus' || x.body === 'Jupiter' ? 2 : 1
    score += (x.good ? 1 : -1) * big * (gap === 0 ? 1 : 0.5)
    if (gap === 0 && x.good)
      reasons.push({ id: 'sky', body: x.body, aspect: x.aspect, target: x.target })
  }
  return { date, score: Math.round(score * 100) / 100, reasons, press }
}

/**
 * Days worth printing: a clear plus, at least one reason on the day itself, nothing hard on it, and
 * never a day the site calendar calls "Take it easy", never a family holiday, never inside the weeks to
 * `avoid`. Best first; the earlier day wins a tie.
 */
export function goodDays(
  c: ReportContext,
  span: Span,
  contacts: readonly Contact[],
  avoid: readonly Span[] = []
): GoodDay[] {
  return eachDay(span)
    .filter((d) => !isFamilyDay(d) && !c.easyDays.has(d) && !avoid.some((s) => inside(d, s)))
    .map((d) => scoreDay(c, d, contacts))
    .filter((x) => x.score >= 0.7 && x.reasons.length > 0 && !x.press)
    .sort((a, b) => b.score - a.score || a.date.localeCompare(b.date))
    .map(({ date, score, reasons }) => ({ date, score, reasons }))
}
