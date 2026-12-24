/**
 * What is still stored for member numbers that have no account any more. Read only: this module
 * counts and never changes anything. The answer holds numbers of rows and people, no member number,
 * no name, no address.
 *
 * null = this store did not answer, so nothing is known about it.
 */
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { isMissingTableError } from '@/lib/funnel/funnelEventStore'
import { logger } from '@/lib/logger'
import { membersWithPhotoFolder } from '@/lib/user/profilePhotoStore'

export type LeftCount = { rows: number; people: number } | null

/** Tables with a member number and no database relation: rows can stay behind here. */
export const UNTIED_TABLES = [
  'PageView',
  'FunnelEvent',
  'SharedResult',
  'SavedPerson',
  'BonusCreditPurchase',
] as const

/** Tables the database empties itself. Anything but 0 means the relation is missing there. */
export const TIED_TABLES = [
  'Account',
  'Session',
  'UserProfile',
  'UserSettings',
  'VisitStreak',
  'PushSubscription',
  'UserInteraction',
  'CounselorChatSession',
  'UserCredits',
  'CreditTransaction',
  'ReferralReward',
  'TarotReading',
  'YearReport',
] as const

type Table = (typeof UNTIED_TABLES)[number] | (typeof TIED_TABLES)[number]

export interface LeftMembersReport {
  /** Rows without an account, per table. */
  untied: Record<(typeof UNTIED_TABLES)[number], LeftCount>
  tied: Record<(typeof TIED_TABLES)[number], LeftCount>
  /** The credit rows among them: bought packs stay for the books, the rest does not have to. */
  credits: { bought: LeftCount; notBought: LeftCount; boughtStillOpen: LeftCount }
  /** Admin entries about people without an account that still name an e-mail. */
  adminEntriesWithMail: LeftCount
  /** Photo folders in our own store without an account. */
  photoFolders: number | null
  /** Members with an account whose picture lies in the earlier photo store (not reachable from here). */
  picturesInEarlierStore: number | null
}

const NO_ACCOUNT = Prisma.sql`t."userId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u.id = t."userId")`

async function ask<T>(what: string, run: () => Promise<T>, whenMissing: T): Promise<T | null> {
  try {
    return await run()
  } catch (err) {
    // A table that is not there holds nothing.
    if (isMissingTableError(err)) return whenMissing
    logger.error('[leftMembers] no answer', {
      what,
      code: (err as { code?: string } | null)?.code,
    })
    return null
  }
}

const NOTHING = { rows: 0, people: 0 }

function countRows(table: Table, extra: Prisma.Sql = Prisma.empty): Promise<LeftCount> {
  return ask(
    table,
    async () => {
      const [row] = await prisma.$queryRaw<{ rows: number; people: number }[]>(
        Prisma.sql`SELECT count(*)::int AS rows, count(DISTINCT t."userId")::int AS people
          FROM ${Prisma.raw(`"${table}"`)} t WHERE ${NO_ACCOUNT} ${extra}`
      )
      return { rows: Number(row?.rows ?? 0), people: Number(row?.people ?? 0) }
    },
    NOTHING
  )
}

async function countEach<T extends Table>(tables: readonly T[]): Promise<Record<T, LeftCount>> {
  const out = {} as Record<T, LeftCount>
  // One after the other: this is a rare look, not worth many connections at once.
  for (const table of tables) out[table] = await countRows(table)
  return out
}

/** Bought = with a Stripe payment, or marked as a purchase (same rule as lib/user/deleteAccount). */
const BOUGHT = Prisma.sql`(t."stripePaymentId" IS NOT NULL OR t."source" = 'purchase')`

async function countPhotoFolders(): Promise<number | null> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null
  return ask(
    'photos',
    async () => {
      const ids = await membersWithPhotoFolder()
      let known = 0
      for (let i = 0; i < ids.length; i += 500) {
        known += await prisma.user.count({ where: { id: { in: ids.slice(i, i + 500) } } })
      }
      return ids.length - known
    },
    0
  )
}

export async function countLeftMembers(): Promise<LeftMembersReport> {
  return {
    untied: await countEach(UNTIED_TABLES),
    tied: await countEach(TIED_TABLES),
    credits: {
      bought: await countRows('BonusCreditPurchase', Prisma.sql`AND ${BOUGHT}`),
      notBought: await countRows('BonusCreditPurchase', Prisma.sql`AND NOT ${BOUGHT}`),
      boughtStillOpen: await countRows(
        'BonusCreditPurchase',
        Prisma.sql`AND ${BOUGHT} AND NOT t."expired" AND t."remaining" > 0`
      ),
    },
    adminEntriesWithMail: await ask(
      'admin entries',
      async () => {
        const [row] = await prisma.$queryRaw<{ rows: number; people: number }[]>(
          Prisma.sql`SELECT count(*)::int AS rows, count(DISTINCT t."targetId")::int AS people
            FROM "AdminAuditLog" t
            WHERE t."targetType" = 'user' AND t."targetId" IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u.id = t."targetId")
              AND jsonb_typeof(t."metadata") = 'object'
              AND EXISTS (
                SELECT 1 FROM jsonb_object_keys(
                  CASE WHEN jsonb_typeof(t."metadata") = 'object' THEN t."metadata" ELSE '{}'::jsonb END
                ) k WHERE k ~* '^(target|user|customer|member)?email$'
              )`
        )
        return { rows: Number(row?.rows ?? 0), people: Number(row?.people ?? 0) }
      },
      NOTHING
    ),
    photoFolders: await countPhotoFolders(),
    picturesInEarlierStore: await ask(
      'earlier photo store',
      () =>
        prisma.user.count({
          where: {
            OR: [
              { image: { contains: '//firebasestorage.googleapis.com/' } },
              { image: { contains: '//storage.googleapis.com/' } },
            ],
          },
        }),
      0
    ),
  }
}
