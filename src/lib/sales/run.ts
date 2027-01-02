// One run of the sales AI: write the start values once, count, judge the changes whose time is over, think if there is a
// reason, take at most one value. On the first Monday of a month it looks at the month before instead of the week.
//
// The daily job calls it, and the button on the admin page. Somebody who reads the plan sees the numbers of that moment;
// the page itself counts anew every time it is opened.
import { randomUUID } from 'node:crypto'
import { cacheDelIfValue, cacheSetNx } from '@/lib/cache/redis-cache'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { logger } from '@/lib/logger'
import { socialDayKey } from '@/lib/social/dayKey'
import { allowedCards, protectedPlaces } from './allowed'
import { goalServed } from './levers'
import { changesIn, hasUnread, isLate, monthFromCode, monthSeen, verdictWords } from './month'
import { loadMonthCounts, loadSalesReport, loadSides } from './report'
import { REDIS_MS, soon } from './soon'
import {
  noteSilence,
  readMonths,
  readSales,
  saveLastRun,
  saveMonth,
  savePlan,
  saveVerdict,
  writeStartValues,
} from './store'
import { think, thinkMonth } from './think'
import {
  SALES_KEYS,
  SALES_PRODUCTS,
  type MonthRow,
  type PlanReason,
  type RunOutcome,
  type SalesReport,
  type SalesState,
} from './types'
import { dueForVerdict, judge } from './verdict'
import { paidWithoutCreditsText } from './watch'
import { monthToReview, shiftMonth } from './windows'
import { possibleMonthOrders, possibleOrders } from './workOrders'

/** As long as the function may live, so a run that was killed does not hold the next one up. */
const LOCK_SECONDS = 300
/** Before the function is killed (`maxDuration` of the daily job). */
export const DEADLINE_MS = 280_000

/**
 * Monday, every seventh day without a sale, or the button. The daily job thinks once a day at most, and not about the week
 * on the day on which it has looked at a month.
 */
export function reasonToThink(
  report: Pick<SalesReport, 'daysWithoutSale'>,
  { plan }: Pick<SalesState, 'plan'>,
  now: Date,
  asked: boolean,
  months: readonly Pick<MonthRow, 'at'>[] = []
): PlanReason | null {
  if (asked) return 'asked'
  const today = socialDayKey(now)
  const isToday = (at: string) => socialDayKey(new Date(at)) === today
  if (plan && plan.reason !== 'asked' && isToday(plan.at)) return null
  if (months.some(({ at }) => isToday(at))) return null
  if (new Date(`${today}T00:00:00Z`).getUTCDay() === 1) return 'weekly'
  const dry = report.daysWithoutSale
  return typeof dry === 'number' && dry > 0 && dry % 7 === 0 ? 'dry' : null
}

/** The AI would be paid for looking at nothing. */
const nothingRead = ({ site, products }: Pick<SalesReport, 'site' | 'products'>) =>
  site.last28.visitors === 'unread' ||
  SALES_PRODUCTS.every((product) => products[product].last28.came === 'unread')

/**
 * `asked`: somebody pressed the button, so it thinks whatever day it is. The limits stay the same.
 * `deadlineMs`: clock time (epoch ms) at which a running call is given up.
 */
export async function runSales(
  now: Date = new Date(),
  {
    asked = false,
    deadlineMs = Date.now() + DEADLINE_MS,
  }: { asked?: boolean; deadlineMs?: number } = {}
): Promise<RunOutcome> {
  const { mode } = await readSales(now)
  if (mode !== 'on') return mode

  const mine = randomUUID()
  const got = await soon(cacheSetNx(SALES_KEYS.runLock, mine, LOCK_SECONDS), REDIS_MS)
  if (got === null) return 'no_store'
  if (!got) return 'locked'
  try {
    const outcome = await runAlone(now, asked, deadlineMs)
    logger.info('[sales] run', { asked, outcome })
    return outcome
  } finally {
    await soon(cacheDelIfValue(SALES_KEYS.runLock, mine), REDIS_MS)
  }
}

/**
 * Judges every change whose time is over. What could not be counted is judged tomorrow. True when something was written:
 * a change that made things worse was put back with it.
 */
async function judgeChanges(report: SalesReport, state: SalesState, now: Date): Promise<boolean> {
  const dues = dueForVerdict(state, now, protectedPlaces(report.recentSales, now))
  const sides = await loadSides(dues)
  let wrote = false
  for (const [i, due] of dues.entries()) {
    const verdict = judge(due, sides[i].before, sides[i].after, now)
    if (!verdict) continue
    const done = await saveVerdict(due.change.id, verdict, now)
    logger.info('[sales] verdict', { place: due.change.place, is: verdict.is, done })
    wrote ||= done === 'kept' || done === 'put_back'
  }
  return wrote
}

