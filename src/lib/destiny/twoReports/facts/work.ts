/** Asking and waiting at work, and whether the year says move or stay. */
import type { Span } from '../types'
import type { ReportContext } from './context'
import { HEAVY_BODIES, type HeavyBody } from './heavy'
import { addDays, overlap, overlapDays, spanDays, workDays } from './dates'
import { GROUP_OF, houseSpans, type RoleId, type SajuMonth } from './months'

/** Which letters hold two pillars together. Two upper letters can pair while the animals do not get along. */
export interface PillarTie {
  /** The upper letters are one of the five old pairs. */
  upper: boolean
  /** The animals are one of the six old pairs, or two of the same three. Null: neither. */
  animals: 'pair' | 'friends' | null
}

export interface AskStretch extends Span {
  role: RoleId
  /** Letters of the saju month, for the technical reason. */
  pillar: string
  strength: 'strong' | 'maybe'
  score: number
  reasons: Array<'role' | 'topic' | 'join' | 'helper'>
  /** What the reason 'join' rests on, null without it. */
  tie: PillarTie | null
  topic: RoleId
  /** The planet that crosses a work area in these days. Null when saju alone points here. */
  sky: AskSky | null
}

export type AskSky = 'venusCareer' | 'sunCareer' | 'venusDaily' | 'jupiterCareer' | 'jupiterAngle'

export type HoldReason =
  /** `lower`: the two animals clash. Else only the upper letters do. */
  | { id: 'monthClash'; stem: string; branch: string; lower: boolean }
  | { id: 'planet'; body: HeavyBody; aspect: string; date: string }
export interface HoldStretch extends Span {
  reason: HoldReason
}

export type MoveSign = 'yearJoinsWork' | 'yearClashesWork' | 'careerYear' | 'jupiterWork'
export interface WorkFacts {
  ask: AskStretch[]
  hold: HoldStretch[]
  shape: {
    verdict: 'move' | 'look' | 'stay'
    signs: MoveSign[]
    /** What the sign 'yearJoinsWork' rests on, null without it. */
    tie: PillarTie | null
    /** The birthday on which the year of life about work starts. */
    careerFrom: string | null
    /** The birthday on which it ends, when it is running already on January 1. */
    careerUntil: string | null
    jupiterDate: string | null
  }
}

/** Fewer working days than this, and nobody gets a talk on the calendar. */
export const ASK_WORK_DAYS = 5
/** A year of life that shares less than a month with the calendar year says nothing about it. */
const CAREER_DAYS = 31

/** Every role may come: the month path leaves out those in a meeting month. */
const ASK_TAKE = 10

/** The tie in the names of the engine, or null when the two pillars have none. */
export function tieOf(kinds: readonly string[]): PillarTie | null {
  const upper = kinds.includes('천간합')
  const animals = kinds.includes('지지육합')
    ? 'pair'
    : kinds.includes('반합') || kinds.includes('지지삼합')
      ? 'friends'
      : null
  return upper || animals ? { upper, animals } : null
}

function exactDates(c: ReportContext, t: { events: Array<{ kind: string; date: string }> }) {
  return t.events
    .filter((e) => e.kind === 'exact' && e.date >= c.span.from && e.date <= c.span.to)
    .map((e) => e.date)
}

function holdStretches(c: ReportContext, months: readonly SajuMonth[]): HoldStretch[] {
  const found: Array<HoldStretch & { weight: number }> = []
  for (const m of months) {
    const clash = m.links.find((l) => l.area === 'month' && l.how === 'clash')
    if (clash)
      found.push({
        from: m.from,
        to: m.to,
        reason: {
          id: 'monthClash',
          stem: m.stem,
          branch: m.branch,
          lower: clash.kinds.includes('지지충'),
        },
        weight: 2 + clash.kinds.length,
      })
  }
  for (const t of c.astro.transits) {
    const body = HEAVY_BODIES.find((slow) => slow === t.body)
    if (!body || t.target !== 'MC') continue
    if (t.aspect !== 'conjunction' && t.aspect !== 'square') continue
    for (const date of exactDates(c, t)) {
      const o = overlap({ from: addDays(date, -10), to: addDays(date, 10) }, c.span)
      if (o)
        found.push({
          ...o,
          reason: { id: 'planet', body, aspect: t.aspect, date },
          weight: 3,
        })
    }
  }
  const picked: typeof found = []
  // On a tie the month letter wins over the planet: it is the older rule and holds for a whole month.
  const byWeight = found.sort(
    (a, b) =>
      b.weight - a.weight ||
      Number(b.reason.id === 'monthClash') - Number(a.reason.id === 'monthClash') ||
      a.from.localeCompare(b.from)
  )
  for (const h of byWeight) {
    if (picked.length >= 2) break
    // Two stretches that touch would read as two orders for the same weeks.
    if (picked.some((p) => overlapDays(p, h) > 0)) continue
    picked.push(h)
  }
  return picked
    .sort((a, b) => a.from.localeCompare(b.from))
    .map(({ from, to, reason }) => ({ from, to, reason }))
}

