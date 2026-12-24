/**
 * Three more kinds of day for one version: to ask for something at work, to sign or sort money papers, and
 * to have a talk that matters. The table report has no place for them, a longer text does. They keep to the
 * same stretches as everything else in ./picks: no ask outside the weeks for asking, nothing in a heavy
 * week or in the weeks to wait with work, no money in the month to be careful, no talk and no ask of two
 * people in their touchy time, and never a day on which a planet stands at a hard angle to the chart.
 */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { exactFastContacts, type ExactContact } from '@/lib/calendar-engine/exactContacts'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { CHEONEUL_GWIIN_MAP } from '@/lib/saju/constants'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import type { Span } from '../types'
import type { ReportContext } from './context'
import { dayGap, dayKindOf, eachDay, inside, isBusinessDay, isTakenDay, weekdayOf } from './dates'
import { HARD, HEAVY_BODIES } from './heavy'
import { GROUP_OF, houseSpans, linksOf, roleOf, type HouseSpan, type RoleId } from './months'
import type { ReportFacts, VersionFacts } from './index'
import { tieOf, type AskStretch, type PillarTie } from './work'

export const EXTRA_KINDS = ['work', 'money', 'talk'] as const
export type ExtraKind = (typeof EXTRA_KINDS)[number]

/** Why this day. Ids only: the words belong to the text that uses them. */
export type ExtraReason =
  /** The animal of the day gets along with yours for work or for the person closest to you. */
  | { id: 'tie'; area: 'month' | 'day'; animals: NonNullable<PillarTie['animals']> }
  /** The upper letter stands for people who decide or teach (work), or for saying what you think (talk). */
  | { id: 'role'; role: RoleId; letter: 'upper' | 'lower' }
  /** The day carries the element that stands for money. */
  | { id: 'moneyElement'; letters: 1 | 2 }
  | { id: 'moneyMonth' }
  /** One of the two helper animals of the birth day. */
  | { id: 'helper' }
  | { id: 'sky'; body: string; aspect: string; target: string }
  | { id: 'house'; body: string; house: number; from: string; to: string }

export interface ExtraDay {
  kind: ExtraKind
  date: string
  score: number
  reasons: ExtraReason[]
}

const MAX_DAYS = 3
/** Days between two of one kind. */
const APART: Readonly<Record<ExtraKind, number>> = { work: 28, money: 28, talk: 40 }
const MONDAY = 1
const FRIDAY = 5

const POINTS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const
const EASY = new Set(['trine', 'sextile', 'conjunction'])
const ANGLED = new Set(['square', 'opposition'])

interface Sky {
  /** Exact contacts of the fast planets on that day, the Moon left out. */
  on: (date: string) => ExactContact[]
  /** Something hard is exact on the day, a slow planet within two days, or Mercury walks backward. */
  shut: (date: string) => boolean
  /** Planets in the parts of the chart for money, own and shared. */
  moneyHouse: (date: string) => ({ body: string } & HouseSpan) | null
}

function mercuryBackward(c: ReportContext): Span[] {
  const turns = c.astro.stations.filter((s) => s.body === 'Mercury')
  const out: Span[] = []
  let from: string | null = turns[0]?.kind === 'D' ? c.astro.window.from : null
  for (const t of turns) {
    if (t.kind === 'R') from = t.date
    else if (from) {
      out.push({ from, to: t.date })
      from = null
    }
  }
  if (from) out.push({ from, to: c.astro.window.toExclusive })
  return out
}