interface Running {
  report: SalesReport
  state: SalesState
  now: Date
  yearOnSale: boolean
  deadlineMs: number
}

/**
 * The look at the month before. null: none is due, or the month could not be counted yet; then the day goes on as any
 * other. A review that fails is made up by the next runs, and after some days the code writes it alone.
 */
async function review(
  { report, state, now, yearOnSale, deadlineMs }: Running,
  rows: readonly MonthRow[]
): Promise<RunOutcome | null> {
  const month = monthToReview(now, rows)
  if (!month) return null
  const late = isLate(now)
  const counts = await loadMonthCounts(month)
  if (counts.site.visitors === 'unread' || (hasUnread(counts) && !late)) return null

  const seen = { ...monthSeen(month, counts), ...changesIn(month, state) }
  const last = shiftMonth(month, -1)
  const kept = rows.find((row) => row.month === last)
  const older = kept ?? monthSeen(last, await loadMonthCounts(last))
  const input = {
    seen,
    before: older.counts.site.visitors === 'unread' ? null : older,
    rows,
    given: state.orders,
    goal: goalServed(state.cards.post_goal, socialDayKey(now), yearOnSale),
    allowed: allowedCards(state, now, yearOnSale, report, 'month'),
    orders: possibleMonthOrders(
      [seen, ...rows],
      rows.map(({ order }) => order?.id)
    ),
    reason: 'weekly' as const,
    now,
  }
  const thought = await thinkMonth(input, deadlineMs)
  if ('failed' in thought && !late) return thought.failed
  const { words, pick, order } = 'failed' in thought ? monthFromCode(input) : thought.checked

  const saved = await saveMonth(
    {
      row: {
        ...seen,
        at: now.toISOString(),
        ...words,
        ...verdictWords(seen),
        order: { id: order.id, counts: order.counts },
      },
      pick: pick && { card: pick.card, why: words.why },
    },
    now,
    yearOnSale,
    report
  )
  // 'already': a row of this month that this version cannot read. It stays, and the week goes on.
  return saved === 'already' ? null : saved === 'saved' ? 'reviewed' : 'no_store'
}

/** The thinking of a week. */
async function planWeek(
  { report, state, now, yearOnSale, deadlineMs }: Running,
  reason: PlanReason
): Promise<RunOutcome> {
  const allowed = allowedCards(state, now, yearOnSale, report)
  const orders = possibleOrders(report, state, now, yearOnSale)
  const thought = await think(
    { report, state, allowed, orders, yearOnSale, reason, now },
    deadlineMs
  )
  if ('failed' in thought) return thought.failed

  const { stuck, cause, week, fromCode, pick, pickWhy, order } = thought.checked
  const kept = await savePlan(
    {
      plan: {
        at: now.toISOString(),
        reason,
        stuck: paidWithoutCreditsText(report.pay.paidWithoutCredits) + stuck,
        cause,
        week,
        order: { id: order.id, counts: order.counts },
        // Plans of the first version had a text here. The order has taken its place.
        proposal: '',
        fromCode,
      },
      pick: pick && { place: pick.place, card: pick.card, why: pickWhy },
    },
    now,
    yearOnSale,
    report
  )
  return kept ? 'thought' : 'no_store'
}

async function runAlone(now: Date, asked: boolean, deadlineMs: number): Promise<RunOutcome> {
  // Before the numbers, so that it does not wait for a day on which they can be read.
  await writeStartValues(now)
  await noteSilence(now)
  const report = await loadSalesReport(now)
  let { mode, state } = await readSales(now)
  if (!state) return 'no_store'
  if (mode !== 'on') return mode

  const end = async (outcome: RunOutcome) =>
    (await saveLastRun(outcome, now)) ? outcome : 'no_store'
  if (nothingRead(report)) return end('unread')

  // Before anything is chosen: a place whose value was just put back has to rest again.
  if (await judgeChanges(report, state, now)) {
    ;({ mode, state } = await readSales(now))
    if (!state) return 'no_store'
    if (mode !== 'on') return mode
  }
  const running = { report, state, now, yearOnSale: isYearReportEnabled(), deadlineMs }

  // Without the older months nobody knows whether this one was looked at, so the week goes on.
  const months = asked ? [] : await readMonths()
  const looked = asked || months === 'unread' ? null : await review(running, months)
  // What was written has told its outcome already.
  if (looked === 'reviewed' || looked === 'no_store') return looked
  if (looked) return end(looked)

  const reason = reasonToThink(report, state, now, asked, months === 'unread' ? [] : months)
  if (!reason) return end('looked')
  const outcome = await planWeek(running, reason)
  return outcome === 'thought' || outcome === 'no_store' ? outcome : end(outcome)
}
