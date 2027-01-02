// src/lib/social/toon/pipeline/make.ts
//
// Makes the comics of one social day: one per series for Instagram and one per series for Threads. Called by
// the drafts cron (and by the button in the admin) instead of the old generator. Only missing slots are
// filled, so every later run of the morning is a second try.
//
//   Instagram  days 1-7 the hand-checked starter comic of that day, then a new one from the writer
//   Threads    day 1 and 2 the starter comics of days 6 and 7, then the Instagram comic of two days ago
//
// Where the planned comic does not exist, was taken out by the owner or would repeat one of the last 30 days,
// the writer makes a new one. (Threads meets this on days 8 and 9: the comics of days 6 and 7 were already
// there on days 1 and 2.)
// A comic is stored only when it is complete: every check passed and every picture drawn once. Otherwise the
// slot stays empty and the report names it; the cron raises the alarm after the last run.
// The cron writes a slot at most MAX_TRIES times a day: what failed three times fails a fourth time, too.
//
// Every comic that the owner has not seen is looked at by the AI once (look.ts); its Threads post two days later keeps
// that look. No answer: the next run asks again. Refused: written once more and looked at again. Refused twice, it
// stays there for the owner and never goes out by itself, neither here nor on Threads.
//
// At the end the example card (product/post.ts): on Threads every day the lever post_example says so, and on either
// platform when a comic of the day may not go out. So a day is never silent. Where it goes is decided in pick.ts.
// The cron calls this for today and then for tomorrow: a refused comic has a day to be repaired.

import { cacheGetResult, cacheIncr, cacheMGetNumbers, cacheSet } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { noteFixedChange, postExample, postGoal } from '@/lib/sales/store'
import { YEAR_POSTS_UNTIL, type PostExample, type PostGoal } from '@/lib/sales/types'
import {
  appendDrafts,
  getDrafts,
  hasPublishRecord,
  mutateWithRetry,
  replaceSlotDraft,
} from '../../draftStore'
import { HANGUL_RE } from '../../publicTextRules'
import { THREADS_SAFE_CHARS } from '../../publish/types'
import { bannedCopyHits, platformDraftCounts } from '../../schedule'
import { getSocialBudget } from '../../spend'
import {
  draftSlotKey,
  extraSlotKey,
  toonSlotKey,
  type SocialPostDraft,
  type SocialToon,
  type ToonLook,
} from '../../types'
import { TOON_SERIES, type ToonScript, type ToonSeries } from '../types'
import { THREADS_DELAY_DAYS, shiftDate, toonDay, type ToonMode } from './config'
import { buildToonDraft } from './draft'
import { lookAtToon, mayWriteAgain } from './look'
import { releases, seenByOwner, toonAllowed } from './pick'
import { recentPosts, toRecentToon, toonLines, toonRepeats, type RecentToon } from './repeat'
import { loadStage, loadStarter, type ToonPost } from './seams'
import { loadProduct, loadWriter } from './writerSeam'

/** Instagram and Threads take at most ten pictures in one post. */
export const MAX_PICTURES = 10
/** Meta refuses pictures above 8 MB. */
const MAX_PICTURE_BYTES = 8 * 1024 * 1024
/** Instagram takes 2,200 characters; the rest is room for the hashtags. */
const MAX_IG_CAPTION = 2_000
/** Less time than this is not enough for the writer: the next run tries again. */
const WRITER_MIN_MS = 80_000
/** The same for one look at the pictures. */
const LOOK_MIN_MS = 20_000
const PLATFORMS: ReadonlyArray<SocialToon['on']> = ['instagram', 'threads']
const STARTER_DAYS = 7
/** Tries of the writer that cost money and gave no comic, per slot and day. */
const MAX_TRIES = 3
const TRIES_TTL_SECONDS = 2 * 86_400
/** Longer than a comic can come back (TOON_REPEAT_DAYS). */
const DROPPED_TTL_SECONDS = 60 * 86_400

