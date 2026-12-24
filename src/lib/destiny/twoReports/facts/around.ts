/** Someone from before, the touchy month, the year's animal, the last year of the same animal. */
import { sweLongitudeAt } from '@/lib/calendar-engine/exactContacts'
import { periodRelations } from '@/lib/destiny/periodFacts'
import type { LuckRelation } from '@/lib/saju/currentUnse'
import type { Span } from '../types'
import type { ReportContext } from './context'
import { eachDay, spanDays } from './dates'
import { houseSpans, linksOf, roleOf, type LinkHow, type RoleId, type SajuMonth } from './months'

/** How a year or a month meets the partner seat. */
export type SeatLink = 'join' | 'half' | 'clash' | 'rub' | 'none'

export function seatLinkOf(relations: readonly LuckRelation[]): SeatLink {
  const kinds = relations
    .filter((r) => r.natalPillar === 'day' && !r.kind.startsWith('천간'))
    .map((r) => r.kind as string)
  if (kinds.includes('지지충')) return 'clash'
  if (kinds.includes('지지육합')) return 'join'
  if (kinds.includes('반합') || kinds.includes('지지삼합')) return 'half'
  return kinds.some((k) => ['지지형', '지지파', '지지해', '원진'].includes(k)) ? 'rub' : 'none'
}

export interface YearFacts {
  year: number
  stem: string
  branch: string
  seat: SeatLink
  /** The old names of that tie, for the technical line. */
  seatKinds: string[]
  /** What the year letter does to the family, work and side-project pillars. */
  touches: Array<{ area: 'year' | 'month' | 'time'; how: LinkHow }>
  /** A new ten-year chapter that starts inside this year. */
  chapter: { date: string; role: RoleId; before: RoleId } | null
}

export function yearFacts(c: ReportContext): YearFacts {
  const { stem, branch } = c.facts.year
  const relations = periodRelations(c.natal, stem, branch)
  const luck = c.facts.luck
  const start = luck.startsInYear
  const before = luck.inForce[0]
  const inYear = start && start.startDate >= c.span.from && start.startDate <= c.span.to
  return {
    year: c.year,
    stem,
    branch,
    seat: seatLinkOf(relations),
    seatKinds: relations
      .filter((r) => r.natalPillar === 'day' && !r.kind.startsWith('천간'))
      .map((r) => r.kind as string),
    touches: linksOf(relations).flatMap((l) =>
      l.area === 'year' || l.area === 'month' || l.area === 'time'
        ? [{ area: l.area, how: l.how }]
        : []
    ),
    chapter:
      inYear && before && before.stem !== start.stem
        ? {
            date: start.startDate,
            role: roleOf(c.natal.dayStem, start.stem),
            before: roleOf(c.natal.dayStem, before.stem),
          }
        : null,
  }
}

/** The last year with the same animal, twelve years ago. A question about it, never a proof. */
export interface PastYear {
  year: number
  /** Age during that year. */
  age: number
  touch: { area: 'day' | 'month' | 'year' | 'time'; how: LinkHow }
}

export function pastYear(c: ReportContext): PastYear | null {
  const year = c.year - 12
  const age = c.ageOnJan1 - 12
  // Younger than ten: nobody can answer it.
  if (age < 10) return null
  // Same animal, same lower-letter ties. The upper letter differs, so only lower ties count.
  const links = linksOf(
    periodRelations(c.natal, c.facts.year.stem, c.facts.year.branch).filter(
      (r) => !r.kind.startsWith('천간')
    )
  )
  for (const area of ['day', 'month', 'year', 'time'] as const) {
    if (area === 'day' && c.minor) continue
    const link =
      links.find((l) => l.area === area && l.how !== 'rub') ?? links.find((l) => l.area === area)
    if (link) return { year, age, touch: { area, how: link.how } }
  }
  return null
}

/** Months whose lower letter clashes with the partner seat. */
export function touchyMonths(
  c: ReportContext,
  months: readonly SajuMonth[]
): Array<Span & { branch: string }> {
  if (c.minor) return []
  return months
    .filter((m) => m.links.some((l) => l.area === 'day' && l.how === 'clash') && spanDays(m) >= 7)
    .map(({ from, to, branch }) => ({ from, to, branch }))
}

export interface ReturnFacts extends Span {
  /** 5: once dated or liked. 7: once with. 11: friend. venus: Mercury over your own Venus. */
  who: 5 | 7 | 11 | 'venus'
  /** Days inside the stretch in which that house or point is touched. */
  peak: Span
}

/** Mercury backward: old matters come back. Only where the chart has a house or a point for a person. */
export function returnsOf(c: ReportContext): ReturnFacts[] {
  if (c.minor) return []
  const stations = c.astro.stations.filter((s) => s.body === 'Mercury')
  const out: ReturnFacts[] = []
  stations.forEach((s, i) => {
    if (s.kind !== 'R') return
    const next = stations[i + 1]
    if (!next || s.date > c.span.to || next.date < c.span.from) return
    const span = { from: s.date, to: next.date }
    const spans = houseSpans(c, 'Mercury', span)
    const at = (house: number) => spans.find((h) => h.house === house)
    const venus = c.longitudes.Venus
    const near = eachDay(span).filter((d) => {
      const gap = sweLongitudeAt('Mercury', Date.parse(`${d}T18:00:00Z`)) - venus
      return Math.abs(((gap + 540) % 360) - 180) <= 1.5
    })
    for (const house of [7, 5, 11] as const) {
      const hit = at(house)
      if (!hit) continue
      out.push({ ...span, who: house, peak: { from: hit.from, to: hit.to } })
      return
    }
    if (near.length)
      out.push({ ...span, who: 'venus', peak: { from: near[0], to: near[near.length - 1] } })
  })
  return out
}
