/**
 * The days of one version, chosen in one place. The headline, the scene, the orders of the months, the year
 * grid, the calendar file, the free page and the facts for a longer text all read them here, so no two of
 * them can name another best day. Dates and kinds only: the words are made in ../compose.
 */
import type { Span } from '../types'
import type { GoodDay } from './days'
import { addDays, inLongBreak, spanDays } from './dates'
import { extraDays, type ExtraDay } from './extraDays'
import type { ReportFacts, VersionFacts } from './index'
import type { PathStep } from './path'
import type { HoldStretch } from './work'

/** More dated rows than this, and nobody keeps any of them. */
export const MAX_DATED = 7
/** A longer stretch is named by its month alone. */
const RANGE_DAYS = 14
/** Four days left over from December are no advice. */
const HOLD_DAYS = 7

export type AskStep = Extract<PathStep, { rule: 'ask' }>

/** One day to meet somebody, or one evening for two. */
export interface MeetPick {
  /** Index in the windows of this version. */
  window: number
  day: GoodDay
  /** maybe: only saju points to it. */
  strength: 'strong' | 'maybe'
  /** The weeks around it, without those to keep light. */
  weeks: Span
}

/** A day or a stretch with something to do: it is circled on the year grid and stands in the calendar file. */
export interface CirclePick {
  kind: 'go' | 'ask' | 'wait' | 'less'
  date: string
  /** Last day of a stretch, null for a single day. */
  to: string | null
  /** The order that names it. */
  step: PathStep
}

/** A stretch to know about, drawn behind the days of the year grid. */
export interface MarkPick extends Span {
  kind: 'best' | 'hard' | 'wait' | 'touchy' | 'chapter' | 'career'
}

export interface VersionPicks {
  /** The first choice: headline, scene and every "best day" are this one. Null without a day. */
  main: MeetPick | null
  /** All meeting days with the first choice among them, in order of time. */
  meet: MeetPick[]
  /** Under 19 the headline is a stretch to ask for something. Null for everybody else. */
  mainAsk: AskStep | null
  /** The steps that print a date. */
  dated: ReadonlySet<PathStep>
  /** In order of time. */
  circled: CirclePick[]
  marks: MarkPick[]
  /** The stretches to ask for something and to ask for nothing, the ones that are over included. */
  asks: AskStep[]
  holds: HoldStretch[]
}

/**
 * The first day to come in which saju and the planets agree; without one, the first day to come. Late in
 * the year, when all of them are over, the best one stays: the report still explains the year.
 */
function mainOf(f: ReportFacts, v: VersionFacts, meet: readonly MeetPick[]): MeetPick | null {
  const open = meet.filter((m) => m.day.date >= f.context.today)
  const first = open.find((m) => m.strength === 'strong') ?? open[0]
  return first ?? (v.bestWindow === null ? null : meet[v.bestWindow])
}

/** Under 19: weeks at school with a clear sign first, then any to come, then any at all. */
function mainAskOf(f: ReportFacts, v: VersionFacts, asks: readonly AskStep[]): AskStep | null {
  if (v.version !== 'young') return null
  const open = asks.filter((s) => s.to >= f.context.today)
  const atSchool = open.filter((s) => !inLongBreak(s))
  const clear = atSchool.find((s) => s.ask.sky || s.ask.reasons.includes('join'))
  return clear ?? atSchool[0] ?? open[0] ?? asks[0] ?? null
}

/** Which steps print a date. A year with more than seven of them loses "less" first, then "ask", then "back". */
function datedSteps(path: readonly PathStep[]): Set<PathStep> {
  const wants = (s: PathStep) =>
    s.rule === 'go' ||
    s.rule === 'wait' ||
    s.rule === 'back' ||
    (s.rule === 'ask' && spanDays(s) <= RANGE_DAYS) ||
    (s.rule === 'less' && s.day !== null)
  const dated = path.filter(wants)
  for (const rule of ['less', 'ask', 'back'] as const)
    for (const s of dated.filter((x) => x.rule === rule).reverse())
      if (dated.length > MAX_DATED) dated.splice(dated.indexOf(s), 1)
  return new Set(dated)
}