const triesKey = (date: string, slot: string) => `social:toon:tries:${date}:${slot}`
/** A comic that the look refused was written once more for this slot. */
const againKey = (date: string, slot: string) => `social:toon:again:${date}:${slot}`
/** A comic the owner took out and replaced: no draft remembers it any more. */
const droppedKey = (comic: string) => `social:toon:dropped:${comic}`

export interface ToonFillReport {
  date: string
  mode: ToonMode
  day: number
  created: number
  /** comics stored for the day (those the owner took out included) */
  total: number
  /** empty slots: `toon:instagram:animals` */
  missing: string[]
  /** why a slot is empty (short codes, never text of the comic) */
  reasons: Record<string, string>
  platformDrafts: { threads: number; instagram: number }
  /** comics that wait for the owner's tap: `toon:threads:sky` → what the look found, [] = nobody has looked yet */
  waiting?: Record<string, readonly string[]>
  /** platforms with an example card on this day */
  cards?: Array<SocialToon['on']>
  /** why there is no AI money, when something is missing for that reason */
  budgetReason?: string
}

/** After 6 February nothing speaks of 2027 any more: the report is no longer the reason to post. */
const yearIsOver = (texts: readonly string[], date: string): boolean =>
  date > YEAR_POSTS_UNTIL && texts.some((t) => t.includes('2027'))

/** Everything that forbids a comic, as short codes. Empty = fine. */
export async function toonPostProblems(post: ToonPost, date: string): Promise<string[]> {
  const [writer, stage] = await Promise.all([loadWriter(), loadStage()])
  const out = [...writer.toonProblems(post), ...stage.toonLayoutProblems(post.script)]
  if (!post.igCaption.trim() || !post.threadsText.trim()) out.push('no_caption')
  // The text goes out exactly as the owner saw it, so nothing may be cut while posting.
  if ([...post.threadsText.trim()].length > THREADS_SAFE_CHARS) out.push('threads_too_long')
  if ([...post.igCaption].length > MAX_IG_CAPTION) out.push('caption_too_long')
  if (HANGUL_RE.test(JSON.stringify(post))) out.push('not_english')
  if (yearIsOver([...toonLines(post.script), post.igCaption, post.threadsText], date)) {
    out.push('year_over')
  }
  const pictures = stage.toonPictureCount(post.script)
  if (!Number.isInteger(pictures) || pictures < 1 || pictures > MAX_PICTURES) out.push('pictures')
  // The publisher refuses banned copy; found only there, the slot would stay empty without an alarm.
  for (const on of PLATFORMS) {
    const draft = buildToonDraft({
      date,
      on,
      series: post.script.series,
      post,
      pictures: 1,
      source: 'writer',
      now: new Date(0),
    })
    out.push(...bannedCopyHits(draft, on))
  }
  return [...new Set(out)]
}

/** Draws every picture once. Throws when one fails, is empty, no JPEG or too large. Returns how many. */
export async function provePictures(script: ToonScript): Promise<number> {
  const { renderToonPicture, toonPictureCount } = await loadStage()
  const n = toonPictureCount(script)
  for (let i = 0; i < n; i++) {
    const jpg = await renderToonPicture(script, i, { format: 'jpg' })
    if (jpg.length < 1000 || jpg.length > MAX_PICTURE_BYTES || jpg[0] !== 0xff || jpg[1] !== 0xd8) {
      throw new Error(`picture ${i} is not usable`)
    }
  }
  return n
}

type Made =
  | {
      post: ToonPost
      pictures: number
      source: SocialToon['source']
      comic?: string
      choice?: SocialToon['choice']
      look?: ToonLook
    }
  | { failed: string }

interface Job {
  date: string
  day: number
  series: ToonSeries
  deadlineMs: number
  limitTries: boolean
  now: Date
  /** where all posts of the day lead; read once per day */
  goal: PostGoal
  /** the last 30 days and today, both platforms; grows while the day is filled */
  recent: RecentToon[]
}

