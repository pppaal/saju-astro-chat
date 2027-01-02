// src/lib/social/igVersion.ts
//
// The one place that says which version of the Instagram API we ask: posts (publish/instagram.ts), numbers
// (insights.ts, reach/numbers.ts) and comments (replies/igComments.ts). v21.0 ends on 21 January 2027.
//
//   IG_GRAPH_VERSION   env, e.g. v22.0: sets it back without a change of the code

import { cacheGet, cacheSet } from '@/lib/cache/redis-cache'

export const IG_GRAPH_VERSION = 'v27.0'

export function igGraphVersion(): string {
  const v = (process.env.IG_GRAPH_VERSION || '').trim()
  return /^v\d{1,3}\.\d$/.test(v) ? v : IG_GRAPH_VERSION
}

export const igGraph = (version: string = igGraphVersion()): string =>
  `https://graph.instagram.com/${version}`

/** The last moment of v21.0. */
const V21_ENDS = Date.UTC(2027, 0, 21)

/**
 * The version a post is tried with once more when Instagram clearly refused to take its picture, so nothing is public
 * yet. null: that is the version we use anyway.
 */
export function olderIgVersion(now: Date): string | null {
  const older = now.getTime() < V21_ENDS ? 'v21.0' : 'v22.0'
  return older === igGraphVersion() ? null : older
}

const OLDER_KEY = 'social:ig:older-version'
const OLDER_TTL_SECONDS = 2 * 86_400

/** A post only went out with the older version: for the alarm of the publish job (toon/pipeline/alert.ts). */
export async function noteOlderIgVersion(version: string, now: Date): Promise<void> {
  await cacheSet(OLDER_KEY, { version, at: now.toISOString() }, OLDER_TTL_SECONDS)
}

/** null: not in the last two days, or not known. */
export async function readOlderIgVersion(): Promise<{ version: string; at: string } | null> {
  const kept = await cacheGet<{ version?: unknown; at?: unknown }>(OLDER_KEY)
  return typeof kept?.version === 'string' && typeof kept.at === 'string'
    ? { version: kept.version, at: kept.at }
    : null
}
