import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAuthenticatedGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import {
  claimBonusPurchaseForRefund,
  rollbackBonusPurchaseRefundClaim,
  takeOverRefundClaim,
} from '@/lib/credits/creditService'
import { closeRefundClaim, readRefundClaims, sendPackRefund } from '@/lib/credits/packRefund'
import { creditExpiresAt } from '@/lib/config/creditValidity'
import { refereeBonusUsedSince, reverseReferralRewardOnRefund } from '@/lib/referral'
import { getStripeOrNull } from '@/lib/stripe/client'

export const dynamic = 'force-dynamic'

const REFUND_WINDOW_DAYS = 7

// 셀프서비스 환불 — 사용자가 자기 구매(미사용 + 7일 이내)만 직접 환불한다. 결제 전액을
// 손님이 낸 통화 그대로 돌려준다(packRefund.ts, 어드민 환불과 공유).
export const POST = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    if (!context.userId) {
      return apiError(ErrorCodes.UNAUTHORIZED, 'unauthorized')
    }

    const body = await req.json().catch(() => ({}))
    const purchaseId: string | undefined = body?.purchaseId?.trim()
    if (!purchaseId) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'purchaseId is required')
    }

    // 1) 사용자 본인 구매만 조회 (소유권 + 자격 검증). select 명시 — schema
    // 신규 컬럼 prod 미적용 환경에서 default SELECT 가 죽는 회귀 차단.
    const purchase = await prisma.bonusCreditPurchase.findFirst({
      where: { id: purchaseId, userId: context.userId },
      select: {
        id: true,
        userId: true,
        amount: true,
        remaining: true,
        expired: true,
        expiresAt: true,
        source: true,
        createdAt: true,
        stripePaymentId: true,
      },
    })
    if (!purchase) {
      return apiError(ErrorCodes.NOT_FOUND, 'purchase_not_found')
    }
    if (purchase.source !== 'purchase') {
      // 추천/프로모션/선물 크레딧은 환불 대상 아님
      return apiError(ErrorCodes.BAD_REQUEST, 'not_refundable_source')
    }
    if (!purchase.stripePaymentId) {
      // 레거시 데이터 — paymentId 없으면 셀프 환불 불가. 어드민 처리 안내.
      return apiError(ErrorCodes.BAD_REQUEST, 'legacy_purchase_contact_support')
    }
    const amount = purchase.amount
    const stripePaymentId = purchase.stripePaymentId

    // 앞선 환불이 크레딧은 거뒀는데 돈이 나갔는지 확인하지 못했으면, 이어서 끝낸다.
    const earlier = purchase.expired
      ? (await readRefundClaims(context.userId, [stripePaymentId])).get(stripePaymentId)
      : undefined
    const heldCredits = earlier?.state === 'open' ? earlier.credits : null
    const resuming = heldCredits !== null
    // 이번에 거두는(이어서 끝낼 때는 이미 거둔) 크레딧.
    const reclaimed = heldCredits ?? amount
    if (!resuming) {
      if (purchase.expired) {
        return apiError(ErrorCodes.BAD_REQUEST, 'already_refunded_or_expired')
      }
      if (purchase.remaining !== amount) {
        return apiError(
          ErrorCodes.BAD_REQUEST,
          `partially_used (used=${amount - purchase.remaining}/${amount})`
        )
      }
      const ageMs = Date.now() - purchase.createdAt.getTime()
      if (ageMs > REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
        return apiError(ErrorCodes.BAD_REQUEST, 'refund_window_expired')
      }
    }

    const stripe = getStripeOrNull()
    if (!stripe) {
      return apiError(ErrorCodes.INTERNAL_ERROR, 'stripe_not_configured')
    }

    // 2) 원자적 claim + 회수 — Stripe 환불 *전에* 수행한다. 위 자격검사는 읽은 시점의
    // 값이라, 조건부 updateMany 로 "아직 완전 미사용"일 때만 pack 을 만료 처리하고 같은
    // 트랜잭션에서 잔액을 회수한다. count!==1 이면 그 사이 누가 썼거나 이미 환불된 것 →
    // 현금 한 푼 안 움직이고 거부. claim/rollback 은 admin/refund-credit-pack 과 공유하는
    // 단일 출처(creditService).
    let claimedAt: Date
    if (resuming) {
      const mine = await takeOverRefundClaim(purchase.id, context.userId, purchase.expiresAt)
      if (!mine) return apiError(ErrorCodes.BAD_REQUEST, 'refund_in_progress')
      claimedAt = mine
    } else {
      // 이 구매로 받은 추천 보너스는 팩보다 먼저 끝나서 먼저 쓰인다. 쓰기 시작했으면 팩도
      // 쓴 것으로 본다.
      if (await refereeBonusUsedSince(context.userId, purchase.createdAt)) {
        return apiError(ErrorCodes.BAD_REQUEST, 'referral_bonus_used')
      }
      let claimed = false
      try {
        const res = await claimBonusPurchaseForRefund({
          purchaseId: purchase.id,
          ownerUserId: context.userId,
          amount,
          expectedRemaining: amount,
          reason: 'self_refund',
          initiatedBy: 'self',
          sourceRef: stripePaymentId,
          requireSourcePurchase: true,
        })
        claimed = res.claimed
        claimedAt = res.claimedAt
      } catch (err) {
        logger.error('[me/refund-credit-pack] claim+reclaim failed', { purchaseId, err })
        return apiError(ErrorCodes.INTERNAL_ERROR, 'refund_claim_failed')
      }
      if (!claimed) {
        // 그 사이 일부 사용됐거나 이미 환불됨 — 현금 미이동.
        return apiError(ErrorCodes.BAD_REQUEST, 'partially_used_or_already_refunded')
      }
    }

    // 3) Stripe 전액 환불. 거절이 확실하고 아직 이 요청의 claim 일 때만 되돌린다(pack 복원 +
    // 잔액 재지급). 모르면 크레딧은 거둔 채로 두고, 다시 오면 위에서 이어서 끝낸다.
    const outcome = await sendPackRefund(
      stripe,
      { purchaseId: purchase.id, paymentId: stripePaymentId },
      { claimedAt, resuming }
    )
    let undone = false
    if (outcome.status === 'refused') {
      try {
        undone = await rollbackBonusPurchaseRefundClaim({
          purchaseId: purchase.id,
          ownerUserId: context.userId,
          claimedAt,
          reclaimed,
          restoreRemaining: reclaimed,
          restoreExpiresAt: resuming
            ? creditExpiresAt('purchase', purchase.createdAt)
            : purchase.expiresAt,
          reason: 'self_refund_rollback',
          initiatedBy: 'self',
          sourceRef: stripePaymentId,
        })
      } catch (rollbackErr) {
        // 롤백까지 실패 — 현금은 환불 안 됐고 크레딧은 거둔 상태. 원장에는 열린 환불로 남아
        // 다시 누르면 이어진다.
        logger.error('[me/refund-credit-pack] CRITICAL: claim rollback failed', {
          purchaseId,
          userId: context.userId,
          amount,
          stripePaymentId,
          rollbackErr,
        })
      }
    }
    if (outcome.status !== 'refunded') {
      return undone
        ? apiError(ErrorCodes.INTERNAL_ERROR, 'stripe_refund_failed')
        : apiError(ErrorCodes.EXTERNAL_API_ERROR, 'refund_unconfirmed')
    }
    await closeRefundClaim(context.userId, stripePaymentId, outcome.refundId)

    // 추천 보상 역전 — 이 구매가 트리거한 first_purchase 추천 보상이 있으면
    // 추천인+피추천인 referral 크레딧을 회수한다(구매 환불 → 보상 회수, 파밍 차단).
    // anti-fraud 부가 작업이라 실패해도 (이미 완료된) 현금·크레딧 환불을 되돌리지
    // 않는다 — log 후 진행. reverse 함수는 멱등(completed→reversed).
    try {
      await reverseReferralRewardOnRefund(context.userId, stripePaymentId)
    } catch (err) {
      logger.error('[me/refund-credit-pack] referral reversal failed', { purchaseId, err })
    }

    logger.info('[me/refund-credit-pack] self-service refund success', {
      purchaseId,
      userId: context.userId,
      ...outcome.refunded,
      resuming,
    })

    return apiSuccess({
      success: true,
      // Stripe 가 말한 금액(통화의 가장 작은 단위)과 통화.
      refundAmount: outcome.shown.amount,
      currency: outcome.shown.currency,
      stripeRefundId: outcome.refundId,
      creditsRevoked: reclaimed,
      // 배포 전에 열어 둔 프로필 화면이 읽는 이름.
      refundedKrw: outcome.shown.amount,
      feeWithheld: 0,
    })
  },
  createAuthenticatedGuard({
    route: '/api/me/refund-credit-pack',
    // 어뷰징 방지 — 분당 5회 (정상 사용자는 한두 번이면 충분)
    limit: 5,
    windowSeconds: 60,
  })
)