async function starterPost(day: number, series: ToonSeries): Promise<ToonPost | null> {
  if (day < 1 || day > STARTER_DAYS) return null
  const { STARTER } = await loadStarter()
  return STARTER.find((s) => s.day === day && s.series === series)?.post ?? null
}

async function fromStarter(job: Job, on: SocialToon['on'], day: number): Promise<Made | null> {
  const post = await starterPost(day, job.series)
  if (!post) return null
  const comic = `starter-${day}-${job.series}`
  // What the owner said about this comic when it was on the other platform still counts.
  const said = job.recent.find((r) => r.comic === comic && r.choice)?.choice
  if (said === 'drop') return null
  const replaced = await cacheGetResult<string>(droppedKey(comic))
  if (replaced.hit) return null
  if (replaced.error) throw replaced.error
  const seen = job.recent.filter((r) => r.on === on)
  const why = toonRepeats(post, seen, comic) ?? (await toonPostProblems(post, job.date))[0]
  if (why) {
    logger.warn('[social/toon] starter comic not used', { date: job.date, on, comic, why })
    return null
  }
  return {
    post,
    pictures: await provePictures(post.script),
    source: 'starter',
    comic,
    ...(said ? { choice: said } : {}),
  }
}

async function fromWriter(job: Job, slot: string): Promise<Made> {
  if (Date.now() > job.deadlineMs - WRITER_MIN_MS) return { failed: 'no_time' }
  const key = triesKey(job.date, slot)
  if (job.limitTries && (await cacheMGetNumbers([key]))[0] >= MAX_TRIES) {
    return { failed: 'tries_used' }
  }
  let paid = true
  let ok = false
  try {
    const made = await writeOne(job, (usd) => {
      paid = usd > 0
    })
    ok = !('failed' in made)
    return made
  } finally {
    if (paid && !ok) await cacheIncr(key, TRIES_TTL_SECONDS)
  }
}

async function writeOne(job: Job, onCost: (usd: number) => void, bookAs?: 'look'): Promise<Made> {
  const [{ writeToonPost }, stage] = await Promise.all([loadWriter(), loadStage()])
  const post = await writeToonPost(
    {
      date: job.date,
      series: job.series,
      // A comic that ran on both platforms is one comic.
      recent: [...new Map(job.recent.map((r) => [r.comic, r.post])).values()],
      deadlineMs: job.deadlineMs,
      goal: job.goal,
      ...(bookAs ? { bookAs } : {}),
    },
    {
      onCost,
      // What does not fit or was there already is refused before the reader chooses, not after.
      extraProblems: (script) => {
        const again = toonRepeats({ script }, job.recent)
        return [
          ...stage.toonLayoutProblems(script),
          ...(again ? [`repeat:${again}`] : []),
          ...(yearIsOver(toonLines(script), job.date) ? ['year_over'] : []),
        ]
      },
    }
  )
  if (!post) return { failed: 'writer' }
  const why = toonRepeats(post, job.recent) ?? (await toonPostProblems(post, job.date))[0]
  if (why) return { failed: why }
  return { post, pictures: await provePictures(post.script), source: 'writer' }
}

/** The Instagram comic of two days ago, as the owner left it. */
async function fromInstagram(job: Job): Promise<Made | null> {
  const then = shiftDate(job.date, -THREADS_DELAY_DAYS)
  const source = (await getDrafts(then)).find(
    (d) => d.toon?.on === 'instagram' && d.toon.series === job.series
  )
  const toon = source?.toon
  if (!source || !toon) return null
  if (toon.choice === 'drop' || source.status === 'rejected') return null
  // Approved in the old draft list or by the agent counts as the owner's tap, too.
  const ok = toon.choice === 'ok' || source.status === 'approved'
  // Refused on Instagram is refused here, too. Only his yes is stronger.
  if (toon.look?.ok === false && !ok) return null
  if (yearIsOver([...toonLines(toon.post.script), toon.post.threadsText], job.date)) return null
  const seen = job.recent.filter((r) => r.on === 'threads')
  if (toonRepeats(toon.post, seen, toon.comic)) return null
  return {
    post: toon.post,
    pictures: await provePictures(toon.post.script),
    source: toon.source,
    comic: toon.comic,
    ...(ok ? { choice: 'ok' as const } : {}),
    ...(toon.look ? { look: toon.look } : {}),
  }
}

