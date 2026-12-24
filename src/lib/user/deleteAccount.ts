/**
 * Deleting an account — what goes, what stays, and in which order. Server only.
 *
 * GOES with the member row (ON DELETE CASCADE): profile, settings, sign-in links, chats, tarot
 * readings, year reports, credits and their ledger, notice subscriptions, streak (OWN_TABLES, looked
 * at once more afterwards).
 * GOES here, because no database relation leads to it: saved people, photos, visits and steps with
 * the member number, saved results that were shared (/shared), links the member shared (/r),
 * short-lived copies in Redis, request locks, credit rows that were not bought.
 * STAYS: rows of bought packs (number, dates, credits, Stripe payment number) for the books — closed
 * while credits are left, so nothing can be spent; the entry of an admin action, without the member's
 * e-mail; a friend's referral reward. The number in them leads to nobody.
 * RUNS OUT BY ITSELF: calculations stored for a birthday (Redis, NatalContextCache,
 * CalendarBuildCache; lib/db/dataRetention). They carry no name, e-mail or member number, and
 * everybody with the same birthday shares them. The words for the member name them (`copies`).
 *
 * Order: everything outside the member row first, the member row last. When a store does not answer,
 * the member row is untouched and the same button works again; what went before stays gone. Every
 * step may run twice.
 * tests/lib/user/deleteAccount.schema.test.ts fails when a new table with a member number is missing here.
 */
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { cacheDelMany, cacheKeysHolding } from '@/lib/cache/redis-cache'
import { isMissingTableError } from '@/lib/funnel/funnelEventStore'
import { logger } from '@/lib/logger'
import { linkKeysFromNotes } from '@/lib/share/linkOwner'
import { isInOwnPhotoStore } from './ownPhotoAddress'
import { deleteAllPhotos } from './profilePhotoStore'

/**
 * Per store: long enough for a large store. Three first looks, the transaction and the last look
 * (all stores at once) stay below the route's maxDuration (120 s).
 */
const FIRST_LOOK_MS = 25_000
const LAST_LOOK_MS = 10_000
const ROWS_MS = 15_000

/** A store outside the member row did not answer; the account is still there. */
export class StoreAwayError extends Error {
  constructor(public readonly store: 'photos' | 'copies' | 'rows') {
    super(`store away: ${store}`)
    this.name = 'StoreAwayError'
  }
}

async function within<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const abort = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('timeout'))
      abort.abort()
    }, ms)
  })
  try {
    return await Promise.race([run(abort.signal), limit])
  } finally {
    clearTimeout(timer)
  }
}

/** Redis: every key that carries the member number, and the links those notes speak about. */
async function removeCopies(userId: string): Promise<number> {
  const keys = await cacheKeysHolding(userId)
  if (!keys) throw new Error('scan failed')
  // Links first: while a link is left, its note is left too, and the next try finds it.
  const links = linkKeysFromNotes(userId, keys)
  if (!(await cacheDelMany(links)) || !(await cacheDelMany(keys))) throw new Error('delete failed')
  return keys.length + links.length
}

async function removePhotos(
  userId: string,
  currentImage: string | null,
  signal: AbortSignal
): Promise<number> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    if (isInOwnPhotoStore(currentImage)) throw new Error('photo store not set up')
    return 0
  }
  return deleteAllPhotos(userId, signal)
}

const VISIT_TABLES = ['pageView', 'funnelEvent'] as const

/** Tables of the member that go with the member row. */
export const OWN_TABLES = [
  'account',
  'session',
  'userProfile',
  'userSettings',
  'visitStreak',
  'pushSubscription',
  'userInteraction',
  'savedPerson',
  'counselorChatSession',
  'userCredits',
  'creditTransaction',
  'referralReward',
  'tarotReading',
  'yearReport',
] as const

type OwnedRows = {
  deleteMany: (args: { where: { userId: string } }) => PromiseLike<{ count: number }>
}

/** Rows with this member number. A table that is not there holds nothing. */
async function removeOwned(
  tables: readonly ((typeof VISIT_TABLES | typeof OWN_TABLES)[number] | 'sharedResult')[],
  userId: string
): Promise<number> {
  let removed = 0
  for (const table of tables) {
    try {
      const { count } = await (prisma[table] as unknown as OwnedRows).deleteMany({
        where: { userId },
      })
      removed += count
    } catch (err) {
      if (!isMissingTableError(err)) throw err
    }
  }
  return removed
}

