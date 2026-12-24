/**
 * One order per month. The first rule that fits wins, in the order of MONTH_RULES in ../types: the
 * sentence comes from the same source as the reason. What a month before has said is not said again.
 */
import type { Span } from '../types'
import { middleOf, type ReturnFacts } from './around'
import type { ReportContext } from './context'
import type { Contact, GoodDay } from './days'
import { goodDays } from './days'
import { addDays, monthOf, monthSpan, overlap, overlapDays, spanDays } from './dates'
import type { HeavyFacts, HeavyWeek, SlowMonth } from './heavy'
import type { SajuMonth } from './months'
import type { MeetingWindow } from './windows'
import type { AskStretch, HoldStretch } from './work'

interface Step extends Span {
  month: number
}
export type PathStep =
  | (Step & { rule: 'go'; day: GoodDay; window: number })
  | (Step & { rule: 'ask'; ask: AskStretch })
  | (Step & { rule: 'wait'; hold: HoldStretch })
  /** `day`: the one evening of the month that stands outside the heavy week. */
  | (Step & { rule: 'less'; day: GoodDay | null; week: HeavyWeek })
  | (Step & { rule: 'back'; back: ReturnFacts })
  | (Step & { rule: 'slow'; slow: SlowMonth })
  | (Step & { rule: 'do'; segment: SajuMonth })
  | (Step & { rule: 'rest'; segment: SajuMonth })

export interface PathInput {
  c: ReportContext
  months: readonly SajuMonth[]
  contacts: readonly Contact[]
  windows: readonly MeetingWindow[]
  /** The months to ask for something, the same in every version. */
  ask: ReadonlyMap<number, AskStretch>
  hold: readonly HoldStretch[]
  heavy: HeavyFacts | null
  slow: readonly SlowMonth[]
  returns: readonly ReturnFacts[]
  /** Weeks without a meeting in this version. */
  avoid: readonly Span[]
}

const WAIT_DAYS = 7
const SLOW_DAYS = 10
const ASK_DAYS = 4
const ASK_MONTHS = 2
const BACK_DAYS = 7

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

/**
 * The two best months to ask, outside the months `taken` by a meeting. Chosen once for one person: being
 * with somebody changes nothing about the weeks for work.
 */
export function askMonths(
  c: ReportContext,
  ask: readonly AskStretch[],
  taken: ReadonlySet<number>
): Map<number, AskStretch> {
  const out = new Map<number, AskStretch>()
  for (const a of [...ask].sort((x, y) => y.score - x.score)) {
    if (out.size >= ASK_MONTHS) break
    const month = homeMonth(a, c.year)
    if (taken.has(month) || out.has(month)) continue
    // Two stretches that touch would read as one, and one of the two months would say nothing new.
    if (
      [...out.values()].some((b) =>
        overlapDays({ from: addDays(b.from, -1), to: addDays(b.to, 1) }, a)
      )
    )
      continue
    const inside = overlap(a, monthSpan(c.year, month))
    if (inside && spanDays(inside) >= ASK_DAYS) out.set(month, a)
  }
  return out
}

/**
 * Nothing presses, nothing helps: the letters of the month do not touch the chart at all. Two animals of the
 * same three are friends for every reader of a zodiac page, also when the third one is missing.
 */
const isQuiet = (m: SajuMonth, seat: string): boolean =>
  !m.links.length && !m.helper && !m.love.length && !middleOf(seat, m.branch)

export function yearPath(input: PathInput): PathStep[] {
  const { c, windows, ask, hold, heavy, slow, months, returns, avoid } = input
  const go = new Map(windows.map((w, window) => [monthOf(w.day.date), { day: w.day, window }]))
  const seenHold = new Set<HoldStretch>()
  const seenSlow = new Set<SlowMonth>()
  let backSaid = false
  let rested = false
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

    const h = hold.find((x) => overlapDays(x, whole) >= WAIT_DAYS && !seenHold.has(x))
    if (h) {
      seenHold.add(h)
      return { rule: 'wait', month, ...(overlap(h, whole) as Span), hold: h }
    }
    const back = returns.find((r) => r.to >= c.today && overlapDays(r, whole) >= BACK_DAYS)
    if (back && !backSaid) {
      backSaid = true
      return { rule: 'back', month, ...(overlap(back, whole) as Span), back }
    }
    const week = heavy?.weeks.find((w) => monthOf(w.date) === month)
    if (week) {
      const best = c.minor ? [] : goodDays(c, own, input.contacts, [...avoid, week])
      return { rule: 'less', month, from: week.from, to: week.to, day: best[0] ?? null, week }
    }
    const s = slow.find((x) => overlapDays(x, whole) >= SLOW_DAYS && !seenSlow.has(x))
    if (s) {
      seenSlow.add(s)
      return { rule: 'slow', month, ...(overlap(s, whole) as Span), slow: s }
    }
    if (isQuiet(segment, c.natal.dayBranch) && !rested) {
      rested = true
      return { rule: 'rest', month, ...own, segment }
    }
    return { rule: 'do', month, ...own, segment }
  })
}
