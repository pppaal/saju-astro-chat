// src/lib/social/toon/pipeline/look.ts
//
// The AI looks at the drawn pictures of a new comic. What it says decides whether the comic may go out without a tap
// of the owner (pick.ts, toonAllowed). One look per comic: the Threads post two days later keeps the look of Instagram.

import type { SocialPostDraft, ToonLook } from '../../types'

/**
 * Looks once. null: no answer, no money, no time, or an answer that makes no sense. Then the comic is not released and
 * the next run may ask again. Stores nothing.
 */
export async function lookAtToon(
  _draft: SocialPostDraft,
  _opts: { deadlineMs: number }
): Promise<ToonLook | null> {
  return null
}

/**
 * Is there money to write a refused comic once more? Only while the rest of the month still covers a first look for
 * every comic that is left. The second writing is booked as 'look', too.
 */
export async function mayWriteAgain(_now: Date): Promise<boolean> {
  return false
}
