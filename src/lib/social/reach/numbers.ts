// src/lib/social/reach/numbers.ts
//
// How many people our posts reach: read from Meta once a day (cron social-insights, after the numbers of the posts),
// kept as one entry per social day for a year, shown on /admin/sales. Nothing here is ever used by the sales AI
// (tests/lib/sales/guard.test.ts).
//
//   * One question per number: a name that Meta does not take loses only that number.
//   * What was not read is null, never 0, and never writes over a number of an earlier run. What only grows never
//     gets smaller either: a run in which Meta gives the numbers of some posts only would lose the others.
//   * Numbers come up to 48 hours late, so today and the three days before are asked again each time.
//
// Instagram  followers · people who saw us that day, and those who do not follow us · per post: profile opened, follows
// Threads    how often our profile was opened that day (Meta calls it `views`) · per post: how often it was sent on
// The views of the posts come from the posts themselves (insights.ts); the followers on Threads from threadsAccount.ts.

import { cacheGetManyResult, cacheSet } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import type { PostLabel } from '@/lib/sales/types'
import { recentSocialDayKeys, socialDayClock, socialDayKey } from '../dayKey'
import { getDrafts } from '../draftStore'
import { getIgAccessToken } from '../igToken'
import { igGraph } from '../igVersion'
import { classifyMetaError } from '../replies/classify'
import { readTopicRefused } from '../publish/threads'
import { platformDailyLimit, type AutoPublishPlatform } from '../schedule'
import { readThreadsAccountSnapshots } from '../threadsAccount'
import { getThreadsAccessToken } from '../threadsToken'
import { toonDay } from '../toon/pipeline/config'
import { toonPlaces } from '../toon/pipeline/pick'
import { postLabel, type SocialPostDraft, type SocialVariant } from '../types'
import type { ReachDay, ReachNetworkDay, ReachView } from './types'

const REACH_KEY = (day: string) => `social:reach:${day}`
const THREADS = 'https://graph.threads.net/v1.0'
/** One year, the longest the store takes. */
const TTL_SECONDS = 365 * 86_400
/** Days whose posts are added up: as long as insights.ts reads their numbers again. */
const POST_DAYS = 7
/** Of those, the days Meta is asked about: today and the three before. */
const ASK_DAYS = 4
const LABEL_DAYS = 28
const ASK_TIMEOUT_MS = 15_000
/** Refused so often in one run: the name is wrong or the permission is missing, not the post. */
const MAX_REFUSALS = 2

type Kept = ReachDay & {
  /** People reached (Threads: views) per kind of post of that day. */
  labels: Partial<Record<PostLabel, number>>
  /** How many people followed us after one of that day's pictures on Instagram. */
  follows: number | null
}

const NOBODY: ReachNetworkDay = {
  planned: null,
  posts: null,
  views: null,
  reached: null,
  strangers: null,
  profile: null,
  followers: null,
  sends: null,
}

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null

/** The sum of what is known; null when nothing is. */
function sum(all: readonly (number | null | undefined)[]): number | null {
  const known = all.filter((n): n is number => typeof n === 'number')
  return known.length > 0 ? known.reduce((a, b) => a + b, 0) : null
}

// ── Asking Meta ───────────────────────────────────────────────────────────────

interface Insight {
  name?: string
  values?: Array<{ value?: unknown }>
  total_value?: {
    value?: unknown
    breakdowns?: Array<{ results?: Array<{ dimension_values?: unknown[]; value?: unknown }> }>
  }
}

/** The number of one answer. An answer without one is null. */
function valueOf(entry: Insight | undefined): number | null {
  return num(entry?.total_value?.value) ?? sum((entry?.values ?? []).map((v) => num(v?.value)))
}

/** One question. null: no answer, or refused. */
type Ask = (what: string, url: string, token: string) => Promise<unknown>

