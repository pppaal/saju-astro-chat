/**
 * 크레딧팩 환불의 Stripe 쪽 — me/refund-credit-pack 과 admin/refund-credit-pack 이 같이 쓴다.
 *
 * 금액은 계산하지 않는다. `amount` 를 보내지 않으면 Stripe 가 결제를 통째로, 손님이 낸 통화
 * 그대로 돌려준다. 카드 수수료는 빼지 않는다.
 *
 * 순서(라우트): claimBonusPurchaseForRefund → sendPackRefund → 'refused' 일 때만 rollback.
 *  - 답이 하나라도 애매했으면(연결 끊김 · 5xx · 처리 중) 그 뒤에 온 거절은 증거가 아니다. Stripe 의
 *    환불 목록을 보고, 그래도 모르면 'unknown'.
 *  - 'unknown' 에서는 크레딧을 돌려주지 않는다 — 환불이 나갔을 수 있다. 같은 팩으로 다시 부르면
 *    (resuming) 이어서 끝낸다.
 *  - 멱등키는 팩에 고정이다. Stripe 는 한 키에 준 답을 되풀이하므로, 5xx 로 끝난 키만 이번 시도의
 *    키로 바꾼다. 결제액을 넘는 환불은 Stripe 가 받지 않으니 돈은 한 번만 나간다.
 */

import type { Prisma } from '@prisma/client'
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

// 두 번 보내고 두 번 찾아봐도 한 요청 안에 끝나는 길이.
const SEND_TIMEOUT_MS = 15_000
const LOOK_TIMEOUT_MS = 8_000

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
 * Stripe 오류가 이 요청에 대해 말해 주는 것.
 *  - already: 결제가 이미 전부 환불돼 있다.
 *  - never: 환불할 수 없는 결제다.
 *  - refused: 요청을 읽고 거절했다.
 *  - turned-away: 읽기 전에 돌려보냈다(키 · 권한 · 너무 잦은 요청).
 *  - unclear: 환불이 나갔을 수도 있다. 같은 키로 다시 물어도 된다.
 *  - spent: 환불이 나갔을 수도 있고, 이 키로는 같은 답만 돌아온다.
 */
type Said = 'already' | 'never' | 'refused' | 'turned-away' | 'unclear' | 'spent'

function readError(err: unknown): Said {
  const { statusCode, code, rawType } = (err ?? {}) as {
    statusCode?: number
    code?: string
    rawType?: string
  }
  if (code === 'charge_already_refunded') return 'already'
  if (code === 'charge_not_refundable') return 'never'
  if (statusCode === 409 || code === 'idempotency_key_in_use' || code === 'lock_timeout') {
    return 'unclear'
  }
  if (rawType === 'idempotency_error' || (statusCode && statusCode >= 500)) return 'spent'
  if (!statusCode || statusCode < 400) return 'unclear'
  return [401, 403, 429].includes(statusCode) ? 'turned-away' : 'refused'
}

/** 이 결제에 이미 나간 환불. 우리가 이 팩으로 보낸 것만 보거나(ours), 아무 환불이나 본다. */
async function findRefund(
  stripe: Stripe,
  { purchaseId, paymentId }: PackRef,
  whose: 'ours' | 'any'
): Promise<Stripe.Refund | null> {
  const { data } = await stripe.refunds.list(
    { payment_intent: paymentId, limit: 20, expand: ['data.charge'] },
    { timeout: LOOK_TIMEOUT_MS, maxNetworkRetries: 1 }
  )
  return (
    data.find((r) => paidOut(r) && (whose === 'any' || r.metadata?.purchaseId === purchaseId)) ??
    null
  )
}

interface PackRefundOptions {
  /** 이번 시도가 팩을 잡은 시각(claim 이나 takeOver 가 준 값). */
  claimedAt: Date
  /** 앞선 시도가 끝났는지 모르는 팩을 이어서 끝낸다. */
  resuming?: boolean
}

