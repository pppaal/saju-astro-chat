/**
 * 크레딧팩 환불의 Stripe 쪽 — me/refund-credit-pack 과 admin/refund-credit-pack 이 같이 쓴다.
 *
 * 금액은 계산하지 않는다. `amount` 를 보내지 않으면 Stripe 가 결제를 통째로, 손님이 낸 통화
 * 그대로 돌려준다. 카드 수수료는 빼지 않는다.
 *
 * 순서(라우트): claimBonusPurchaseForRefund → sendPackRefund → 'refused' 일 때만 rollback.
 * 답이 애매하면(연결 끊김 · 5xx · 처리 중) Stripe 에서 환불을 찾아보고, 그래도 모르면 'unknown' 이다.
 * 'unknown' 에서는 크레딧을 돌려주지 않는다 — 환불이 나갔을 수 있다. 같은 팩으로 다시 부르면
 * (lookFirst) 이어서 끝낸다. 멱등키가 팩에 고정돼 있어 돈은 한 번만 나간다.
 */

import type Stripe from 'stripe'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'

interface PackRef {
  purchaseId: string
  paymentId: string
}

interface StripeMoney {
  /** 통화의 가장 작은 단위. */
  amount: number
  currency: string
}

interface PackRefundDone {
  status: 'refunded'
  refundId: string
  /** 이번 환불. 결제와 같은 통화. */
  refunded: StripeMoney
  /** 원래 결제. */
  charged: StripeMoney
  /** 손님에게 보여 줄 금액 — 자기 나라 돈으로 냈으면 그 통화. */
  shown: StripeMoney
}

export type PackRefundOutcome = PackRefundDone | { status: 'refused' } | { status: 'unknown' }

const paidOut = (refund: Stripe.Refund) =>
  refund.status !== 'failed' && refund.status !== 'canceled'

function done(refund: Stripe.Refund): PackRefundDone {
  const refunded = { amount: refund.amount, currency: refund.currency }
  const charge = refund.charge
  const own = refund.presentment_details
  return {
    status: 'refunded',
    refundId: refund.id,
    refunded,
    charged:
      charge && typeof charge === 'object'
        ? { amount: charge.amount, currency: charge.currency }
        : refunded,
    shown: own ? { amount: own.presentment_amount, currency: own.presentment_currency } : refunded,
  }
}

/**
 * Stripe 오류가 돈에 대해 말해 주는 것.
 *  - refused: 이 요청으로 돈이 움직이지 않은 게 확실하다.
 *  - already: 결제가 이미 전부 환불돼 있다.
 *  - other-request: 같은 키가 다른 내용으로 이미 쓰였다. 이 요청은 실행되지 않았다.
 *  - unclear: 환불이 나갔을 수도 있다.
 */
function readError(err: unknown): 'refused' | 'already' | 'other-request' | 'unclear' {
  const { statusCode, code, rawType } = (err ?? {}) as {
    statusCode?: number
    code?: string
    rawType?: string
  }
  if (code === 'charge_already_refunded') return 'already'
  if (rawType === 'idempotency_error') return 'other-request'
  if (!statusCode || statusCode >= 500 || statusCode < 400) return 'unclear'
  if (statusCode === 409 || code === 'lock_timeout') return 'unclear'
  return 'refused'
}

/** 이 결제에 이미 나간 환불. 우리가 이 팩으로 보낸 것만 보거나(ours), 아무 환불이나 본다. */
async function findRefund(
  stripe: Stripe,
  { purchaseId, paymentId }: PackRef,
  whose: 'ours' | 'any'
): Promise<Stripe.Refund | null> {
  const { data } = await stripe.refunds.list({
    payment_intent: paymentId,
    limit: 20,
    expand: ['data.charge'],
  })
  return (
    data.find((r) => paidOut(r) && (whose === 'any' || r.metadata?.purchaseId === purchaseId)) ??
    null
  )
}

async function send(stripe: Stripe, pack: PackRef, lookFirst: boolean): Promise<PackRefundOutcome> {
  const { purchaseId, paymentId } = pack
  const create = async (): Promise<PackRefundOutcome> => {
    const refund = await stripe.refunds.create(
      {
        payment_intent: paymentId,
        reason: 'requested_by_customer',
        metadata: { type: 'credit_pack', purchaseId },
        expand: ['charge'],
      },
      // 같은 키에는 늘 같은 내용 — 누가 눌렀는지는 원장과 감사 로그에 남는다.
      { idempotencyKey: `refund_pack_${purchaseId}` }
    )
    return paidOut(refund) ? done(refund) : { status: 'refused' }
  }

  if (lookFirst) {
    const sent = await findRefund(stripe, pack, 'ours')
    if (sent) return done(sent)
  }

  try {
    return await create()
  } catch (err) {
    const said = readError(err)
    logger.warn('[packRefund] Stripe did not confirm the refund', { purchaseId, said, err })
    if (said === 'refused') return { status: 'refused' }

    const sent = await findRefund(stripe, pack, said === 'already' ? 'any' : 'ours')
    if (sent) return done(sent)
    if (said === 'other-request') return { status: 'refused' }
    if (said === 'already') throw err
  }
  return create()
}

/**
 * 결제 전액을 돌려준다. `lookFirst` 는 앞선 시도가 끝났는지 모를 때 — 먼저 찾아보고,
 * 이때는 'refused' 로 답하지 않는다(거둔 크레딧을 되돌리는 건 처음 시도한 요청만 한다).
 */
export async function sendPackRefund(
  stripe: Stripe,
  pack: PackRef,
  { lookFirst = false }: { lookFirst?: boolean } = {}
): Promise<PackRefundOutcome> {
  let outcome: PackRefundOutcome
  let err: unknown
  try {
    outcome = await send(stripe, pack, lookFirst)
  } catch (thrown) {
    err = thrown
    outcome = readError(thrown) === 'refused' ? { status: 'refused' } : { status: 'unknown' }
  }
  if (outcome.status === 'refunded' || (outcome.status === 'refused' && !lookFirst)) return outcome

  logger.error('[packRefund] refund not confirmed — credits stay on hold', {
    purchaseId: pack.purchaseId,
    err,
  })
  return { status: 'unknown' }
}

/**
 * 크레딧은 거뒀는데 되돌리지도 않은 환불이면 거둔 크레딧 수, 아니면 null.
 * 끝난 환불도 여기 걸린다 — 돈이 나갔는지는 sendPackRefund(lookFirst) 가 Stripe 에서 본다.
 */
export async function findOpenRefundClaim(
  userId: string,
  paymentId: string
): Promise<number | null> {
  const rows = await prisma.creditTransaction.findMany({
    where: {
      userId,
      sourceRef: paymentId,
      OR: [
        { type: 'REVOKE', reason: { in: ['self_refund', 'admin_refund'] } },
        { type: 'GRANT', reason: { in: ['self_refund_rollback', 'admin_refund_rollback'] } },
      ],
    },
    select: { type: true, amount: true },
  })
  const taken = rows.filter((r) => r.type === 'REVOKE').length
  const givenBack = rows.length - taken
  if (taken <= givenBack) return null
  return Math.abs(rows.reduce((sum, r) => sum + r.amount, 0))
}
