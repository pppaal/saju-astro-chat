// src/lib/credits/lotValidity.ts
// Which credit lots can be used right now. Every query that spends, counts, restores or ends lots
// takes its filter from here, so they cannot disagree.
//
// A bought pack (a lot with a Stripe payment) is usable for PURCHASED_CREDIT_VALIDITY_MONTHS from
// its purchase, whatever end date its row carries. Rows written before that rule carry an earlier date; the nightly job
// writes the full date into them (writeFullEndOfBoughtPacks), and until then the filters below
// already treat them as usable.
//
// `expired = true` always wins: it marks packs that ended and packs that were refunded, and
// nothing here ever takes it away.
import { prisma } from '@/lib/db/prisma'
import { PURCHASED_CREDIT_VALIDITY_MONTHS, addCalendarMonths } from '@/lib/config/creditValidity'
import type { Prisma } from '@prisma/client'

/** Packs bought after this moment are still inside their full time. */
export function boughtPackCutoff(now: Date): Date {
  return addCalendarMonths(now, -PURCHASED_CREDIT_VALIDITY_MONTHS)
}

/** Lots that can be used at `now`. Add the owner and `remaining` yourself. */
export function liveLotWhere(now: Date) {
  return {
    expired: false,
    OR: [
      { expiresAt: { gt: now } },
      { stripePaymentId: { not: null }, createdAt: { gt: boughtPackCutoff(now) } },
    ],
  } satisfies Prisma.BonusCreditPurchaseWhereInput
}

/** Lots whose time is over at `now` and that are not marked yet: the opposite of liveLotWhere. */
export function endedLotWhere(now: Date) {
  return {
    expired: false,
    expiresAt: { lte: now },
    OR: [{ stripePaymentId: null }, { createdAt: { lte: boughtPackCutoff(now) } }],
  } satisfies Prisma.BonusCreditPurchaseWhereInput
}

/**
 * Writes the full end date into bought packs that still carry an earlier one. One statement that
 * only ever moves a date later: running it twice, during a purchase or during a refund changes
 * nothing more. Packs marked `expired` are left alone. The one-day margin skips rows whose date is
 * already right to the second.
 *
 * `endedEarly` counts bought packs that were marked as ended, with credits left, less than the
 * full time after their purchase. They are only counted.
 */
export async function writeFullEndOfBoughtPacks(
  now: Date = new Date()
): Promise<{ extended: number; endedEarly: number }> {
  const extended = await prisma.$executeRaw`
    UPDATE "BonusCreditPurchase"
    SET "expiresAt" = "createdAt" + make_interval(months => ${PURCHASED_CREDIT_VALIDITY_MONTHS}::int)
    WHERE "stripePaymentId" IS NOT NULL
      AND "expired" = false
      AND "expiresAt" < "createdAt"
        + make_interval(months => ${PURCHASED_CREDIT_VALIDITY_MONTHS}::int) - interval '1 day'
  `
  const endedEarly = await prisma.bonusCreditPurchase.count({
    where: {
      stripePaymentId: { not: null },
      expired: true,
      remaining: { gt: 0 },
      createdAt: { gt: boughtPackCutoff(now) },
    },
  })
  return { extended, endedEarly }
}