function readSky(c: ReportContext): Sky {
  const points = POINTS.filter((name) => name !== 'Moon' || c.asc !== null).map((name) => ({
    name: name as string,
    longitude: c.longitudes[name],
  }))
  if (c.asc !== null) points.push({ name: 'Ascendant', longitude: c.asc })
  if (c.mc !== null) points.push({ name: 'MC', longitude: c.mc })
  const byDay = new Map<string, ExactContact[]>()
  for (const x of exactFastContacts({
    points,
    ascLongitude: c.asc,
    timeZone: c.tz,
    firstDate: c.span.from,
    lastDate: c.span.to,
  }))
    if (x.body !== 'Moon') byDay.set(x.date, [...(byDay.get(x.date) ?? []), x])

  const slow = c.astro.transits
    .filter((t) => (HEAVY_BODIES as readonly string[]).includes(t.body) && HARD.has(t.aspect))
    .flatMap((t) => t.events.filter((e) => e.kind === 'exact').map((e) => e.date))
  const jupiter = new Set(
    c.astro.transits
      .filter((t) => t.body === 'Jupiter' && ANGLED.has(t.aspect))
      .flatMap((t) => t.events.filter((e) => e.kind === 'exact').map((e) => e.date))
  )
  const backward = mercuryBackward(c)
  const houses =
    c.asc === null
      ? []
      : (['Venus', 'Mercury', 'Sun'] as const).flatMap((body) =>
          houseSpans(c, body, c.span)
            .filter((s) => s.house === 2 || s.house === 8)
            .map((s) => ({ body, ...s }))
        )
  const on = (d: string) => byDay.get(d) ?? []
  return {
    on,
    shut: (d) =>
      on(d).some(roughOn) ||
      slow.some((s) => dayGap(s, d) <= 2) ||
      jupiter.has(d) ||
      backward.some((s) => inside(d, s)),
    moneyHouse: (d) => houses.find((s) => inside(d, s)) ?? null,
  }
}

/** The same sky for every version and for every round with the site calendar. */
const skies = new WeakMap<object, Sky>()
function skyOf(c: ReportContext): Sky {
  const known = skies.get(c.facts)
  if (known) return known
  const sky = readSky(c)
  skies.set(c.facts, sky)
  return sky
}

/** A fast planet at a hard angle to a point of the chart, or Mars right on it. */
export const roughOn = ({ body, aspect }: Pick<ExactContact, 'body' | 'aspect'>): boolean =>
  ANGLED.has(aspect) || (body === 'Mars' && aspect === 'conjunction')

const helping = (x: ExactContact, targets: readonly string[], bodies: readonly string[]) =>
  EASY.has(x.aspect) && targets.includes(x.target) && bodies.includes(x.body)

