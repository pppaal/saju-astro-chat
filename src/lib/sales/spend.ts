// The money of the sales AI: at most SALES_DAY_CAP_USD in a UTC day and SALES_MONTH_CAP_USD in a UTC month. The worst case
// of a call is written down before it, the real cost after it. No reservation, no call.
//
// Both counters are raised in one step each (INCRBY) and looked at afterwards, so calls at the same moment see each
// other and never pass a limit together. What went over is taken back.
import { cacheIncrBy } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { SALES_DAY_CAP_USD, SALES_KEYS, SALES_MONTH_CAP_USD } from './types'

export const MICRO = 1_000_000
/** No expiry. */
const KEEP = 0

export function spendKeys(now: Date): { day: string; month: string } {
  const day = now.toISOString().slice(0, 10)
  return { day: SALES_KEYS.daySpend(day), month: SALES_KEYS.monthSpend(day.slice(0, 7)) }
}

export interface Reservation {
  keys: string[]
  micro: number
  settled: boolean
}

/** null: over a limit, or the ledger cannot be written. Then nothing may be spent. */
export async function reserveSpend(usd: number, now: Date): Promise<Reservation | null> {
  if (!Number.isFinite(usd) || usd <= 0) return null
  const micro = Math.ceil(usd * MICRO)
  const { day, month } = spendKeys(now)
  const held: string[] = []
  for (const [key, cap] of [
    [month, SALES_MONTH_CAP_USD],
    [day, SALES_DAY_CAP_USD],
  ] as const) {
    const total = await cacheIncrBy(key, micro, KEEP)
    if (total !== null) held.push(key)
    if (total === null || total > cap * MICRO) {
      logger.info('[sales] no reservation', {
        reason: total === null ? 'ledger' : key === day ? 'day' : 'month',
        usd,
      })
      // A step back that fails leaves the ledger too high, never too low.
      for (const taken of held) await cacheIncrBy(taken, -micro, KEEP)
      return null
    }
  }
  return { keys: held, micro, settled: false }
}

/** Once per reservation. A cost that is not known keeps the worst case. */
export async function settleSpend(held: Reservation, usd: number): Promise<void> {
  if (held.settled) return
  held.settled = true
  if (!Number.isFinite(usd) || usd < 0) return
  const over = Math.ceil(usd * MICRO) - held.micro
  for (const key of held.keys) {
    if ((await cacheIncrBy(key, over, KEEP)) === null)
      logger.warn('[sales] settlement failed, the worst case stays on the ledger')
  }
}