/** One run: what Meta refused is not asked for every other post again, and nothing starts after the deadline. */
function asker(deadlineMs: number): Ask {
  const refusals = new Map<string, number>()
  return async (what, url, token) => {
    if (Date.now() > deadlineMs || (refusals.get(what) ?? 0) >= MAX_REFUSALS) return null
    let error: string
    try {
      const res = await fetch(`${url}&access_token=${encodeURIComponent(token)}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(ASK_TIMEOUT_MS),
      })
      const body: unknown = await res.json().catch(() => null)
      if (res.ok) return body
      const { kind, detail } = classifyMetaError(res.status, body)
      if (kind === 'permission' || kind === 'permanent') {
        refusals.set(what, (refusals.get(what) ?? 0) + 1)
      }
      error = detail
    } catch (e) {
      // Only the kind of error: the address of the request has the token in it.
      error = e instanceof Error ? e.name : 'unknown'
    }
    logger.warn('[social/reach] not read', { what, error })
    return null
  }
}

const insight = (body: unknown, name: string): Insight | undefined => {
  const data = (body as { data?: unknown } | null)?.data
  return Array.isArray(data) ? (data as Insight[]).find((e) => e?.name === name) : undefined
}

interface Span {
  since: number
  until: number
}

/** Unix seconds of a social day. Today ends now. */
function spanOf(day: string, now: Date): Span {
  const start = (key: string) => {
    const [y, m, d] = key.split('-').map(Number)
    const { utcOffsetHours } = socialDayClock(new Date(Date.UTC(y, m - 1, d, 5)))
    return Date.UTC(y, m - 1, d, utcOffsetHours) / 1000
  }
  const next = new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  return { since: start(day), until: Math.min(start(next), Math.floor(now.getTime() / 1000)) }
}

/** People who saw us on Instagram that day, and those of them who do not follow us. */
async function igReach(
  ask: Ask,
  token: string,
  { since, until }: Span
): Promise<Pick<ReachNetworkDay, 'reached' | 'strangers'>> {
  const query = 'metric=reach&period=day&metric_type=total_value&breakdown=follow_type'
  const entry = insight(
    await ask('ig reach', `${igGraph()}/me/insights?${query}&since=${since}&until=${until}`, token),
    'reach'
  )
  const parts = entry?.total_value?.breakdowns?.flatMap((b) => b?.results ?? []) ?? []
  return {
    reached: valueOf(entry),
    strangers: num(parts.find((p) => p?.dimension_values?.includes('NON_FOLLOWER'))?.value),
  }
}

async function igFollowers(ask: Ask, token: string): Promise<number | null> {
  const body = await ask('ig followers', `${igGraph()}/me?fields=followers_count`, token)
  return num((body as { followers_count?: unknown } | null)?.followers_count)
}

/** One number of one post. */
async function postNumber(
  ask: Ask,
  token: string,
  graph: string,
  mediaId: string,
  metric: 'follows' | 'profile_visits' | 'shares'
): Promise<number | null> {
  const url = `${graph}/${encodeURIComponent(mediaId)}/insights?metric=${metric}`
  return valueOf(insight(await ask(metric, url, token), metric))
}

// ── One day ───────────────────────────────────────────────────────────────────

type Out = { draft: SocialPostDraft; variant: SocialVariant }

/** The numbers of a post. `basic`: Instagram gave only the likes, and its 0 views mean "not known". */
const known = ({ metrics }: SocialVariant) => (metrics?.metricSet === 'basic' ? undefined : metrics)

/** The posts of a day that are out on this network. */
const outOn = (drafts: readonly SocialPostDraft[], on: AutoPublishPlatform): Out[] =>
  drafts.flatMap((draft) => {
    const variant = draft.variants.find((v) => v.platform === on)
    return variant?.externalId || variant?.publishedUrl ? [{ draft, variant }] : []
  })

async function places(day: string, on: AutoPublishPlatform, now: Date): Promise<number> {
  return toonDay(day) ? (await toonPlaces(day, on, now)).hours.length : platformDailyLimit(on)
}

interface Keys {
  ig: string | null
  threads: { user: string; token: string } | null
}

async function readDay(day: string, ago: number, keys: Keys, ask: Ask, now: Date): Promise<Kept> {
  const drafts = await getDrafts(day)
  const posts = { instagram: outOn(drafts, 'instagram'), threads: outOn(drafts, 'threads') }
  const base = async (on: AutoPublishPlatform): Promise<ReachNetworkDay> => ({
    ...NOBODY,
    planned: ago === 0 ? await places(day, on, now) : null,
    posts: drafts.length > 0 ? posts[on].length : null,
    views: sum(posts[on].map(({ variant }) => known(variant)?.views)),
  })
  const [instagram, threads] = [await base('instagram'), await base('threads')]
  instagram.sends = sum(posts.instagram.map(({ variant }) => known(variant)?.reposts))
  let follows: number | null = null

  if (ago < ASK_DAYS) {
    const span = spanOf(day, now)
    const all = async (
      list: readonly Out[],
      token: string,
      graph: string,
      metric: 'follows' | 'profile_visits' | 'shares'
    ) =>
      sum(
        await Promise.all(
          list.flatMap(({ variant: { externalId } }) =>
            externalId ? [postNumber(ask, token, graph, externalId, metric)] : []
          )
        )
      )
    if (keys.ig) {
      Object.assign(instagram, await igReach(ask, keys.ig, span))
      if (ago === 0) instagram.followers = await igFollowers(ask, keys.ig)
      // Films have neither follows nor profile visits.
      const pictures = posts.instagram.filter(({ variant }) => variant.mediaKind !== 'reel')
      instagram.profile = await all(pictures, keys.ig, igGraph(), 'profile_visits')
      follows = await all(pictures, keys.ig, igGraph(), 'follows')
    }
    if (keys.threads) {
      const { user, token } = keys.threads
      const url = `${THREADS}/${encodeURIComponent(user)}/threads_insights?metric=views&since=${span.since}&until=${span.until}`
      threads.profile = valueOf(insight(await ask('threads views', url, token), 'views'))
      threads.sends = await all(posts.threads, token, THREADS, 'shares')
    }
  }

  const labels: Kept['labels'] = {}
  for (const { draft, variant } of [...posts.instagram, ...posts.threads]) {
    const label = postLabel(draft)
    const seen = variant.platform === 'instagram' ? variant.metrics?.reach : variant.metrics?.views
    if (label && typeof seen === 'number') labels[label] = (labels[label] ?? 0) + seen
  }
  return { day, instagram, threads, labels, follows }
}

/** Counts of one day. They go up until the day is settled, and never down. */
const GROWING: readonly (keyof ReachNetworkDay)[] = [
  'views',
  'reached',
  'strangers',
  'profile',
  'sends',
]
const larger = (a: number | null, b: number | null | undefined): number | null =>
  typeof a === 'number' && typeof b === 'number' ? Math.max(a, b) : (a ?? b ?? null)

/** A number of this run, or the one we had. */
function keep(fresh: ReachNetworkDay, old: ReachNetworkDay | undefined): ReachNetworkDay {
  const kept = { ...fresh }
  for (const name of Object.keys(fresh) as (keyof ReachNetworkDay)[]) {
    kept[name] = GROWING.includes(name)
      ? larger(fresh[name], old?.[name])
      : (fresh[name] ?? old?.[name] ?? null)
  }
  return kept
}

function readKept(raw: unknown, day: string): Kept | null {
  const row = raw as Partial<Kept> | null
  if (!row || typeof row !== 'object') return null
  const network = (one: unknown): ReachNetworkDay =>
    Object.fromEntries(
      Object.keys(NOBODY).map((k) => [k, num((one as Record<string, unknown> | undefined)?.[k])])
    ) as unknown as ReachNetworkDay
  return {
    day,
    instagram: network(row.instagram),
    threads: network(row.threads),
    labels: Object.fromEntries(
      Object.entries(row.labels ?? {}).filter(([, n]) => num(n) !== null)
    ) as Kept['labels'],
    follows: num(row.follows),
  }
}

/**
 * Reads and keeps the numbers of today and the days before. Never throws. Returns how many days were kept.
 * `deadlineMs`: a moment (Date.now()) after which Meta is not asked any more.
 */
export async function snapshotReach(
  now: Date = new Date(),
  { deadlineMs = Date.now() + 60_000 }: { deadlineMs?: number } = {}
): Promise<number> {
  try {
    const days = recentSocialDayKeys(POST_DAYS, now)
    const user = (process.env.THREADS_USER_ID || '').trim()
    const threadsToken = user ? await getThreadsAccessToken() : null
    const keys: Keys = {
      ig: await getIgAccessToken(),
      threads: threadsToken ? { user, token: threadsToken } : null,
    }
    const before = await cacheGetManyResult<unknown>(days.map(REACH_KEY))
    // Writing over what could not be read would lose the numbers Meta no longer gives.
    if (!before.hit && before.error) return 0
    const followers = new Map(
      (await readThreadsAccountSnapshots(POST_DAYS, now)).map((s) => [s.date, s.followers])
    )
    const ask = asker(deadlineMs)
    let kept = 0
    for (const [ago, day] of days.entries()) {
      const old = readKept(before.data?.[ago], day)
      const fresh = await readDay(day, ago, keys, ask, now)
      fresh.threads.followers = followers.get(day) ?? null
      const row: Kept = {
        day,
        instagram: keep(fresh.instagram, old?.instagram),
        threads: keep(fresh.threads, old?.threads),
        labels: { ...old?.labels, ...fresh.labels },
        follows: larger(fresh.follows, old?.follows),
      }
      if (await cacheSet(REACH_KEY(day), row, TTL_SECONDS)) kept += 1
    }
    return kept
  } catch (error) {
    logger.warn('[social/reach] snapshot failed', {
      error: error instanceof Error ? error.name : 'unknown',
    })
    return 0
  }
}

/** Is there anything to show? The plan alone is nothing, and no posts is nothing. */
const hasNumber = ({ planned: _planned, posts, ...rest }: ReachNetworkDay): boolean =>
  Boolean(posts) || Object.values(rest).some((n) => n !== null)

/** The last `days` days for the admin page. null: nothing could be read. */
export async function readReach(days: number, now: Date = new Date()): Promise<ReachView | null> {
  const keys = recentSocialDayKeys(Math.max(LABEL_DAYS, Math.min(365, Math.floor(days))), now)
  const [found, today, topicRefused] = await Promise.all([
    cacheGetManyResult<unknown>(keys.map(REACH_KEY)),
    toonPlaces(socialDayKey(now), 'threads', now),
    readTopicRefused(),
  ])
  if (!found.hit || !found.data) return null
  const rows = keys.map((day, i) => readKept(found.data?.[i], day))
  const reached: ReachView['reached'] = {}
  for (const row of rows.slice(0, LABEL_DAYS)) {
    for (const [label, n] of Object.entries(row?.labels ?? {}) as [PostLabel, number][]) {
      reached[label] = (reached[label] ?? 0) + n
    }
  }
  return {
    days: rows
      .slice(0, days)
      .filter((row) => row !== null)
      .filter((row) => hasNumber(row.instagram) || hasNumber(row.threads))
      .map(({ day, instagram, threads }) => ({ day, instagram, threads })),
    threads: { planned: today.hours.length, limit: platformDailyLimit('threads') },
    topicRefused,
    reached,
  }
}