function circledOf(path: readonly PathStep[], dated: ReadonlySet<PathStep>): CirclePick[] {
  return path
    .flatMap((step): CirclePick[] => {
      if (step.rule === 'go') return [{ kind: 'go', date: step.day.date, to: null, step }]
      if (step.rule === 'ask') return [{ kind: 'ask', date: step.from, to: step.to, step }]
      if (step.rule === 'wait')
        return [{ kind: 'wait', date: step.hold.from, to: step.hold.to, step }]
      if (step.rule === 'less' && step.day && dated.has(step))
        return [{ kind: 'less', date: step.day.date, to: null, step }]
      return []
    })
    .sort((a, z) => a.date.localeCompare(z.date))
}

/** The weeks to keep light, and for two people their touchy time. */
const lightWeeks = (f: ReportFacts, v: VersionFacts) => ({
  heavy: f.heavy?.weeks ?? [],
  touchy: v.version === 'with' ? f.touchy : [],
})

/** The part of a stretch around one day that touches none of the closed ones. */
function clearAround(s: Span, day: string, closed: readonly Span[]): Span {
  let { from, to } = s
  for (const c of closed) {
    if (c.to < day && c.to >= from) from = addDays(c.to, 1)
    if (c.from > day && c.from <= to) to = addDays(c.from, -1)
  }
  return { from, to }
}

/** The stretches the parts speak of, and the dates on which something new starts. */
function marksOf(
  f: ReportFacts,
  v: VersionFacts,
  main: MeetPick | null,
  holds: readonly HoldStretch[]
): MarkPick[] {
  const { heavy, touchy } = lightWeeks(f, v)
  // The page opens with the first good day. Other weeks called the best would only make a reader wonder.
  const best = main && main.window === v.bestWindow ? main.weeks : null
  const { chapter } = f.year
  const { careerFrom } = f.work.shape
  return [
    ...(best ? [{ ...best, kind: 'best' as const }] : []),
    ...heavy.map(({ from, to }) => ({ from, to, kind: 'hard' as const })),
    // One that has a month of its own is circled there.
    ...holds
      .filter((h) => !v.path.some((s) => s.rule === 'wait' && s.hold === h))
      .map(({ from, to }) => ({ from, to, kind: 'wait' as const })),
    ...touchy.map(({ from, to }) => ({ from, to, kind: 'touchy' as const })),
    ...(chapter ? [{ from: chapter.date, to: chapter.date, kind: 'chapter' as const }] : []),
    ...(careerFrom && !f.context.minor
      ? [{ from: careerFrom, to: careerFrom, kind: 'career' as const }]
      : []),
  ]
}

export function picksOf(f: ReportFacts, v: VersionFacts): VersionPicks {
  const { heavy, touchy } = lightWeeks(f, v)
  const meet = v.windows.map((w, window): MeetPick => {
    const { day, strength } = w
    // Nobody's best weeks have a week in the middle for which the same page says: plan little.
    return { window, day, strength, weeks: clearAround(w, day.date, [...heavy, ...touchy]) }
  })
  const main = mainOf(f, v, meet)
  const asks = v.path.filter((s): s is AskStep => s.rule === 'ask')
  const holds = f.work.hold.filter((h) => spanDays(h) >= HOLD_DAYS)
  const dated = datedSteps(v.path)
  return {
    main,
    meet,
    mainAsk: mainAskOf(f, v, asks),
    dated,
    circled: circledOf(v.path, dated),
    marks: marksOf(f, v, main, holds),
    asks,
    holds,
  }
}

/** What is still to come, today included. */
export const toCome = <T extends Span>(f: ReportFacts, all: readonly T[]): T[] =>
  all.filter((s) => s.to >= f.context.today)

/** The days that only a longer text names. They respect every stretch of `picks`. */
export const extraPicksOf = (f: ReportFacts, v: VersionFacts): ExtraDay[] =>
  extraDays(
    f,
    v,
    v.path.flatMap((s) => (s.rule === 'ask' ? [s.ask] : [])),
    new Set(namedIn(v))
  )

const namedIn = (v: VersionFacts): string[] =>
  v.path.flatMap((s) =>
    s.rule === 'go' ? [s.day.date] : s.rule === 'less' && s.day ? [s.day.date] : []
  )

/** Every single day the report names as a good one. */
export const namedDays = (facts: ReportFacts): string[] => facts.versions.flatMap(namedIn)

/** The same with the days that only a longer text names. */
export const namedDaysOfText = (facts: ReportFacts): string[] =>
  facts.versions.flatMap((v) => [...namedIn(v), ...extraPicksOf(facts, v).map(({ date }) => date)])