function askStretches(
  c: ReportContext,
  months: readonly SajuMonth[],
  /** Weeks of waiting and the heavy weeks: nobody asks for something there. */
  closed: readonly Span[]
): AskStretch[] {
  const sky: Array<Span & { weight: number; id: AskSky }> = []
  if (c.asc !== null) {
    const at = (body: 'Venus' | 'Sun', house: number, weight: number, id: AskSky) => {
      for (const s of houseSpans(c, body, c.span))
        if (s.house === house) sky.push({ from: s.from, to: s.to, weight, id })
    }
    at('Venus', 10, 2, 'venusCareer')
    at('Sun', 10, 1.5, 'sunCareer')
    at('Venus', 6, 1, 'venusDaily')
  }
  for (const t of c.astro.transits) {
    if (t.body !== 'Jupiter' || t.target !== 'MC') continue
    const on = t.aspect === 'conjunction'
    // Across from the point or at a hard angle Jupiter is no help here.
    if (!on && t.aspect !== 'sextile' && t.aspect !== 'trine') continue
    for (const d of exactDates(c, t))
      sky.push({
        from: addDays(d, -7),
        to: addDays(d, 7),
        weight: 3,
        id: on ? 'jupiterCareer' : 'jupiterAngle',
      })
  }

  const all: AskStretch[] = []
  for (const m of months) {
    const reasons: AskStretch['reasons'] = []
    let score = 0
    const helps = (role: RoleId) => GROUP_OF[role] === 'officer' || GROUP_OF[role] === 'resource'
    if (helps(m.role)) {
      score += 2.5
      reasons.push('role')
    }
    if (helps(m.topic)) {
      score += 0.8
      reasons.push('topic')
    }
    const tie = tieOf(m.links.find((l) => l.area === 'month' && l.how === 'join')?.kinds ?? [])
    if (tie) {
      score += 2
      reasons.push('join')
    }
    if (m.helper) {
      score += 1
      reasons.push('helper')
    }
    if (!score) continue
    const base = { role: m.role, topic: m.topic, pillar: m.stem + m.branch, reasons, tie }
    const hits = sky
      .map((k) => ({ o: overlap(m, k), weight: k.weight, id: k.id }))
      .filter((x): x is { o: Span; weight: number; id: AskSky } => !!x.o && spanDays(x.o) >= 3)
    for (const { o, weight, id } of hits)
      all.push({ ...base, ...o, strength: 'strong', score: score + weight, sky: id })
    if (!hits.length)
      all.push({
        ...base,
        from: m.from,
        to: m.to,
        strength: 'maybe',
        score: score * 0.7,
        sky: null,
      })
  }

  const enough = (q: Span) => (c.minor ? spanDays(q) >= 5 : workDays(q) >= ASK_WORK_DAYS)
  // Cut out what falls into the closed weeks. Under five working days left: gone.
  const free = all
    .flatMap((a) => {
      let parts = [a]
      for (const h of closed)
        parts = parts.flatMap((p) => {
          const o = overlap(p, h)
          if (!o) return [p]
          return [
            { ...p, to: addDays(o.from, -1) },
            { ...p, from: addDays(o.to, 1) },
          ].filter((q) => q.from <= q.to)
        })
      return parts.filter(enough)
    })
    .sort((a, b) => b.score - a.score || a.from.localeCompare(b.from))

  const picks: AskStretch[] = []
  for (const a of free) {
    if (picks.length >= ASK_TAKE) break
    // One role asks once a year: its words are never printed twice.
    if (picks.some((p) => overlapDays(p, a) > 0 || p.role === a.role)) continue
    picks.push(a)
  }
  return picks.sort((a, b) => a.from.localeCompare(b.from))
}

/** Move or stay. The signs are old rules; counting them is ours. */
function moveOrStay(c: ReportContext): WorkFacts['shape'] {
  const work = c.facts.year.relations.filter((r) => r.natalPillar === 'month')
  const signs: MoveSign[] = []
  const tie = tieOf(work.map((r) => r.kind))
  if (tie) signs.push('yearJoinsWork')
  if (work.some((r) => r.kind === '지지충')) signs.push('yearClashesWork')
  const career = (c.astro.profection ?? []).find(
    (p) => p.house === 10 && overlapDays(p, c.span) >= CAREER_DAYS
  )
  if (career) signs.push('careerYear')
  const jupiterDate =
    c.astro.transits
      .filter((t) => t.body === 'Jupiter' && t.target === 'MC' && t.aspect === 'conjunction')
      .flatMap((t) => exactDates(c, t))
      .sort()[0] ?? null
  if (jupiterDate) signs.push('jupiterWork')
  // Running since the last birthday: only its end lies in this year. Born on January 1: the whole year.
  const runs = !!career && career.from <= c.span.from && career.to < c.span.to
  return {
    signs,
    tie,
    verdict: signs.length >= 2 ? 'move' : signs.length === 1 ? 'look' : 'stay',
    careerFrom: career && !runs ? career.from : null,
    careerUntil: career && runs ? addDays(career.to, 1) : null,
    jupiterDate,
  }
}

export function workFacts(
  c: ReportContext,
  months: readonly SajuMonth[],
  heavy: readonly Span[] = []
): WorkFacts {
  const hold = holdStretches(c, months)
  return { ask: askStretches(c, months, [...hold, ...heavy]), hold, shape: moveOrStay(c) }
}
