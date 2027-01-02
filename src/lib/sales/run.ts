// Seam, builder 2: one run. Counts, thinks if there is a reason, applies at most one pick.
import type { RunOutcome } from './types'

/** `asked`: somebody pressed the button, so it thinks whatever day it is. The limits stay the same. */
export async function runSales(
  _now: Date = new Date(),
  _how: { asked?: boolean; deadlineMs?: number } = {}
): Promise<RunOutcome> {
  throw new Error('sales run: not built yet')
}
