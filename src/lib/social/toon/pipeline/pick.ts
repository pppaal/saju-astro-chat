// src/lib/social/toon/pipeline/pick.ts
//
// When something goes out on a comics day and what is next. The publish cron uses this instead of schedule.ts.
//
//   Instagram  15, 19, 23 UTC (its three old slots): the comics. Where no comic may go out, the example card takes the
//              first empty place from 19 on.
//   Threads    13 the example card · 15, 17 comics · 21 the written post · 01 comic. Without a card the comics stand at
//              13, 17, 01 (about 8 am, noon and 8 pm in New York; 5 am, 9 am and 5 pm in Los Angeles).
//
// What is not stored, not allowed or refused has no place, so a missing card or text never stops a comic. A missed
// place is caught up by the next run, one post per run. The daily limits of the owner stay (SOCIAL_IG_DAILY_LIMIT,
// SOCIAL_THREADS_DAILY_LIMIT; schedule.ts has their caps).

import { logger } from '@/lib/logger'
import { aiMayAct } from '@/lib/sales/store'
import { socialDayHourOrdinal } from '../../dayKey'
import { getDrafts } from '../../draftStore'
import { productWordProblems } from '../../product/check'
import { readPublishMarkers } from '../../publish/marker'
import {
  bannedCopyHits,
  platformDailyLimit,
  publishedPlatformCount,
  type AutoPublishPlatform,
} from '../../schedule'
import type { DraftExtra, SocialPostDraft } from '../../types'
import { TOON_SERIES } from '../types'
import { extraSwitchedOff, lookReleases, type ToonDay, type ToonMode } from './config'

const INSTAGRAM_HOURS: readonly number[] = [15, 19, 23]
/** The example card on Instagram: in the first empty place, never before this one. */
const SPARE_HOUR = 19
const THREADS_CARD_HOUR = 13
const THREADS_TEXT_HOUR = 21
const THREADS_COMIC_HOURS: readonly number[] = [13, 17, 1]
const THREADS_COMIC_HOURS_WITH_CARD: readonly number[] = [15, 17, 1]

/** One post per run and platform: a late tap of the owner must not post three at once. */
export const MAX_TOONS_PER_RUN = 1

/* ------------------------------------------------------------------ may it go out? */

/** The words of a comic as they were written and checked. Somebody changed them: nobody has seen the new ones. */
const sameWords = (draft: SocialPostDraft): boolean => {
  const { toon } = draft
  if (!toon) return false
  const text = toon.on === 'instagram' ? toon.post.igCaption : toon.post.threadsText
  return draft.variants.find((v) => v.platform === toon.on)?.caption === text
}

/** A comic of the starter pack, word for word as the owner saw and approved it before it was put into the code. */
export const seenByOwner = (draft: SocialPostDraft): boolean =>
  draft.toon?.source === 'starter' && sameWords(draft)

/** What may go out today without a tap of the owner. Read once per run or page. */
export async function releases(now: Date): Promise<{ comics: boolean; extras: boolean }> {
  const mayAct = await aiMayAct(now)
  return { comics: mayAct && lookReleases(), extras: mayAct }
}

/**
 * May this comic go out? The same rule in 'hold' and in 'auto': what the owner has seen (the starter pack, and what got
 * his tap), and what the AI looked at and found good while it may act (`mayAct`: releases(now).comics). His no always
 * wins. Nothing goes out that nobody has looked at.
 */
export function toonAllowed(draft: SocialPostDraft, _mode: ToonMode, mayAct = false): boolean {
  if (!draft.toon || draft.toon.choice === 'drop' || draft.status === 'rejected') return false
  if (draft.toon.choice === 'ok' || draft.status === 'approved' || seenByOwner(draft)) return true
  return mayAct && draft.toon.look?.ok === true && sameWords(draft)
}

/**
 * May the example card or the written post go out? Without a tap only while the AI may act (`mayAct`:
 * releases(now).extras). A no always wins, and so does the switch of its kind: it also stops what was made before.
 */
