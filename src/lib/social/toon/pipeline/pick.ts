// src/lib/social/toon/pipeline/pick.ts
//
// When a comic goes out and which one is next. The publish cron uses this instead of schedule.ts on comics days.
//
//   Instagram 15, 19, 23 UTC (its three old slots) · Threads 13, 17, 01 UTC (about 8 am, noon and 8 pm in New
//   York; 5 am, 9 am and 5 pm in Los Angeles). A missed slot is caught up by the next run, one post per run.
//   The daily limits of the old posts stay (SOCIAL_IG_DAILY_LIMIT, SOCIAL_THREADS_DAILY_LIMIT), never above 3.

import { logger } from '@/lib/logger'
import { aiMayAct } from '@/lib/sales/store'
import { socialDayHourOrdinal } from '../../dayKey'
import { getDrafts } from '../../draftStore'
import { readPublishMarkers } from '../../publish/marker'
import {
  bannedCopyHits,
  platformDailyLimit,
  publishedPlatformCount,
  type AutoPublishPlatform,
} from '../../schedule'
import type { SocialPostDraft } from '../../types'
import { TOON_SERIES } from '../types'
import { lookReleases, type ToonDay, type ToonMode } from './config'

export const TOON_SLOT_HOURS_UTC: Record<AutoPublishPlatform, readonly number[]> = {
  instagram: [15, 19, 23],
  threads: [13, 17, 1],
}

/** One comic per run and platform: a late tap of the owner must not post three at once. */
export const MAX_TOONS_PER_RUN = 1

export function toonDailyLimit(platform: AutoPublishPlatform): number {
  return Math.min(TOON_SERIES.length, platformDailyLimit(platform))
}

export interface ToonPlaces {
  /** UTC hours of today's places on this platform, in the order of the social day. */
  hours: readonly number[]
  /** How many posts may go out today. */
  limit: number
  /** How many of them should be out by `now`. */
  due: number
}

/**
 * The places of a comics day: comics, the example card and the written post. They depend on what is stored for the day,
 * so the publish job, the status page and the agent all ask here. `now` may be an earlier moment of the same day.
 */
export async function toonPlaces(
  _date: string,
  platform: AutoPublishPlatform,
  now: Date
): Promise<ToonPlaces> {
  return {
    hours: TOON_SLOT_HOURS_UTC[platform],
    limit: toonDailyLimit(platform),
    due: toonDueCount(platform, now),
  }
}

/** How many comics should be out on this platform by now. */
export function toonDueCount(platform: AutoPublishPlatform, now: Date): number {
  const hour = socialDayHourOrdinal(now.getUTCHours())
  const passed = TOON_SLOT_HOURS_UTC[platform].filter((h) => socialDayHourOrdinal(h) <= hour).length
  return Math.min(toonDailyLimit(platform), passed)
}

/**
 * A comic of the starter pack, word for word as the owner saw and approved it before it was put into the
 * code. Once somebody changed the text, it is a text the owner has not seen.
 */
function seenByOwner(draft: SocialPostDraft): boolean {
  const { toon } = draft
  if (toon?.source !== 'starter') return false
  const text = toon.on === 'instagram' ? toon.post.igCaption : toon.post.threadsText
  return draft.variants.find((v) => v.platform === toon.on)?.caption === text
}

/** What may go out today without a tap of the owner. Read once per run or page. */
export async function releases(now: Date): Promise<{ comics: boolean; extras: boolean }> {
  const mayAct = await aiMayAct(now)
  return { comics: mayAct && lookReleases(), extras: mayAct }
}

/**
 * May this comic go out? In 'hold' only what the owner has seen: the starter pack, and what got a tap. What the AI
 * looked at and found good goes out, too, while it may act (`mayAct`: releases(now).comics).
 * In 'auto' everything that was not taken out.
 */
export function toonAllowed(draft: SocialPostDraft, mode: ToonMode, mayAct = false): boolean {
  if (!draft.toon || draft.toon.choice === 'drop' || draft.status === 'rejected') return false
  if (mode === 'auto' || seenByOwner(draft)) return true
  if (draft.toon.look?.ok === true && mayAct) return true
  return draft.toon.choice === 'ok' || draft.status === 'approved'
}

/**
 * May the example card or the written post go out? Without a tap only while the AI may act (`mayAct`:
 * releases(now).extras). A no always wins.
 */
export function extraAllowed(draft: SocialPostDraft, mayAct: boolean): boolean {
  if (!draft.extra || draft.extra.choice === 'drop' || draft.status === 'rejected') return false
  return mayAct || draft.extra.choice === 'ok' || draft.status === 'approved'
}

export type ToonPick =
  | { draft: SocialPostDraft }
  /** why there is nothing: no comics today · all wait for the owner · nothing left that may go out */
  | { draft: null; reason: 'no_drafts_today' | 'waiting_for_owner' | 'none_pending' }

/** The next post for this platform. Which series comes first moves on by one every day. */
export async function pickNextToonDraft(
  date: string,
  platform: AutoPublishPlatform,
  plan: ToonDay,
  /** Which place it is. Until then the next comic. */
  _now: Date = new Date()
): Promise<ToonPick> {
  const all = (await getDrafts(date)).filter((d) => d.toon)
  if (all.length === 0) return { draft: null, reason: 'no_drafts_today' }
  const markers = await readPublishMarkers(all, ['instagram', 'threads'])
  const isOut = (d: SocialPostDraft, on: AutoPublishPlatform) =>
    publishedPlatformCount([d], on, markers) > 0
  const elsewhereToday = new Set(
    all
      .filter((d) => d.toon?.on !== platform && isOut(d, d.toon?.on ?? platform))
      .map((d) => d.toon?.comic)
  )
  const variant = (d: SocialPostDraft) => d.variants.find((v) => v.platform === platform)
  const open = all.filter((d) => {
    if (d.toon?.on !== platform || d.locale !== 'en' || isOut(d, platform)) return false
    // The same picture is never on both platforms on one day.
    if (elsewhereToday.has(d.toon.comic)) return false
    if (!variant(d)?.caption || variant(d)?.publishUncertain) return false
    const hits = bannedCopyHits(d, platform)
    if (hits.length > 0) {
      logger.error('[social/toon] comic held back by the text rules', { date, id: d.id, hits })
      return false
    }
    return true
  })
  const allowed = open.filter((d) => toonAllowed(d, plan.mode))
  if (allowed.length === 0) {
    const waiting = open.some((d) => d.toon?.choice !== 'drop' && d.status !== 'rejected')
    return { draft: null, reason: waiting ? 'waiting_for_owner' : 'none_pending' }
  }
  const n = TOON_SERIES.length
  const rank = (d: SocialPostDraft) =>
    (TOON_SERIES.indexOf(d.toon?.series ?? 'tarot') -
      (plan.day % n) +
      n +
      (platform === 'threads' ? 1 : 0)) %
    n
  const failed = (d: SocialPostDraft) => Number(Boolean(variant(d)?.publishError))
  allowed.sort((a, b) => failed(a) - failed(b) || rank(a) - rank(b))
  return { draft: allowed[0] }
}