async function makeOne(job: Job, on: SocialToon['on']): Promise<Made> {
  const ready =
    on === 'instagram'
      ? await fromStarter(job, on, job.day)
      : job.day <= THREADS_DELAY_DAYS
        ? await fromStarter(job, on, job.day + STARTER_DAYS - THREADS_DELAY_DAYS)
        : await fromInstagram(job)
  return ready ?? (await fromWriter(job, toonSlotKey(on, job.series)))
}

/* ------------------------------------------------------------------ the look at the pictures */

/** Neither the owner nor the AI has seen this comic, and it is not out. */
const unseen = (d: SocialPostDraft): boolean =>
  Boolean(d.toon) &&
  !d.toon?.look &&
  !d.toon?.choice &&
  d.status === 'pending' &&
  !seenByOwner(d) &&
  !hasPublishRecord(d)

const refused = (d: SocialPostDraft): boolean =>
  d.toon?.look?.ok === false && !d.toon.choice && d.status === 'pending' && !hasPublishRecord(d)

async function looked(job: Job, draft: SocialPostDraft): Promise<SocialPostDraft> {
  if (!unseen(draft) || Date.now() > job.deadlineMs - LOOK_MIN_MS) return draft
  const look = await lookAtToon(draft, { deadlineMs: job.deadlineMs })
  return look && draft.toon ? { ...draft, toon: { ...draft.toon, look } } : draft
}

/** Another comic for a refused one, looked at as well. Once per slot, and only while there is money for it. */
async function writtenAgain(
  job: Job,
  on: SocialToon['on'],
  bad: SocialPostDraft
): Promise<SocialPostDraft | null> {
  if (Date.now() > job.deadlineMs - WRITER_MIN_MS) return null
  const key = againKey(job.date, toonSlotKey(on, job.series))
  if ((await cacheMGetNumbers([key]))[0] > 0 || !(await mayWriteAgain(job.now))) return null
  // The refused one counts as seen, so the same idea does not come back.
  const old = toRecentToon(bad)
  const recent = old ? [old, ...job.recent.filter((r) => r.comic !== old.comic)] : job.recent
  let paid = true
  let ok = false
  try {
    const made = await writeOne(
      { ...job, recent },
      (usd) => {
        paid = usd > 0
      },
      'look'
    )
    ok = !('failed' in made)
    if ('failed' in made) return null
    const { date, series, now } = job
    return await looked(job, buildToonDraft({ date, on, series, now, ...made }))
  } finally {
    if (paid || ok) await cacheIncr(key, TRIES_TTL_SECONDS)
  }
}

/** A comic as it may be stored: looked at, and written once more when the look refused it. Never throws. */
async function checked(
  job: Job,
  on: SocialToon['on'],
  draft: SocialPostDraft
): Promise<SocialPostDraft> {
  let best = draft
  try {
    best = await looked(job, draft)
    return refused(best) ? ((await writtenAgain(job, on, best)) ?? best) : best
  } catch (error) {
    logger.warn('[social/toon] comic not looked at to the end', {
      date: job.date,
      slot: toonSlotKey(on, job.series),
      error,
    })
    return best
  }
}

/** Puts the look, or the other comic, in the place of `old`, unless the owner or the publisher was faster. */
async function putInPlace(
  date: string,
  old: SocialPostDraft,
  next: SocialPostDraft
): Promise<boolean> {
  const { saved } = await mutateWithRetry(date, (list) => {
    const now = list.find((d) => d.id === old.id)
    if (!now?.toon || now.toon.choice || now.status !== 'pending' || hasPublishRecord(now)) {
      return null
    }
    const put: SocialPostDraft =
      next.id === old.id
        ? {
            ...now,
            toon: { ...now.toon, look: next.toon?.look },
            updatedAt: new Date().toISOString(),
          }
        : next
    return list.map((d) => (d === now ? put : d))
  })
  return Boolean(saved)
}

