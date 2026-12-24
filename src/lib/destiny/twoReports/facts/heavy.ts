/** The heaviest weeks of the year and the two months to plan less. */
import { heavyRunsOf } from '@/lib/destiny/counselorTiming'
import type { HardWindow } from '@/lib/destiny/skyScan'
import { targetWeight, transitWeight, yearSignals } from '@/lib/destiny/yearReport/signals'
import type { Span } from '../types'
import type { ReportContext } from './context'
import { addDays, dayGap, overlap } from './dates'
import type { LinkArea, SajuMonth } from './months'

export const HEAVY_BODIES = ['Saturn', 'Uranus', 'Neptune', 'Pluto'] as const
export type HeavyBody = (typeof HEAVY_BODIES)[number]
export const HARD: ReadonlySet<string> = new Set(['conjunction', 'square', 'opposition'])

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

/** One heavy week: a slow planet is exactly at a hard angle to a point of the chart in the middle of it. */
export interface HeavyWeek extends Span {
  date: string
  point: HeavyPoint
  aspect: string
}

export interface HeavyFacts {
  body: HeavyBody
  /** The point of the chart that is touched most. */
  point: HeavyPoint
  /**
   * The weeks to keep light, in order, at most three. The planet stays near for months; only around the
   * exact dates is it worth a word, else half the year would be called hard.
   */
  weeks: HeavyWeek[]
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

/** Days before and after the exact date: seven days in all. */
const HALF_WEEK = 3
/** Two exact dates closer than this are one heavy time: the stronger one stands for both. */
const APART_DAYS = 21
const MAX_WEEKS = 3

/** Single days on which a slow planet is exactly at a hard angle to a point of the chart: no day to pick. */
export const hardDays = (c: ReportContext): Span[] =>
  c.astro.transits
    .filter((t) => (HEAVY_BODIES as readonly string[]).includes(t.body) && HARD.has(t.aspect))
    .flatMap((t) => t.events)
    .filter((e) => e.kind === 'exact')
    .map(({ date }) => ({ from: date, to: date }))

export function heavyWeeks(c: ReportContext): HeavyFacts | null {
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
  const picked: typeof main.exacts = []
  for (const e of [...main.exacts].sort(
    (a, b) => b.weight - a.weight || b.rank - a.rank || a.date.localeCompare(b.date)
  )) {
    if (picked.length >= MAX_WEEKS) break
    if (picked.every((p) => dayGap(p.date, e.date) > APART_DAYS)) picked.push(e)
  }
  const top = [...picked].sort((a, b) => b.rank - a.rank)[0]
  return {
    body: main.run.body as HeavyBody,
    point: top.point as HeavyPoint,
    weeks: picked
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => ({
        ...(overlap(
          { from: addDays(e.date, -HALF_WEEK), to: addDays(e.date, HALF_WEEK) },
          c.span
        ) as Span),
        date: e.date,
        point: e.point as HeavyPoint,
        aspect: e.aspect,
      })),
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