export function extraAllowed(draft: SocialPostDraft, mayAct: boolean): boolean {
  if (!draft.extra || draft.extra.choice === 'drop' || draft.status === 'rejected') return false
  if (extraSwitchedOff(draft.extra.kind)) return false
  return mayAct || draft.extra.choice === 'ok' || draft.status === 'approved'
}

/* ------------------------------------------------------------------ one platform of one day */

type Kind = 'comic' | DraftExtra['kind']
const kindOf = (d: SocialPostDraft): Kind => d.extra?.kind ?? 'comic'
const variantOf = (d: SocialPostDraft, on: AutoPublishPlatform) =>
  d.variants.find((v) => v.platform === on)

interface Side {
  /** Nothing at all is stored for the day, on both platforms. */
  empty: boolean
  out: Record<Kind, number>
  /** Could go out as far as the post itself is concerned. */
  open: SocialPostDraft[]
  /** Of these, what may. */
  allowed: SocialPostDraft[]
}

/** Why the words of this post may not go out. The same gate as when it was made: the rules may have changed since. */
const wordProblems = (d: SocialPostDraft, on: AutoPublishPlatform): string[] =>
  d.extra?.kind === 'product' ? productWordProblems(d) : bannedCopyHits(d, on)

async function readSide(date: string, platform: AutoPublishPlatform, now: Date): Promise<Side> {
  const all = (await getDrafts(date)).filter((d) => d.toon || d.extra)
  const [markers, may] = await Promise.all([
    readPublishMarkers(all, ['instagram', 'threads']),
    releases(now),
  ])
  const isOut = (d: SocialPostDraft, on: AutoPublishPlatform): boolean =>
    publishedPlatformCount([d], on, markers) > 0
  const mine = all.filter((d) => (d.toon ?? d.extra)?.on === platform)
  const comicsElsewhere = new Set(
    all
      .filter((d) => d.toon && d.toon.on !== platform && isOut(d, d.toon.on))
      .map((d) => d.toon?.comic)
  )
  const out: Side['out'] = { comic: 0, product: 0, text: 0 }
  for (const d of mine) if (isOut(d, platform)) out[kindOf(d)] += 1
  const open = mine.filter((d) => {
    if (d.locale !== 'en' || isOut(d, platform)) return false
    // The same comic is never on both platforms on one day.
    if (d.toon && comicsElsewhere.has(d.toon.comic)) return false
    const v = variantOf(d, platform)
    if (!v?.caption || v.publishUncertain) return false
    const hits = wordProblems(d, platform)
    if (hits.length > 0) {
      logger.error('[social/toon] post held back by the text rules', { date, id: d.id, hits })
      return false
    }
    return true
  })
  return {
    empty: all.length === 0,
    out,
    open,
    allowed: open.filter((d) =>
      d.toon ? toonAllowed(d, 'hold', may.comics) : extraAllowed(d, may.extras)
    ),
  }
}

interface Place {
  hour: number
  kind: Kind
}
const ordinal = socialDayHourOrdinal
const byTime = (a: Place, b: Place): number => ordinal(a.hour) - ordinal(b.hour)

/** The places of the day, in the order of the social day. */
function placesOf(platform: AutoPublishPlatform, side: Side): Place[] {
  if (platform === 'instagram') return INSTAGRAM_HOURS.map((hour) => ({ hour, kind: 'comic' }))
  const has = (kind: Kind): boolean =>
    side.out[kind] > 0 || side.allowed.some((d) => kindOf(d) === kind)
  const comics = has('product') ? THREADS_COMIC_HOURS_WITH_CARD : THREADS_COMIC_HOURS
  return [
    ...comics.map((hour): Place => ({ hour, kind: 'comic' })),
    ...(has('product') ? [{ hour: THREADS_CARD_HOUR, kind: 'product' } as const] : []),
    ...(has('text') ? [{ hour: THREADS_TEXT_HOUR, kind: 'text' } as const] : []),
  ].sort(byTime)
}

export interface ToonPlaces {
  /** UTC hours of today's places on this platform, in the order of the social day. */
  hours: readonly number[]
  /** How many posts may go out today. */
  limit: number
  /** How many of them should be out by `now`. */
  due: number
}