/* ------------------------------------------------------------------ the example card */

/**
 * Stores the example card where it belongs on this day. At most one per platform and day, the same on both; what the
 * owner took out stays out. Never throws: a missing card stops no comic.
 */
async function addCards(input: {
  date: string
  mode: ToonMode
  now: Date
  example: PostExample
  recent: Awaited<ReturnType<typeof recentPosts>>['cards']
}): Promise<void> {
  const { date, mode, now, example } = input
  try {
    const [stored, may] = await Promise.all([getDrafts(date), releases(now)])
    const slots = new Map(stored.map((d) => [draftSlotKey(d), d]))
    const wanted = PLATFORMS.filter((on) => {
      if (slots.has(extraSlotKey(on, 'product'))) return false
      if (on === 'threads' && example !== 'ex_none') return true
      return TOON_SERIES.some((series) => {
        const comic = slots.get(toonSlotKey(on, series))
        return !comic || !(hasPublishRecord(comic) || toonAllowed(comic, mode, may.comics))
      })
    })
    if (wanted.length === 0) return
    const { productPostDrafts, repeatsFrom } = await loadProduct()
    // A card he took out on the other platform is not offered again on this one.
    const no = stored.flatMap((d) =>
      d.extra?.card && (d.extra.choice === 'drop' || d.status === 'rejected') ? [d.extra.card] : []
    )
    const made = await productPostDrafts({
      date,
      on: wanted,
      example: example === 'ex_none' ? 'ex_calendar' : example,
      now,
      recent: [
        ...input.recent.filter((r) => r.date >= repeatsFrom(date)).map((r) => r.card),
        ...no,
      ],
    })
    if (made.length > 0) await appendDrafts(date, made)
  } catch (error) {
    logger.warn('[social/toon] no example card', { date, error })
  }
}

/* ------------------------------------------------------------------ the day */

/** Is a switched-off or used-up budget the reason that the writer gave nothing? */
async function budgetOffReason(): Promise<string | undefined> {
  try {
    const b = await getSocialBudget()
    return b.mode === 'off' ? b.reason : undefined
  } catch {
    return undefined
  }
}

