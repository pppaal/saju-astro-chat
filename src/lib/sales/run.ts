// One run of the sales AI: write the start values once, count, think if there is a reason, take at most one value.
//
// The daily job calls it, and the button on the admin page. Somebody who reads the plan sees the numbers of that moment;
// the page itself counts anew every time it is opened.
import { randomUUID } from 'node:crypto'
import { cacheDelIfValue, cacheSetNx } from '@/lib/cache/redis-cache'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { logger } from '@/lib/logger'
import { socialDayKey } from '@/lib/social/dayKey'
import { allowedCards } from './allowed'
import { loadSalesReport } from './report'
import { REDIS_MS, soon } from './soon'
import { readSales, saveLastRun, savePlan, writeStartValues } from './store'
import { think } from './think'
import {
  SALES_KEYS,
  SALES_PRODUCTS,
  type PlannedOrder,
  type PlanReason,
  type RunOutcome,
  type SalesReport,
  type SalesState,
} from './types'
import { countPaidWithoutCredits, paidWithoutCreditsText } from './watch'
import { possibleOrders } from './workOrders'

/** As long as the function may live, so a run that was killed does not hold the next one up. */
const LOCK_SECONDS = 300
/** Before the function is killed (`maxDuration` of the daily job). */
export const DEADLINE_MS = 280_000

/** Monday, every seventh day without a sale, or the button. The daily job thinks once a day at most. */
export function reasonToThink(
  report: Pick<SalesReport, 'daysWithoutSale'>,
  { plan }: Pick<SalesState, 'plan'>,
  now: Date,
  asked: boolean
): PlanReason | null {
  if (asked) return 'asked'
  const today = socialDayKey(now)
  if (plan && plan.reason !== 'asked' && socialDayKey(new Date(plan.at)) === today) return null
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

const orderOf = ({ id, counts }: PlannedOrder): PlannedOrder => ({ id, counts })

async function runAlone(now: Date, asked: boolean, deadlineMs: number): Promise<RunOutcome> {
  // Before the numbers, so that it does not wait for a day on which they can be read.
  await writeStartValues(now)
  const report = await loadSalesReport(now)
  const { mode, state } = await readSales(now)
  if (!state) return 'no_store'
  if (mode !== 'on') return mode

  const end = async (outcome: RunOutcome) =>
    (await saveLastRun(outcome, now)) ? outcome : 'no_store'
  if (nothingRead(report)) return end('unread')
  const reason = reasonToThink(report, state, now, asked)
  if (!reason) return end('looked')

  const unpaid = await countPaidWithoutCredits(new Date(report.windows.last28.from), now)
  const yearOnSale = isYearReportEnabled()
  const allowed = allowedCards(state, now, yearOnSale, report)
  const thought = await think({ report, state, allowed, reason, now }, deadlineMs)
  if ('failed' in thought) return end(thought.failed)

  const { stuck, cause, week, proposal, fromCode, pick, pickWhy } = thought.checked
  const kept = await savePlan(
    {
      plan: {
        at: now.toISOString(),
        reason,
        stuck: paidWithoutCreditsText(unpaid) + stuck,
        cause,
        week,
        // The most urgent one. Which of them the AI would take is not asked yet.
        order: orderOf(possibleOrders(report, state, now, yearOnSale)[0]),
        proposal,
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