function countPlaces(platform: AutoPublishPlatform, side: Side, now: Date): ToonPlaces {
  const hours = placesOf(platform, side).map((p) => p.hour)
  const limit = Math.min(hours.length, platformDailyLimit(platform))
  const passed = hours.filter((h) => ordinal(h) <= ordinal(now.getUTCHours())).length
  return { hours, limit, due: Math.min(limit, passed) }
}

/**
 * The places of a comics day: comics, the example card and the written post. They depend on what is stored for the day
 * and may go out, so the publish job, the status page and the agent all ask here. `now` may be an earlier moment of the
 * same day.
 */
export async function toonPlaces(
  date: string,
  platform: AutoPublishPlatform,
  now: Date
): Promise<ToonPlaces> {
  return countPlaces(platform, await readSide(date, platform, now), now)
}

/* ------------------------------------------------------------------ the next post */

export type ToonPick =
  | { draft: SocialPostDraft }
  /** why there is nothing: nothing was made · all wait for the owner · nothing left that may go out (now) */
  | { draft: null; reason: 'no_drafts_today' | 'waiting_for_owner' | 'none_pending' }

/** Which place each allowed post has. What failed once comes after the others. */
function queueOf(
  platform: AutoPublishPlatform,
  plan: ToonDay,
  side: Side
): Array<{ draft: SocialPostDraft; hour: number; failed: boolean }> {
  const failed = (d: SocialPostDraft): boolean => Boolean(variantOf(d, platform)?.publishError)
  // Which series comes first moves on by one every day.
  const n = TOON_SERIES.length
  const rank = (d: SocialPostDraft): number =>
    (TOON_SERIES.indexOf(d.toon?.series ?? 'tarot') -
      (plan.day % n) +
      n +
      (platform === 'threads' ? 1 : 0)) %
    n
  const comics = side.allowed
    .filter((d) => d.toon)
    .sort((a, b) => Number(failed(a)) - Number(failed(b)) || rank(a) - rank(b))
  const places = placesOf(platform, side)
  const hours = places.filter((p) => p.kind === 'comic').map((p) => p.hour)
  // On Instagram a card that is out has taken one of the places of the comics.
  const used = side.out.comic + (platform === 'instagram' ? side.out.product : 0)
  const queue = comics.flatMap((draft, i) => {
    const hour = hours[used + i]
    return hour === undefined ? [] : [{ draft, hour, failed: failed(draft) }]
  })
  for (const draft of side.allowed.filter((d) => d.extra)) {
    let hour = places.find((p) => p.kind === draft.extra?.kind)?.hour
    if (platform === 'instagram') {
      const empty = hours[used + comics.filter((d) => !failed(d)).length]
      hour = empty === undefined || ordinal(empty) > ordinal(SPARE_HOUR) ? empty : SPARE_HOUR
    }
    if (hour !== undefined) queue.push({ draft, hour, failed: failed(draft) })
  }
  return queue.sort(
    (a, b) => Number(a.failed) - Number(b.failed) || ordinal(a.hour) - ordinal(b.hour)
  )
}

/**
 * The next post for this platform at `now`. While a place of the day is empty only what belongs to a place that has
 * come; otherwise (the agent looks ahead) what comes next.
 */
export async function pickNextToonDraft(
  date: string,
  platform: AutoPublishPlatform,
  plan: ToonDay,
  now: Date = new Date()
): Promise<ToonPick> {
  const side = await readSide(date, platform, now)
  if (side.empty) return { draft: null, reason: 'no_drafts_today' }
  const queue = queueOf(platform, plan, side)
  const due = queue.find((q) => ordinal(q.hour) <= ordinal(now.getUTCHours()))
  const out = side.out.comic + side.out.product + side.out.text
  const behind = countPlaces(platform, side, now).due > out
  const next = due ?? (behind ? undefined : queue[0])
  if (next) return { draft: next.draft }
  const waits = side.open.some(
    (d) =>
      !side.allowed.includes(d) && (d.toon ?? d.extra)?.choice !== 'drop' && d.status !== 'rejected'
  )
  return { draft: null, reason: waits ? 'waiting_for_owner' : 'none_pending' }
}
