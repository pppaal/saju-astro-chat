// src/lib/social/toon/pipeline/alert.ts
//
// What the publish cron says about the comics of a day. It runs nine times a day, so everything here is said
// once per social day: which comics wait for the owner, what a platform answered to a comic it did not take,
// that there are no comics at all, and that a network has had no post for a whole day, whatever the reason. Also
// what went out only in a second way: without its subject (Threads), with the older version (Instagram).
// Log only; the same is on the screen in the admin (status.ts, day.ts).

import { cacheSetNx } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { getDrafts } from '../../draftStore'
import { readOlderIgVersion } from '../../igVersion'
import { readTopicRefused } from '../../publish/threads'
import { draftRunsDoneFor, type AutoPublishPlatform } from '../../schedule'
import { shiftDate, toonDay } from './config'
import { waitingToons } from './day'

const SAID_TTL_SECONDS = 2 * 86_400
const DAY_MS = 86_400_000

/** Without a store it is said again: twice is better than never. */
async function firstTime(what: string, date: string): Promise<boolean> {
  return (await cacheSetNx(`social:toon:said:${what}:${date}`, '1', SAID_TTL_SECONDS)) !== false
}

/** When the last post went out on each network. Looks at today and the two days before. */
async function lastPosts(date: string): Promise<Map<AutoPublishPlatform, number>> {
  const days = await Promise.all([0, -1, -2].map((n) => getDrafts(shiftDate(date, n))))
  const last = new Map<AutoPublishPlatform, number>()
  for (const { platform, publishedAt } of days.flat().flatMap((d) => d.variants)) {
    const at = Date.parse(publishedAt ?? '')
    if ((platform !== 'instagram' && platform !== 'threads') || !Number.isFinite(at)) continue
    last.set(platform, Math.max(at, last.get(platform) ?? 0))
  }
  return last
}

/** No post for 24 hours while the comics are on. Whatever the reason is, somebody has to look. */
async function saySilence(
  date: string,
  now: Date,
  platforms: readonly AutoPublishPlatform[]
): Promise<void> {
  const last = await lastPosts(date)
  for (const platform of platforms) {
    const at = last.get(platform)
    // Nothing before the first day of the comics is no silence.
    if (at === undefined ? !toonDay(shiftDate(date, -1)) : now.getTime() - at <= DAY_MS) continue
    if (await firstTime(`silent:${platform}`, date)) {
      logger.error('[social/toon] no post for 24 hours on a network while the comics are on', {
        date,
        platform,
        last: at === undefined ? 'not in the last two days' : new Date(at).toISOString(),
      })
    }
  }
}

/** Posts that went out, but not the way they were meant to. */
async function saySecondWays(date: string, now: Date): Promise<void> {
  const fresh = (iso: string) => now.getTime() - Date.parse(iso) <= DAY_MS
  const topic = await readTopicRefused()
  if (topic && fresh(topic) && (await firstTime('topic', date))) {
    logger.error('[social/toon] Threads refused the subject of a post; it went out without one', {
      date,
      at: topic,
    })
  }
  const older = await readOlderIgVersion()
  if (older && fresh(older.at) && (await firstTime('version', date))) {
    logger.error('[social/toon] Instagram took a post only in the older version of its API', {
      date,
      ...older,
    })
  }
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
    await saySecondWays(date, now)
    // A pause is the owner's own decision; nobody has to tap then, and nobody misses a post.
    const running = outcomes.filter((o) => o.reason !== 'paused')
    if (running.length === 0) return
    await saySilence(
      date,
      now,
      running.map((o) => o.platform)
    )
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
