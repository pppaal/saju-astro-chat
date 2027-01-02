// "Somebody paid and got no credits", for the top of a plan. Reads only, with the same rule as the admin page
// 결제·웹훅 (src/app/api/admin/webhook-events/route.ts): a payment event that has failed for over an hour and for which
// no credits came later. Only payments that can be looked up are counted, so a repaired old one raises no alarm.
import { CHECKOUT_EVENT_TYPES, PAID_NO_CREDIT_AFTER_MS } from '@/lib/admin/stripeEvents'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { readCheckoutRefs } from '@/lib/stripe/eventRefs'

/** null: not read, so nothing is said. */
export async function countPaidWithoutCredits(since: Date, now: Date): Promise<number | null> {
  try {
    const failed = await prisma.stripeEventLog.findMany({
      where: {
        processedAt: { gte: since, lt: new Date(now.getTime() - PAID_NO_CREDIT_AFTER_MS) },
        success: false,
        type: { in: [...CHECKOUT_EVENT_TYPES] },
      },
      select: { metadata: true },
    })
    const payments = failed
      .map((event) => readCheckoutRefs(event.metadata))
      .filter((refs) => refs.paymentIntentId || refs.sessionId)
    if (payments.length === 0) return 0

    const ids = payments.flatMap((refs) => refs.paymentIntentId ?? [])
    const [bought, repaired] = await Promise.all([
      prisma.bonusCreditPurchase.findMany({
        where: { stripePaymentId: { in: ids } },
        select: { stripePaymentId: true },
      }),
      prisma.adminAuditLog.findMany({
        where: { action: 'reconcile_purchase', success: true, createdAt: { gte: since } },
        select: { targetId: true, metadata: true },
      }),
    ])
    const settled = new Set([
      ...bought.map((one) => one.stripePaymentId),
      ...repaired.flatMap((one) => [one.targetId, readCheckoutRefs(one.metadata).sessionId]),
    ])
    const open = payments.filter(
      ({ paymentIntentId, sessionId }) =>
        !(paymentIntentId && settled.has(paymentIntentId)) && !(sessionId && settled.has(sessionId))
    )
    // One payment can fail more than once.
    return new Set(open.map((refs) => refs.paymentIntentId ?? refs.sessionId)).size
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code
    logger.warn('[sales] not read', {
      part: 'paid without credits',
      code: typeof code === 'string' ? code : undefined,
    })
    return null
  }
}

/** Stands before everything the AI says. */
export function paidWithoutCreditsText(count: number | null): string {
  return count
    ? `돈을 냈는데 크레딧을 못 받은 결제가 ${count}건 있을 수 있어요. ‘결제·웹훅’ 화면을 먼저 봐 주세요. `
    : ''
}
