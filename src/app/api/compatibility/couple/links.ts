/**
 * Couple links: a finished report behind /r/[token], or an invite behind ?invite=[token]. Both lie in
 * the same store as every other shared link and can be taken back by whoever made them.
 */
import { createHash, randomBytes } from 'crypto'
import { cacheDel, cacheSet } from '@/lib/cache/redis-cache'
import type {
  CoupleInvitePayload,
  CoupleInviteView,
  CouplePersonInput,
  CoupleSharePayload,
} from '@/lib/compatibility/coupleReport/types'
import { isUnder18 } from '@/lib/compatibility/minors'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import {
  isCompatShare,
  newToken,
  readLinkNow,
  SHARE_TTL_SECONDS,
  shareKey,
  viewsKey,
  type CompatInviter,
  type ShareLinkPayload,
} from '@/lib/tarot/shareLink'
import { personSchema } from './request'

export type NewLink = Omit<CoupleSharePayload, 'undoHash'> | Omit<CoupleInvitePayload, 'undoHash'>

const hashOf = (undo: string) => createHash('sha256').update(undo).digest('hex')

/** Null when the store did not take it. `undo` is only ever given to the browser that asked. */
export async function saveLink(link: NewLink): Promise<{ token: string; undo: string } | null> {
  const token = newToken()
  const undo = randomBytes(18).toString('base64url')
  const kept = await cacheSet(
    shareKey(token),
    { ...link, undoHash: hashOf(undo) },
    SHARE_TTL_SECONDS
  )
  return kept ? { token, undo } : null
}

/**
 * The same report again, now with its dates, behind the same address. False when the link is gone,
 * is something else, or was made by another browser: a deleted link never comes back this way.
 */
export async function renewReport(
  { token, undo }: { token: string; undo: string },
  report: Omit<CoupleSharePayload, 'undoHash'>
): Promise<boolean> {
  const link = await readLinkNow(token)
  if (link?.kind !== 'couple' || !timingSafeCompare(hashOf(undo), link.undoHash)) return false
  return cacheSet(shareKey(token), { ...report, undoHash: link.undoHash }, SHARE_TTL_SECONDS)
}

/**
 * True when the link is gone afterwards, also when it was gone before. A wrong `undo` and a link of
 * another kind stay as they are.
 */
export async function deleteLink(token: string, undo: string): Promise<boolean> {
  const link = await readLinkNow(token)
  if (!link) return true
  if (link.kind !== 'couple' && link.kind !== 'couple-invite') return false
  if (!timingSafeCompare(hashOf(undo), link.undoHash)) return false
  const [gone] = await Promise.all([cacheDel(shareKey(token)), cacheDel(viewsKey(token))])
  return gone
}

/** The one who made the link. Only for the server: a browser gets no more than CoupleInviteView. */
export interface Inviter {
  person: CouplePersonInput
  /** Null for an old link, which did not say what the two are. */
  kind: NonNullable<CoupleInviteView['invite']>['kind']
}

/** Null when the link is gone, is something else, or belongs to somebody who is under 18 today. */
export async function readInviter(token: string, now: Date): Promise<Inviter | null> {
  const link = await readLinkNow(token)
  const inviter =
    link?.kind === 'couple-invite'
      ? { person: link.person, kind: link.relation }
      : fromOldLink(link as ShareLinkPayload | null)
  return inviter && !isUnder18(inviter.person.birthDate, { now }) ? inviter : null
}

/** Invites from before this report, open for up to 90 days. They wrote "A" for somebody nameless. */
function fromOldLink(link: ShareLinkPayload | null): Inviter | null {
  const old: Partial<CompatInviter> | undefined =
    link && isCompatShare(link) ? link.inviter : undefined
  if (!old) return null
  const hasPlace = old.city && old.lat != null && old.lon != null && old.tz
  const { success, data } = personSchema.safeParse({
    name: old.name === 'A' ? null : old.name,
    birthDate: old.birthDate,
    birthTime: old.timeUnknown ? null : old.birthTime || null,
    place: hasPlace
      ? { label: old.city, latitude: old.lat, longitude: old.lon, timeZone: old.tz }
      : null,
  })
  return success ? { person: data, kind: null } : null
}