async function send(
  stripe: Stripe,
  pack: PackRef,
  { claimedAt, resuming = false }: PackRefundOptions
): Promise<PackRefundOutcome> {
  const { purchaseId, paymentId } = pack
  // 돈이 이미 나갔을 수 있는 시도가 있었나.
  let doubt = resuming
  let idempotencyKey = `refund_pack_${purchaseId}`

  if (resuming) {
    const sent = await findRefund(stripe, pack, 'ours')
    if (sent) return done(sent)
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    let said: Said
    try {
      const refund = await stripe.refunds.create(
        {
          payment_intent: paymentId,
          reason: 'requested_by_customer',
          metadata: { type: 'credit_pack', purchaseId },
          expand: ['charge'],
        },
        // 같은 키에는 늘 같은 내용 — 누가 눌렀는지는 원장과 감사 로그에 남는다. 다시 보내는 건
        // 아래에서 답을 읽고 정한다.
        { idempotencyKey, maxNetworkRetries: 0, timeout: SEND_TIMEOUT_MS }
      )
      if (paidOut(refund)) return done(refund)
      said = 'never'
    } catch (err) {
      said = readError(err)
      logger.warn('[packRefund] Stripe did not confirm the refund', { purchaseId, said, err })
    }

    if (!doubt && (said === 'refused' || said === 'never')) return { status: 'refused' }
    if (!doubt && said === 'turned-away') {
      const sent = await findRefund(stripe, pack, 'ours').catch(() => null)
      return sent ? done(sent) : { status: 'refused' }
    }

    const sent = await findRefund(stripe, pack, said === 'already' ? 'any' : 'ours')
    if (sent) return done(sent)
    if (said === 'never') return { status: 'refused' }
    if (said !== 'unclear' && said !== 'spent') return { status: 'unknown' }

    doubt = true
    if (said === 'spent') idempotencyKey = `refund_pack_${purchaseId}_${claimedAt.getTime()}`
  }
  return { status: 'unknown' }
}

/** 결제 전액을 돌려준다. 던지지 않는다. */
export async function sendPackRefund(
  stripe: Stripe,
  pack: PackRef,
  options: PackRefundOptions
): Promise<PackRefundOutcome> {
  let err: unknown
  try {
    const outcome = await send(stripe, pack, options)
    if (outcome.status !== 'unknown') return outcome
  } catch (thrown) {
    err = thrown
  }
  logger.error('[packRefund] refund not confirmed — credits stay on hold', {
    purchaseId: pack.purchaseId,
    err,
  })
  return { status: 'unknown' }
}

/** 원장에 남은 환불. open = 크레딧은 거뒀는데 돈이 나갔는지 아직 모른다. */
export interface RefundClaim {
  state: 'open' | 'done'
  /** 거둔 크레딧. */
  credits: number
}

interface ClaimRow {
  id: string
  type: string
  amount: number
  sourceRef: string | null
  metadata: Prisma.JsonValue
}

const details = (metadata: Prisma.JsonValue): Prisma.JsonObject =>
  metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {}

/** 결제마다, 되돌리지 않은 마지막 회수 기록. */
async function standingRevokes(
  userId: string,
  paymentIds: string[]
): Promise<Map<string, ClaimRow>> {
  const standing = new Map<string, ClaimRow>()
  if (paymentIds.length === 0) return standing
  const rows: ClaimRow[] = await prisma.creditTransaction.findMany({
    where: {
      userId,
      sourceRef: { in: paymentIds },
      OR: [
        { type: 'REVOKE', reason: { in: ['self_refund', 'admin_refund', 'stripe_refund'] } },
        { type: 'GRANT', reason: { in: ['self_refund_rollback', 'admin_refund_rollback'] } },
      ],
    },
    select: { id: true, type: true, amount: true, sourceRef: true, metadata: true },
    orderBy: { createdAt: 'asc' },
  })
  // 회수와 되돌리기는 번갈아 온다 — 팩이 열려 있을 때만 거두고, 거둔 것만 되돌린다.
  for (const row of rows) {
    if (!row.sourceRef) continue
    if (row.type === 'REVOKE') standing.set(row.sourceRef, row)
    else standing.delete(row.sourceRef)
  }
  return standing
}

/** 결제별 환불 상태. 환불한 적이 없거나 되돌린 결제는 없다. */
export async function readRefundClaims(
  userId: string,
  paymentIds: string[]
): Promise<Map<string, RefundClaim>> {
  const claims = new Map<string, RefundClaim>()
  for (const [paymentId, row] of await standingRevokes(userId, paymentIds)) {
    claims.set(paymentId, {
      state: details(row.metadata).stripeRefund === 'open' ? 'open' : 'done',
      credits: Math.abs(row.amount),
    })
  }
  return claims
}

/** 돈이 나간 환불을 원장에서 끝낸다. 못 적으면 열린 채로 남고, 다시 누르면 같은 환불을 찾아 끝낸다. */
export async function closeRefundClaim(
  userId: string,
  paymentId: string,
  refundId: string
): Promise<void> {
  try {
    const row = (await standingRevokes(userId, [paymentId])).get(paymentId)
    if (!row) return
    await prisma.creditTransaction.update({
      where: { id: row.id },
      data: { metadata: { ...details(row.metadata), stripeRefund: refundId } },
    })
  } catch (err) {
    logger.warn('[packRefund] refund done, ledger mark missing', { paymentId, refundId, err })
  }
}