/** Best first, apart from each other, and never the same animal twice. The earlier day wins a tie. */
function pick(kind: ExtraKind, list: readonly ExtraDay[], taken: ReadonlySet<string>): ExtraDay[] {
  const out: ExtraDay[] = []
  const animal = (d: string) => dayPillarOf(d).branch
  for (const x of [...list].sort((a, b) => b.score - a.score || a.date.localeCompare(b.date))) {
    if (out.length >= MAX_DAYS) break
    if (taken.has(x.date)) continue
    if (out.some((o) => dayGap(o.date, x.date) < APART[kind] || animal(o.date) === animal(x.date)))
      continue
    out.push(x)
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Under 19 there are none. `asks`: the weeks for asking that the report names. `named`: days that carry a
 * name already.
 */
export function extraDays(
  f: ReportFacts,
  v: VersionFacts,
  asks: readonly AskStretch[],
  named: ReadonlySet<string>
): ExtraDay[] {
  const c = f.context
  if (c.minor) return []
  const { dayStem } = c.natal
  const sky = skyOf(c)
  const heavy = f.heavy?.weeks ?? []
  const touchy = v.version === 'with' ? f.touchy : []
  const careful = f.money?.careful ? [f.money.careful] : []
  const holds = f.work.hold
  // On the first day of a saju month the letters of the month change at some hour: the reason would be half true.
  const turns = new Set(f.months.map((m) => m.from))
  const free = eachDay(c.span).filter(
    (d) =>
      d >= c.today &&
      !turns.has(d) &&
      !isTakenDay(d) &&
      !c.easyDays.has(d) &&
      !heavy.some((s) => inside(d, s)) &&
      !sky.shut(d)
  )
  const read = (d: string) => {
    const p = dayPillarOf(d)
    const links = linksOf(periodRelations(c.natal, p.stem, p.branch))
    const tie = (area: 'month' | 'day'): ExtraReason | null => {
      const animals = tieOf(links.find((l) => l.area === area && l.how === 'join')?.kinds ?? [])
      return animals?.animals ? { id: 'tie', area, animals: animals.animals } : null
    }
    return {
      upper: roleOf(dayStem, p.stem),
      lower: roleOf(dayStem, BRANCH_MAIN_QI[p.branch]),
      helper: (CHEONEUL_GWIIN_MAP[dayStem] ?? []).includes(p.branch),
      tie,
      clash: links.some((l) => l.how === 'clash' && ['day', 'month', 'self'].includes(l.area)),
      rubs: links.some((l) => l.how !== 'join' && ['day', 'self'].includes(l.area)),
    }
  }
  const skyReason = ({ body, aspect, target }: ExactContact): ExtraReason => ({
    id: 'sky',
    body,
    aspect,
    target,
  })
  const day = (kind: ExtraKind, date: string, parts: Array<[number, ExtraReason | null]>) => ({
    kind,
    date,
    score: Math.round(parts.reduce((sum, [n]) => sum + n, 0) * 100) / 100,
    reasons: parts.flatMap(([, r]) => r ?? []),
  })

  const work = free.flatMap((d): ExtraDay[] => {
    const stretch = asks.find((s) => inside(d, s))
    const weekday = weekdayOf(d)
    if (!stretch || !isBusinessDay(d) || weekday === MONDAY || weekday === FRIDAY) return []
    if ([...holds, ...touchy].some((s) => inside(d, s))) return []
    const q = read(d)
    if (q.clash) return []
    const parts: Array<[number, ExtraReason | null]> = []
    const tie = q.tie('month')
    if (tie) parts.push([2, tie])
    if (GROUP_OF[q.upper] === 'officer' || GROUP_OF[q.upper] === 'resource')
      parts.push([1, { id: 'role', role: q.upper, letter: 'upper' }])
    if (q.helper) parts.push([1, { id: 'helper' }])
    for (const x of sky.on(d))
      if (helping(x, ['MC', 'Sun', 'Jupiter'], ['Venus', 'Sun', 'Mercury']))
        parts.push([1, skyReason(x)])
    if (!parts.length) return []
    if (stretch.strength === 'strong') parts.push([1.5, null])
    const out = day('work', d, parts)
    return out.score >= 2 ? [out] : []
  })

  const money = free.flatMap((d): ExtraDay[] => {
    if (!isBusinessDay(d) || [...careful, ...holds].some((s) => inside(d, s))) return []
    const q = read(d)
    const letters = [q.upper, q.lower].filter((r) => GROUP_OF[r] === 'wealth').length
    if (!letters || q.clash) return []
    const parts: Array<[number, ExtraReason | null]> = [
      [letters, { id: 'moneyElement', letters: letters as 1 | 2 }],
    ]
    const month = f.months.find((m) => inside(d, m))
    if (month && [month.role, month.topic].some((r) => GROUP_OF[r] === 'wealth'))
      parts.push([1, { id: 'moneyMonth' }])
    if (q.helper) parts.push([1, { id: 'helper' }])
    const tie = q.tie('month') ?? q.tie('day')
    if (tie) parts.push([1, tie])
    const house = sky.moneyHouse(d)
    if (house)
      parts.push([
        1,
        { id: 'house', body: house.body, house: house.house ?? 2, from: house.from, to: house.to },
      ])
    const out = day('money', d, parts)
    return out.score >= 2 ? [out] : []
  })

  const talk = free.flatMap((d): ExtraDay[] => {
    if ([...holds, ...touchy].some((s) => inside(d, s))) return []
    const q = read(d)
    if (q.rubs) return []
    const upper = GROUP_OF[q.upper] === 'output'
    const lower = GROUP_OF[q.lower] === 'output'
    if (!upper && !lower) return []
    const parts: Array<[number, ExtraReason | null]> = []
    if (upper) parts.push([1, { id: 'role', role: q.upper, letter: 'upper' }])
    if (lower) parts.push([0.8, upper ? null : { id: 'role', role: q.lower, letter: 'lower' }])
    const tie = q.tie('day')
    if (tie) parts.push([1.2, tie])
    for (const x of sky.on(d))
      if (helping(x, ['Mercury', 'Moon', 'Venus'], ['Mercury', 'Venus', 'Sun']))
        parts.push([1, skyReason(x)])
    if (dayKindOf(d) !== 'weekday' || weekdayOf(d) === FRIDAY) parts.push([0.4, null])
    const out = day('talk', d, parts)
    return out.score >= 1.8 ? [out] : []
  })

  const taken = new Set(named)
  return [work, money, talk].flatMap((list, i) => {
    const days = pick(EXTRA_KINDS[i], list, taken)
    days.forEach((x) => taken.add(x.date))
    return days
  })
}
