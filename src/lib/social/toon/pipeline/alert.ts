// src/lib/social/toon/pipeline/alert.ts
//
// What the publish cron says about the comics of a day. It runs nine times a day, so everything here is said
// once per social day: which comics wait for the owner, what a platform answered to a comic it did not take,
// and that there are no comics at all. Log only; the same is on the screen in the admin (status.ts, day.ts).

import { cacheSetNx } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { draftRunsDoneFor, type AutoPublishPlatform } from '../../schedule'
import { waitingToons } from './day'

const SAID_TTL_SECONDS = 2 * 86_400

/** Without a store it is said again: twice is better than never. */
async function firstTime(what: string, date: string): Promise<boolean> {
  return (await cacheSetNx(`social:toon:said:${what}:${date}`, '1', SAID_TTL_SECONDS)) !== false
}

/** Never throws: what it says must not stop what the cron does. */
export async function sayToonNews(
  date: string,
  now: Date,
  outcomes: ReadonlyArray<{ platform: AutoPublishPlatform; reason?: string; error?: string }>
): Promise<void> {
  try {
    for (const { platform, error } of outcomes) {
      if (error && (await firstTime(`refused:${platform}`, date))) {
        logger.error('[social/toon] a comic could not be posted; the next run tries again', {
          date,
          platform,
          error,
        })
      }
    }
    if (
      outcomes.some((o) => o.reason === 'no_drafts_today') &&
      draftRunsDoneFor(date, now) &&
      (await firstTime('none', date))
    ) {
      logger.error('[social/toon] no comics today: nothing will be posted', { date })
    }
    // A pause is the owner's own decision; nobody has to tap then.
    if (outcomes.every((o) => o.reason === 'paused')) return
    const waiting = await waitingToons(date, now)
    if (waiting.length > 0 && (await firstTime('waiting', date))) {
      logger.error('[social/toon] comics are waiting for the owner; without a tap they stay here', {
        date,
        comics: waiting.map((c) => `${c.on}: ${c.title}`),
      })
    }
  } catch (error) {
    logger.warn('[social/toon] the news of the day could not be written', { date, error })
  }
}
