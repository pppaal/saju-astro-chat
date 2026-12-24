import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { logAdminAction } from '@/lib/auth/adminAudit'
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

interface RefundResult {
  success: boolean
  /** 이번 환불과 원래 결제 — 결제 통화의 가장 작은 단위. */
  refundAmount: number
  originalAmount: number
  /** 결제 통화(소문자 ISO). */
  currency: string
  stripeRefundId: string
  creditsRevoked: number
  alreadyUsedCredits: number
}

// 결제 전액을 결제 통화 그대로 돌려주고 남은 크레딧을 거둔다. 기본은 완전 미사용 + 7일
// 이내. force 는 두 조건을 건너뛴다 — 이미 쓴 만큼 깎지 않고 전액을 돌려준다.
export const POST = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    const adminUserId = context.userId!
    const body = await req.json().catch(() => ({}))
    const stripePaymentId: string | undefined = body?.stripePaymentId?.trim()
    const force: boolean = body?.force === true

    if (!stripePaymentId) {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'stripePaymentId is required')
    }

    const stripe = getStripeOrNull()
    if (!stripe) {
      return apiError(ErrorCodes.INTERNAL_ERROR, 'stripe_not_configured')
    }

    // 1) 구매 기록 조회. select 명시 — schema 신규 컬럼(acknowledgedAt) prod
    // 미적용 시 default SELECT 가 P2022 로 죽는 회귀 차단.
    const purchase = await prisma.bonusCreditPurchase.findFirst({
      where: { stripePaymentId },
      select: {
        id: true,
        userId: true,
        amount: true,
        remaining: true,
        expired: true,
        expiresAt: true,
        createdAt: true,
      },
    })

    if (!purchase) {
      return apiError(ErrorCodes.NOT_FOUND, 'purchase_not_found')
    }

    // 앞선 환불이 크레딧은 거뒀는데 돈이 나갔는지 확인하지 못했으면, 이어서 끝낸다.
    const earlier = purchase.expired
      ? (await readRefundClaims(purchase.userId, [stripePaymentId])).get(stripePaymentId)
      : undefined
    const heldCredits = earlier?.state === 'open' ? earlier.credits : null
    const resuming = heldCredits !== null
    if (purchase.expired && !resuming) {
      return apiError(ErrorCodes.BAD_REQUEST, 'already_refunded')
    }

    // BonusCreditPurchase has no cascade from User, so a deleted user
    // leaves the purchase row behind but takes their UserCredits row
    // with it. revokeBonusCreditPurchase below would then update zero
    // UserCredits rows silently and the admin would see a misleading
    // 'success' response while the local DB still believed the bonus
    // was outstanding. Surface the drift explicitly instead.
    const userCreditsExists = await prisma.userCredits.findUnique({
      where: { userId: purchase.userId },
      select: { userId: true },
    })
    if (!userCreditsExists) {
      logger.warn('[admin/refund-credit-pack] user credits missing — likely deleted user', {
        stripePaymentId,
        purchaseUserId: purchase.userId,
      })
      return apiError(
        ErrorCodes.BAD_REQUEST,
        'user_credits_missing — refund the Stripe charge directly in the dashboard'
      )
    }

    // 2) 자격 검사 (force 시 우회)
    if (!force && !resuming) {
      const used = purchase.amount - purchase.remaining
      if (used > 0) {
        return apiError(ErrorCodes.BAD_REQUEST, `partially_used (used=${used}/${purchase.amount})`)
      }
      const ageMs = Date.now() - purchase.createdAt.getTime()
      const windowMs = REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000
      if (ageMs > windowMs) {
        return apiError(ErrorCodes.BAD_REQUEST, 'refund_window_expired')
      }
    }

    // 이 구매로 받은 추천 보너스를 쓰기 시작했으면 팩도 쓴 것으로 본다(me/ 와 같은 기준).
    if (!force && !resuming && (await refereeBonusUsedSince(purchase.userId, purchase.createdAt))) {
      return apiError(ErrorCodes.BAD_REQUEST, 'referral_bonus_used')
    }

    // 3) 원자적 claim + 회수 — Stripe 환불 *전에*. me/refund-credit-pack 과 공유하는 단일
    // 출처(creditService). 조건부 updateMany 로 "기대한 remaining 그대로"일 때만 pack 을
    // 만료시키고 같은 트랜잭션에서 회수한다. non-force 는 완전 미사용(expectedRemaining=
    // amount)만, force 는 현재 remaining 을 그대로 회수 대상으로(부분 사용 pack 도 환불).
    // count!==1 이면 그 사이 소비/이미 환불 → 현금 미이동 거부. admin 은 source 가드 없음.
    const amount = purchase.amount
    const expectedRemaining = heldCredits ?? (force ? purchase.remaining : amount)
    const reclaimed = expectedRemaining
    const alreadyUsed = amount - reclaimed
    let claimedAt: Date
    if (resuming) {
      const mine = await takeOverRefundClaim(purchase.id, purchase.userId, purchase.expiresAt)
      if (!mine) return apiError(ErrorCodes.BAD_REQUEST, 'refund_in_progress')
      claimedAt = mine
    } else {
      let claimed = false
      try {
        const res = await claimBonusPurchaseForRefund({
          purchaseId: purchase.id,
          ownerUserId: purchase.userId,
          amount,
          expectedRemaining,
          reason: 'admin_refund',
          initiatedBy: 'admin',
          sourceRef: stripePaymentId,
          actorUserId: adminUserId,
        })
        claimed = res.claimed
        claimedAt = res.claimedAt
      } catch (err) {
        logger.error('[admin/refund-credit-pack] claim+reclaim failed', { stripePaymentId, err })
        return apiError(ErrorCodes.INTERNAL_ERROR, 'refund_claim_failed')
      }
      if (!claimed) {
        return apiError(ErrorCodes.BAD_REQUEST, 'partially_used_or_already_refunded')
      }
    }

    // 4) Stripe 전액 환불. 거절이 확실하고 아직 이 요청의 claim 일 때만 되돌린다. 모르면
    // 거둔 채로 두고 다시 누르면 위에서 이어서 끝낸다. 거둔 크레딧이 없는(다 쓴) 팩은
    // 원장에 이어 갈 흔적이 없으므로, 모를 때도 팩을 다시 열어 둔다 — 돌려줄 크레딧이 없어
    // 안전하다.
    const outcome = await sendPackRefund(
      stripe,
      { purchaseId: purchase.id, paymentId: stripePaymentId },
      { claimedAt, resuming }
    )
    if (outcome.status !== 'refunded') {
      let undone = false
      if (outcome.status === 'refused' || reclaimed === 0) {
        try {
          undone = await rollbackBonusPurchaseRefundClaim({
            purchaseId: purchase.id,
            ownerUserId: purchase.userId,
            claimedAt,
            reclaimed,
            restoreRemaining: expectedRemaining,
            restoreExpiresAt: resuming
              ? creditExpiresAt('purchase', purchase.createdAt)
              : purchase.expiresAt,
            reason: 'admin_refund_rollback',
            initiatedBy: 'admin',
            sourceRef: stripePaymentId,
            actorUserId: adminUserId,
          })
        } catch (rollbackErr) {
          logger.error('[admin/refund-credit-pack] CRITICAL: claim rollback failed', {
            stripePaymentId,
            purchaseUserId: purchase.userId,
            reclaimed,
            rollbackErr,
          })
        }
      }
      if (outcome.status === 'refused' && undone) {
        logger.error('[admin/refund-credit-pack] Stripe refused the refund', { stripePaymentId })
        return apiError(ErrorCodes.INTERNAL_ERROR, 'stripe_refund_failed')
      }
      await logAdminAction({
        adminEmail: context.session?.user?.email || '',
        adminUserId,
        action: 'refund_credit_pack',
        targetType: 'bonus_credit_purchase',
        targetId: stripePaymentId,
        metadata: { creditsRevoked: reclaimed, alreadyUsedCredits: alreadyUsed },
        success: false,
        errorMessage: 'refund_unconfirmed',
        ipAddress: context.ip,
        userAgent: req.headers.get('user-agent') || undefined,
      })
      return apiError(ErrorCodes.EXTERNAL_API_ERROR, 'refund_unconfirmed')
    }
    await closeRefundClaim(purchase.userId, stripePaymentId, outcome.refundId)
    const money = {
      refundAmount: outcome.refunded.amount,
      originalAmount: outcome.charged.amount,
      currency: outcome.refunded.currency,
    }

    // 추천 보상 역전 — 이 구매(purchase.userId 소유)가 트리거한 first_purchase
    // 추천 보상이 있으면 추천인+피추천인 referral 크레딧을 회수한다. anti-fraud
    // 부가 작업이라 실패해도 (완료된) 환불을 되돌리지 않는다 — log 후 진행.
    try {
      await reverseReferralRewardOnRefund(purchase.userId, stripePaymentId)
    } catch (err) {
      logger.error('[admin/refund-credit-pack] referral reversal failed', {
        stripePaymentId,
        purchaseUserId: purchase.userId,
        err,
      })
    }

    logger.info('[admin/refund-credit-pack] success', {
      stripePaymentId,
      adminUserId,
      ...money,
      creditsRevoked: reclaimed,
      alreadyUsedCredits: alreadyUsed,
      resuming,
    })

    // Persistent audit trail. Failures here are swallowed inside
    // logAdminAction; the refund itself has already happened on Stripe.
    await logAdminAction({
      adminEmail: context.session?.user?.email || '',
      adminUserId,
      action: 'refund_credit_pack',
      targetType: 'bonus_credit_purchase',
      targetId: stripePaymentId,
      metadata: {
        ...money,
        feeWithheld: 0,
        stripeRefundId: outcome.refundId,
        creditsRevoked: reclaimed,
        alreadyUsedCredits: alreadyUsed,
      },
      success: true,
      ipAddress: context.ip,
      userAgent: req.headers.get('user-agent') || undefined,
    })

    const result: RefundResult = {
      success: true,
      ...money,
      stripeRefundId: outcome.refundId,
      creditsRevoked: reclaimed,
      alreadyUsedCredits: alreadyUsed,
    }
    return apiSuccess(result as unknown as Record<string, unknown>)
  },
  createAdminGuard({
    route: '/api/admin/refund-credit-pack',
    limit: 20,
    windowSeconds: 60,
  })
)
