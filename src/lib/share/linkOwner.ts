/**
 * Who made a shared link (/r/[token]) — server only.
 *
 * One key per link, next to the link and for the same time: `share:by:<member number>:<token>`.
 * The link itself never carries it, so whoever opens the link cannot see it. Account deletion reads
 * these notes to find the member's links. Links of visitors without an account have no note; they
 * end after their own 90 days.
 */
import { cacheDelMany, cacheSet } from '@/lib/cache/redis-cache'

const notePrefix = (ownerId: string) => `share:by:${ownerId}:`

/** The link and its view counter (names as in lib/tarot/shareLink). */
const linkKeys = (token: string) => [`tarot:share:${token}`, `share:views:${token}`]

/** Written before the link. false = not stored, then there must be no link either. */
export function noteLinkOwner(
  ownerId: string,
  token: string,
  ttlSeconds: number
): Promise<boolean> {
  return cacheSet(`${notePrefix(ownerId)}${token}`, 1, ttlSeconds)
}

/** Keys of every link that the given notes speak about. */
export function linkKeysFromNotes(ownerId: string, keys: string[]): string[] {
  const prefix = notePrefix(ownerId)
  return keys
    .filter((key) => key.startsWith(prefix))
    .flatMap((key) => linkKeys(key.slice(prefix.length)))
}

/** Removes one link together with its note. */
export function dropLink(token: string, ownerId: string): Promise<boolean> {
  return cacheDelMany([...linkKeys(token), `${notePrefix(ownerId)}${token}`])
}
