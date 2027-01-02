// Paid answers that went wrong. Reads only, and only numbers leave this file.
import { Prisma } from '@prisma/client'
import { findOrphanedCharges } from '@/lib/credits/reconcileActivity'
import { inSpansSql, num, type SalesDb } from './count'
import { PRODUCT_OF_CHARGE } from './products'
import type { Span } from './types'

/** More charges than this cannot be looked through in one go, and then the number is not known. */
const CHARGES_AT_MOST = 5_000
/** An answer that is still being written is not missing. */
const SETTLED_MS = 60 * 60 * 1000

/**
 * Answers that failed and were given back. One refund can be several rows, one per pack and written one after the
 * other, so rows of one person and one product within five seconds are one answer.
 */
export async function readFailedAnswers(
  db: SalesDb,
  span: Span,
  adminIds: readonly string[]
): Promise<number> {
  const at = Prisma.sql`t."createdAt"`
  const [row] = await db.$queryRaw<{ failed: unknown }[]>(Prisma.sql`
    SELECT COUNT(*) FILTER (WHERE "before" IS NULL OR "at" - "before" > interval '5 seconds') AS "failed"
    FROM (
      SELECT ${at} AS "at", lag(${at}) OVER (
               PARTITION BY t."userId", t."metadata"->>'apiRoute' ORDER BY ${at}
             ) AS "before"
      FROM "CreditTransaction" t
      WHERE t."type" = 'REFUND' AND ${inSpansSql([span], at)}
        AND regexp_replace(t."metadata"->>'apiRoute', '^/?(api/)?', '') = ANY(${Object.keys(PRODUCT_OF_CHARGE)}::text[])
        AND t."userId" <> ALL(${[...adminIds]}::text[])
    ) AS "refunds"`)
  return num(row?.failed)
}

/** Answers that were paid for, are not there and were not given back. */
export async function readMissingAnswers(
  span: Span,
  adminIds: readonly string[],
  now: Date
): Promise<number> {
  const settled = now.getTime() - SETTLED_MS
  const { scanned, orphaned } = await findOrphanedCharges({
    since: new Date(span.from),
    // The last moment belongs to the next day.
    until: new Date(Math.min(Date.parse(span.to) - 1, settled)),
    limit: CHARGES_AT_MOST,
  })
  if (scanned >= CHARGES_AT_MOST) throw new Error('too many')
  return orphaned.filter((charge) => !adminIds.includes(charge.userId)).length
}
