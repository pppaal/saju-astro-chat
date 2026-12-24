/**
 * One order per month. The first rule that fits wins, in this order:
 * go, ask, wait, less, slow, do. The sentence comes from the same source as the reason.
 */
import type { Span } from '../types'
import type { ReportContext } from './context'
import type { Contact, GoodDay } from './days'
import { goodDays } from './days'
import { addDays, monthOf, monthSpan, overlap, overlapDays, spanDays, workDays } from './dates'
import type { HeavyFacts, SlowMonth } from './heavy'
import type { SajuMonth } from './months'
import type { MeetingWindow } from './windows'
import { ASK_WORK_DAYS, type AskStretch, type HoldStretch } from './work'

interface Step extends Span {
  month: number
}
export type PathStep =
  | (Step & { rule: 'go'; day: GoodDay; window: number })
  | (Step & { rule: 'ask'; ask: AskStretch })
  | (Step & { rule: 'wait'; hold: HoldStretch; again: boolean })
  | (Step & { rule: 'less'; day: GoodDay | null; segment: SajuMonth })
  | (Step & { rule: 'slow'; slow: SlowMonth })
  | (Step & { rule: 'do'; segment: SajuMonth })

export interface PathInput {
  c: ReportContext
  months: readonly SajuMonth[]
  contacts: readonly Contact[]
  windows: readonly MeetingWindow[]
  /** The one day that stands for each window. Null: left out in this version. */
  picks: ReadonlyArray<GoodDay | null>
  ask: readonly AskStretch[]
  hold: readonly HoldStretch[]
  heavy: HeavyFacts | null
  slow: readonly SlowMonth[]
}

const WAIT_DAYS = 7
const SLOW_DAYS = 10
const ASK_DAYS = 4
const ASK_MONTHS = 2

const enough = (s: Span, young: boolean): boolean =>
  young ? spanDays(s) >= ASK_DAYS : workDays(s) >= ASK_WORK_DAYS

/** What is left of a stretch for asking when the weeks of waiting are cut away. Null: too little. */
function outside(s: AskStretch, hold: readonly HoldStretch[], young: boolean): AskStretch | null {
  let { from, to } = s
  for (const h of hold) {
    if (h.to < from || h.from > to) continue
    if (h.from <= from) from = addDays(h.to, 1)
    else to = addDays(h.from, -1)
    if (from > to) return null
  }
  return enough({ from, to }, young) ? { ...s, from, to } : null
}

/** The month that holds most of a stretch; the earlier one wins a tie. */
function homeMonth(s: Span, year: number): number {
  let best = monthOf(s.from)
  let most = 0
  for (let m = monthOf(s.from); m <= monthOf(s.to); m++) {
    const n = overlapDays(s, monthSpan(year, m))
    if (n > most) {
      most = n
      best = m
    }
  }
  return best
}

export function yearPath(input: PathInput): PathStep[] {
  const { c, windows, picks, hold, heavy, slow, months } = input
  const go = new Map<number, { day: GoodDay; window: number }>()
  picks.forEach((day, window) => {
    if (day && !go.has(monthOf(day.date))) go.set(monthOf(day.date), { day, window })
  })

  const ask = new Map<number, AskStretch>()
  for (const whole of [...input.ask].sort((x, y) => y.score - x.score)) {
    if (ask.size >= ASK_MONTHS) break
    const a = outside(whole, hold, c.minor)
    if (!a) continue
    const month = homeMonth(a, c.year)
    if (go.has(month) || ask.has(month)) continue
    const inside = overlap(a, monthSpan(c.year, month))
    if (inside && spanDays(inside) >= ASK_DAYS) ask.set(month, a)
  }

  const seenHold = new Set<HoldStretch>()
  const seenSlow = new Set<SlowMonth>()
  return Array.from({ length: 12 }, (_, i): PathStep => {
    const month = i + 1
    const whole = monthSpan(c.year, month)
    const segment = [...months]
      .filter((m) => overlapDays(m, whole) > 0)
      .sort((a, b) => overlapDays(b, whole) - overlapDays(a, whole))[0]
    const own = overlap(segment, whole) as Span

    const g = go.get(month)
    if (g) {
      const w = windows[g.window]
      return { rule: 'go', month, from: w.from, to: w.to, ...g }
    }
    const a = ask.get(month)
    if (a) return { rule: 'ask', month, from: a.from, to: a.to, ask: a }

    const h = hold.find((x) => overlapDays(x, whole) >= WAIT_DAYS)
    if (h) {
      const again = seenHold.has(h)
      seenHold.add(h)
      const o = overlap(h, whole) as Span
      return { rule: 'wait', month, ...o, hold: h, again }
    }
    if (heavy?.exact.some((d) => monthOf(d) === month)) {
      const o = overlap(heavy, whole) ?? whole
      const best = goodDays(c, own, input.contacts).find((d) => d.date >= o.from && d.date <= o.to)
      return { rule: 'less', month, ...o, day: c.minor ? null : (best ?? null), segment }
    }
    const s = slow.find((x) => overlapDays(x, whole) >= SLOW_DAYS && !seenSlow.has(x))
    if (s) {
      seenSlow.add(s)
      return { rule: 'slow', month, ...(overlap(s, whole) as Span), slow: s }
    }
    return { rule: 'do', month, ...own, segment }
  })
}