/** Admin entries stay, but not the e-mail of the member inside them. */
const MAIL_FIELD = /^(target|user|customer|member)?email$/i

async function entriesWithoutMail(userId: string) {
  try {
    const entries = await prisma.adminAuditLog.findMany({
      where: { targetId: userId },
      select: { id: true, metadata: true },
    })
    return entries.flatMap(({ id, metadata }) => {
      if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return []
      const all = Object.entries(metadata)
      const kept = all.filter(([field]) => !MAIL_FIELD.test(field))
      return kept.length === all.length
        ? []
        : [{ id, metadata: Object.fromEntries(kept) as Prisma.InputJsonObject }]
    })
  } catch (err) {
    if (isMissingTableError(err)) return []
    throw err
  }
}

/** Asked before the transaction: a missing table inside it would undo everything else. */
async function exists(look: PromiseLike<unknown>): Promise<boolean> {
  try {
    await look
    return true
  } catch (err) {
    if (isMissingTableError(err)) return false
    throw err
  }
}

/** The member row and everything that must change in the same moment. false = there was no row. */
async function removeRows(userId: string): Promise<boolean> {
  const entries = await entriesWithoutMail(userId)
  const where = { userId }
  const people = await exists(prisma.savedPerson.count({ where }))
  const shared = await exists(prisma.sharedResult.count({ where }))
  const locks = await exists(
    prisma.requestIdempotencyLog.findFirst({
      select: { scopedKey: true },
      orderBy: { scopedKey: 'asc' },
    })
  )
  return prisma.$transaction(
    async (tx) => {
      if (people) await tx.savedPerson.deleteMany({ where })
      if (shared) await tx.sharedResult.deleteMany({ where })
      if (locks) {
        await tx.requestIdempotencyLog.deleteMany({ where: { scopedKey: { contains: userId } } })
      }
      await tx.bonusCreditPurchase.deleteMany({
        where: { userId, stripePaymentId: null, NOT: { source: 'purchase' } },
      })
      // A used-up pack holds nothing to spend and stays as it is: a refund that is made at Stripe
      // later still finds it open and takes back the friend's reward (webhook).
      await tx.bonusCreditPurchase.updateMany({
        where: { userId, remaining: { gt: 0 } },
        data: { expired: true },
      })
      for (const { id, metadata } of entries) {
        await tx.adminAuditLog.update({ where: { id }, data: { metadata } })
      }
      // deleteMany: a second press at the same moment finds no row and still ends well.
      const { count } = await tx.user.deleteMany({ where: { id: userId } })
      return count > 0
    },
    { timeout: ROWS_MS }
  )
}

/**
 * Deletes the account. Throws StoreAwayError or a database error before anything of the member row is
 * gone; returns only after the member row is gone. Safe to call again for a number without an account.
 */
export async function deleteAccount(userId: string, currentImage: string | null): Promise<void> {
  const removed = { copies: 0, photos: 0, rows: 0 }
  const steps = [
    ['copies', () => removeCopies(userId)],
    ['photos', (signal: AbortSignal) => removePhotos(userId, currentImage, signal)],
    ['rows', () => removeOwned(VISIT_TABLES, userId)],
  ] as const
  /** Runs one store; false when it did not answer. */
  const clear = async (
    [store, run]: readonly [keyof typeof removed, (signal: AbortSignal) => Promise<number>],
    ms: number
  ): Promise<boolean> => {
    try {
      const count = await within(ms, run)
      removed[store] += count
      return true
    } catch (err) {
      logger.error('[deleteAccount] store did not answer', {
        store,
        reason: err instanceof Error ? err.message : 'unknown',
      })
      return false
    }
  }

  for (const step of steps) {
    if (!(await clear(step, FIRST_LOOK_MS))) throw new StoreAwayError(step[0])
  }
  const wasThere = await removeRows(userId)

  // Once more for what arrived in between: an upload, a visit, the copy of an answer. The account is
  // gone now, so a store that is away here does not turn the answer into a failure; it stands in the
  // log and in the count at /api/admin/left-members. What is stored later is taken back by the
  // writers themselves (memberExists).
  await Promise.all([
    ...steps.map((step) => clear(step, LAST_LOOK_MS)),
    clear(['rows', () => removeOwned([...OWN_TABLES, 'sharedResult'], userId)], LAST_LOOK_MS),
  ])
  logger.info('[deleteAccount] done', { wasThere, ...removed })
}
