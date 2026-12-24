/**
 * Profile photos in our own store (Vercel Blob) — server only.
 *
 * Every photo a member uploads lies in the folder of that member, `profile-photos/<member number>/`,
 * so the folder is the complete list of today's and earlier photos. Nothing here ever deletes by
 * address: only files that the store itself lists in that folder, or one plain file name inside it.
 */
import { del, list } from '@vercel/blob'
import { logger } from '@/lib/logger'

const ROOT = 'profile-photos/'
const MEMBER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/
const FILE_NAME_RE = /^[A-Za-z0-9._-]+$/
const OWN_STORE_HOST = '.public.blob.vercel-storage.com'

/** `profile-photos/<member number>/` — with the slash, so that no longer number matches. */
export function photoFolder(userId: string): string {
  if (!MEMBER_ID_RE.test(userId)) throw new Error('unexpected member number')
  return `${ROOT}${userId}/`
}

export function isInOwnPhotoStore(address: string | null | undefined): boolean {
  if (!address) return false
  try {
    const url = new URL(address)
    return url.protocol === 'https:' && url.hostname.endsWith(OWN_STORE_HOST)
  } catch {
    return false
  }
}

/** Path of a photo in this member's own folder, null for every other address (Google, other people). */
export function ownPhotoPath(address: string | null | undefined, userId: string): string | null {
  if (!isInOwnPhotoStore(address)) return null
  const path = new URL(address as string).pathname.slice(1)
  const folder = photoFolder(userId)
  if (!path.startsWith(folder) || !FILE_NAME_RE.test(path.slice(folder.length))) return null
  return path
}

/** Deletes one photo by its path. Throws when the store does not answer. */
export async function deletePhoto(path: string): Promise<void> {
  await del(path)
}

/**
 * After a new picture was saved: the file it replaced goes. Never throws — a file that stays behind
 * goes with the folder when the account is deleted.
 */
export async function removeReplacedPhoto(
  previous: string | null,
  next: string | null,
  userId: string
): Promise<void> {
  const path = ownPhotoPath(previous, userId)
  if (!path || path === ownPhotoPath(next, userId)) return
  try {
    await deletePhoto(path)
  } catch (err) {
    logger.warn('[profilePhotoStore] replaced photo not removed', {
      reason: err instanceof Error ? err.message : 'unknown',
    })
  }
}

/** Deletes everything in the member's folder and returns how many files. Throws on failure. */
export async function deleteAllPhotos(userId: string, abortSignal?: AbortSignal): Promise<number> {
  const prefix = photoFolder(userId)
  const paths: string[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix, cursor, limit: 1000, abortSignal })
    paths.push(...page.blobs.map((b) => b.pathname).filter((p) => p.startsWith(prefix)))
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  for (let i = 0; i < paths.length; i += 100) {
    await del(paths.slice(i, i + 100), { abortSignal })
  }
  return paths.length
}

/** Numbers of all members that have a photo folder (for counting only). */
export async function membersWithPhotoFolder(): Promise<string[]> {
  const ids: string[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix: ROOT, mode: 'folded', cursor, limit: 1000 })
    ids.push(...page.folders.map((f) => f.slice(ROOT.length).replace(/\/$/, '')))
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  return ids.filter(Boolean)
}