/** Fills the empty comic slots of a day. Never throws for one comic; throws when the day is not a comics day. */
export async function fillToonDay(
  date: string,
  opts: {
    /** No model call after this moment (epoch ms). Drawing and saving come after it. */
    deadlineMs: number
    now?: Date
    /** Also make a new comic where the owner took one out (the button in the admin, never the cron). */
    replaceDropped?: boolean
    /** Stop paying for a slot after MAX_TRIES (the cron; the button of the owner always writes). */
    limitTries?: boolean
  }
): Promise<ToonFillReport> {
  const plan = toonDay(date)
  if (!plan) throw new Error('not a comics day')
  const now = opts.now ?? new Date()
  const today = await getDrafts(date)
  const isDropped = (d: SocialPostDraft) =>
    (d.toon ?? d.extra)?.choice === 'drop' || d.status === 'rejected'
  const replaced = new Map(
    opts.replaceDropped
      ? today.filter((d) => d.toon && isDropped(d)).map((d) => [draftSlotKey(d), d.toon?.comic])
      : []
  )
  const taken = new Map(
    today.filter((d) => !replaced.has(draftSlotKey(d))).map((d) => [draftSlotKey(d), d])
  )
  const [past, goal, example] = await Promise.all([
    recentPosts(date),
    postGoal(date),
    postExample(date),
  ])
  const recent = [
    ...today.map(toRecentToon).filter((r): r is RecentToon => r !== null),
    ...past.toons,
  ]
  const reasons: Record<string, string> = {}
  let created = 0
  let written = false

  await Promise.all(
    TOON_SERIES.map(async (series) => {
      const job: Job = {
        date,
        day: plan.day,
        series,
        deadlineMs: opts.deadlineMs,
        limitTries: opts.limitTries === true,
        now,
        goal,
        recent,
      }
      for (const on of PLATFORMS) {
        const slot = toonSlotKey(on, series)
        const there = taken.get(slot)
        try {
          if (there) {
            // Not looked at yet, or refused and not written again: an earlier run had no answer, time or money.
            if (!unseen(there) && !refused(there)) continue
            const next = await checked(job, on, there)
            if (next === there || !(await putInPlace(date, there, next))) continue
            if (next.id !== there.id) {
              written = true
              recent.unshift(toRecentToon(next) as RecentToon)
            }
            continue
          }
          const made = await makeOne(job, on)
          if ('failed' in made) {
            reasons[slot] = made.failed
            continue
          }
          const draft = await checked(job, on, buildToonDraft({ date, on, series, now, ...made }))
          const old = replaced.get(slot)
          // First the "no", then the new comic: otherwise the old one could come back another day.
          const saved = replaced.has(slot)
            ? (!old || (await cacheSet(droppedKey(old), date, DROPPED_TTL_SECONDS))) &&
              (await replaceSlotDraft(date, draft))
            : (await appendDrafts(date, [draft])).some((d) => d.id === draft.id)
          if (!saved) {
            reasons[slot] = 'not_saved'
            continue
          }
          created += 1
          if (draft.toon?.source === 'writer') written = true
          recent.unshift(toRecentToon(draft) as RecentToon)
        } catch (error) {
          reasons[slot] = 'error'
          logger.error('[social/toon] comic could not be made', { date, slot, error })
        }
      }
    })
  )

  await addCards({ date, mode: plan.mode, now, example, recent: past.cards })
  // The new words of the comics are at work from here on: the numbers after this day are not the lever's alone.
  if (written) await noteFixedChange('follow_reason', now).catch(() => false)

  const [all, may] = await Promise.all([getDrafts(date), releases(now)])
  const final: SocialPostDraft[] = all.filter((d) => d.toon)
  const present = new Set(final.map(draftSlotKey))
  const missing = PLATFORMS.flatMap((on) => TOON_SERIES.map((s) => toonSlotKey(on, s))).filter(
    (k) => !present.has(k)
  )
  const waiting = Object.fromEntries(
    final
      .filter((d) => !isDropped(d) && !hasPublishRecord(d))
      .filter((d) => !toonAllowed(d, plan.mode, may.comics))
      .map((d) => [draftSlotKey(d), d.toon?.look?.faults ?? []])
  )
  const budgetReason = missing.length > 0 ? await budgetOffReason() : undefined
  const report: ToonFillReport = {
    date,
    mode: plan.mode,
    day: plan.day,
    created,
    total: final.length,
    missing,
    reasons,
    platformDrafts: platformDraftCounts(final),
    waiting,
    cards: PLATFORMS.filter((on) =>
      all.some((d) => d.extra?.kind === 'product' && d.extra.on === on && !isDropped(d))
    ),
    ...(budgetReason ? { budgetReason } : {}),
  }
  logger.info('[social/toon] day filled', { ...report })
  return report
}

/**
 * The alarm code of a day whose last run is over, or null: 'no_drafts' and 'platform_starved:…' are the codes
 * the drafts cron uses for the old posts, 'toon_missing:…' names single empty slots.
 */
export function toonAlarm(report: ToonFillReport): string | null {
  if (report.missing.length === 0) return null
  if (report.total === 0) return 'no_drafts'
  const starved = PLATFORMS.filter((on) =>
    TOON_SERIES.every((s) => report.missing.includes(toonSlotKey(on, s)))
  ).map((on) => (on === 'instagram' ? 'ig' : 'threads'))
  if (starved.length > 0) return `platform_starved:${starved.join(',')}`
  return `toon_missing:${report.missing.map((k) => k.slice('toon:'.length)).join(',')}`
}
