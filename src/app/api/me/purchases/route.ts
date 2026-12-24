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
import { creditEndsAt } from '@/lib/config/creditValidity'
import { readRefundClaims } from '@/lib/credits/packRefund'

export const dynamic = 'force-dynamic'

/**
 * GET /api/me/purchases
 *
 * Returns recent BonusCreditPurchase rows (one-time credit packs / referral /
 * promotion / gift grants). Capped to 30.
 *
 * NB: 프리미엄 개념 폐기 (2026-06-06) — Subscription 모델 제거. 옛 응답의
 * `subscription` 필드는 client UI 가 안 읽었음 (purchases 만 사용).
 *
 * `expiresAt` 은 실제로 쓸 수 있는 마지막 시각이다(구매 팩은 구매일부터 전체 기간,
 * creditEndsAt). `refund` 는 닫힌 구매 팩의 환불 상태다: 'done' 은 환불됨, 'open' 은 크레딧을
 * 거뒀는데 돈이 나갔는지 아직 모름(다시 누르면 이어서 끝낸다), null 은 환불이 아님. Stripe 결제
 * id 는 이 판단에만 쓰고 응답에 싣지 않는다.
 *
 * Stripe 가 full billing history 의 source of truth. 본 엔드포인트는 우리가
 * 로컬에 저장하는 것만 — "남은 크레딧 + 어떻게 받았나" 표시용.
 */
export const GET = withApiMiddleware(
  async (_req: NextRequest, context: ApiContext) => {
    const userId = context.userId!
    try {
      const rows = await prisma.bonusCreditPurchase.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          createdAt: true,
          amount: true,
          remaining: true,
          expiresAt: true,
          expired: true,
          source: true,
          stripePaymentId: true,
        },
      })
      const refunds = await readRefundClaims(
        userId,
        rows.flatMap((r) => (r.expired && r.stripePaymentId ? [r.stripePaymentId] : []))
      )
      const purchases = rows.map(({ stripePaymentId, ...row }) => ({
        ...row,
        expiresAt: creditEndsAt({ ...row, stripePaymentId }),
        refund: (stripePaymentId && refunds.get(stripePaymentId)?.state) || null,
      }))

      return apiSuccess({ purchases })
    } catch (err) {
      const code = (err as { code?: string } | null)?.code
      const msg = (err as { message?: string } | null)?.message ?? ''
      const isMissingColumn = code === 'P2022' || /column .* does not exist/i.test(msg)
      if (isMissingColumn) {
        logger.warn('[me/purchases GET] missing column — migration not applied', { msg })
        return apiSuccess({ purchases: [] })
      }
      logger.error('[me/purchases GET]', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal Server Error')
    }
  },
  createAuthenticatedGuard({
    route: '/api/me/purchases',
    limit: 60,
    windowSeconds: 60,
  })
)
