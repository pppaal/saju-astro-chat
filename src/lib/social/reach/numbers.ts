// src/lib/social/reach/numbers.ts
//
// What is kept about how many people our posts reach, one entry a day.

import type { ReachView } from './types'

/** The last `days` days for the admin page. null: nothing could be read. */
export async function readReach(_days: number, _now: Date = new Date()): Promise<ReachView | null> {
  return null
}
