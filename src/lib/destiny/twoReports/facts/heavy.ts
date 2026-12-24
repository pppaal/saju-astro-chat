/** The long heavy stretch of the year and the two months to plan less. */
import { heavyRunsOf } from '@/lib/destiny/counselorTiming'
import type { HardWindow } from '@/lib/destiny/skyScan'
import { targetWeight, transitWeight, yearSignals } from '@/lib/destiny/yearReport/signals'
import type { Span } from '../types'
import type { ReportContext } from './context'
import { addDays, overlap } from './dates'
import type { LinkArea, SajuMonth } from './months'

export const HEAVY_BODIES = ['Saturn', 'Uranus', 'Neptune', 'Pluto'] as const
export type HeavyBody = (typeof HEAVY_BODIES)[number]
const HARD = new Set(['conjunction', 'square', 'opposition'])

export const HEAVY_POINTS = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Ascendant',
  'Descendant',
  'MC',
  'IC',
] as const
export type HeavyPoint = (typeof HEAVY_POINTS)[number]

export interface HeavyFacts extends Span {
  body: HeavyBody
  /** The point of the chart that is touched most. */
  point: HeavyPoint
  /** The weeks in which it really presses, inside the year. More than one: it comes and goes. */
  pieces: Span[]
  /** Already there on January 1. */
  startsBefore: boolean
  /** Still there on December 31. */
  runsPast: boolean
  /** Exact dates inside the year, all points, in order. */
  exact: string[]
  /** What is touched on each of those dates: the strongest point of the day. */
  hits: Array<{ date: string; point: HeavyPoint; aspect: string }>
}

export interface SlowMonth extends Span {
  stem: string
  branch: string
  /** Where the month presses, strongest first. */
  areas: Array<{ area: LinkArea; how: 'clash' | 'rub'; kinds: string[] }>
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

function hardWindows(c: ReportContext): HardWindow[] {
  const { window, transits } = c.astro
  const out: HardWindow[] = []
  for (const t of transits) {
    if (!(HEAVY_BODIES as readonly string[]).includes(t.body) || !HARD.has(t.aspect)) continue
    const row = { body: t.body, aspect: t.aspect, target: t.target, varies: t.varies }
    let open: string | null = t.inOrbAtStart ? window.from : null
    let startsIn = t.inOrbAtStart
    const close = (at: string, stillOpen: boolean) => {
      if (!open) return
      out.push({
        ...row,
        enterMs: Date.parse(open),
        leaveMs: Date.parse(at),
        startsIn,
        open: stillOpen,
      } as HardWindow)
      open = null
    }
    for (const e of t.events) {
      if (e.kind === 'enter') {
        open = e.date
        startsIn = false
      }
      if (e.kind === 'leave') close(e.date, false)
    }
    close(window.toExclusive, true)
  }
  return out
}

function pointOf(target: string, aspect: string): string {
  if (target === 'Ascendant' && aspect === 'opposition') return 'Descendant'
  if (target === 'MC' && aspect === 'opposition') return 'IC'
  return target
}

/** Fewer days between two pieces than this, and nobody feels a break. */
const BREAK_DAYS = 14

/** The windows of one run as weeks inside the year; what touches or nearly touches is one piece. */
function piecesOf(windows: readonly HardWindow[], span: Span): Span[] {
  const out: Span[] = []
  const inOrder = windows
    .map((w) => overlap({ from: iso(w.enterMs), to: iso(w.leaveMs) }, span))
    .filter((s): s is Span => s !== null)
    .sort((a, b) => a.from.localeCompare(b.from))
  for (const s of inOrder) {
    const last = out[out.length - 1]
    if (last && s.from <= addDays(last.to, BREAK_DAYS)) last.to = s.to > last.to ? s.to : last.to
    else out.push({ ...s })
  }
  return out
}

export function heavyStretch(c: ReportContext): HeavyFacts | null {
  const { from: y0, to: y1 } = c.span
  const windows = hardWindows(c)
  const runs = heavyRunsOf(windows, 'en').map((run) => {
    const parts = windows.filter(
      (w) => w.body === run.body && w.enterMs >= run.startMs - 1 && w.leaveMs <= run.endMs + 1
    )
    const exacts = c.astro.transits
      .filter(
        (t) =>
          t.body === run.body && parts.some((w) => w.target === t.target && w.aspect === t.aspect)
      )
      .flatMap((t) =>
        t.events
          .filter((e) => e.kind === 'exact' && e.date >= y0 && e.date <= y1)
          .filter((e) => e.date >= iso(run.startMs) && e.date <= iso(run.endMs))
          .map((e) => ({
            date: e.date,
            point: pointOf(t.target, t.aspect),
            aspect: t.aspect as string,
            rank: targetWeight(t.target),
            weight: transitWeight(t.body, t.target, t.aspect),
          }))
      )
      .filter((e) => (HEAVY_POINTS as readonly string[]).includes(e.point))
      .sort((a, b) => a.date.localeCompare(b.date))
    return { run, parts, exacts, weight: exacts.reduce((sum, e) => sum + e.weight, 0) }
  })
  const main = runs.filter((r) => r.exacts.length).sort((a, b) => b.weight - a.weight)[0]
  if (!main) return null
  const top = [...main.exacts].sort((a, b) => b.rank - a.rank)[0]
  const from = iso(main.run.startMs)
  const to = iso(main.run.endMs)
  const pieces = piecesOf(main.parts, c.span)
  const dates = [...new Set(main.exacts.map((e) => e.date))]
  return {
    body: main.run.body as HeavyBody,
    point: top.point as HeavyPoint,
    from: from < y0 ? y0 : from,
    to: to > y1 ? y1 : to,
    pieces,
    startsBefore: main.run.startsIn || from < y0,
    runsPast: main.run.open || to > y1,
    exact: dates,
    hits: dates.map((date) => {
      const [hit] = main.exacts.filter((e) => e.date === date).sort((a, b) => b.rank - a.rank)
      return { date, point: hit.point as HeavyPoint, aspect: hit.aspect }
    }),
  }
}

/** The two months with the most friction. A month that presses nowhere is not printed. */
export function slowMonths(c: ReportContext, months: readonly SajuMonth[]): SlowMonth[] {
  const { goSlow } = yearSignals(c.facts)
  return c.facts.months
    .filter((m) => goSlow.includes(m.n) && m.startDate <= c.span.to)
    .flatMap((m) => {
      const own = months.find(
        (x) => x.stem === m.stem && x.branch === m.branch && x.to >= m.startDate
      )
      if (!own) return []
      const areas = own.links.flatMap((l) =>
        l.how === 'join' || (c.minor && l.area === 'day')
          ? []
          : [{ area: l.area, how: l.how, kinds: l.kinds }]
      )
      if (!areas.length) return []
      // A clash first; what touches only the reader's own letter last.
      const weight = (a: (typeof areas)[number]) =>
        Number(a.how === 'clash') - 2 * Number(a.area === 'self')
      areas.sort((a, b) => weight(b) - weight(a))
      return [
        {
          from: m.startDate < c.span.from ? c.span.from : m.startDate,
          to: m.lastDay > c.span.to ? c.span.to : m.lastDay,
          stem: own.stem,
          branch: own.branch,
          areas,
        },
      ]
    })
}
