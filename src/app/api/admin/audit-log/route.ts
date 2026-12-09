/**
 * Admin Audit Log API
 *
 * GET /api/admin/audit-log?days=N
 *
 * 어드민 액션 기록(크레딧 지급/환불 등) 조회. 돈이 움직이는 액션의
 * 책임추적용이라 상세지표 개편 후에도 전용 페이지로 유지한다.
 *
 * 팩 환불·결제 복구 행은 targetId 가 결제(pi_)뿐이고 환불 행 metadata 엔 유저가
 * 없어 '누구의 무엇을' 환불했는지 화면에서 알 수 없었다. 결제 id 로
 * BonusCreditPurchase 를 읽어 유저·팩 크기를 붙인다(읽기 전용).
 */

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
import { adminDaysQuerySchema, formatZodErrors } from '@/lib/api/zodValidation'

export const dynamic = 'force-dynamic'

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    try {
      // 잘못된 days 는 silent clamp 대신 422 — 오타를 기본값으로 흡수하면
      // 운영자가 의도와 다른 기간을 보고 있는 걸 알아챌 수 없다.
      const parsedQuery = adminDaysQuerySchema.safeParse(
        Object.fromEntries(new URL(req.url).searchParams)
      )
      if (!parsedQuery.success) {
        return apiError(
          ErrorCodes.VALIDATION_ERROR,
          'days must be an integer between 1 and 365',
          formatZodErrors(parsedQuery.error)
        )
      }
      const { days } = parsedQuery.data
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

      const [recentLogs, actionBreakdown, totalLogs] = await Promise.all([
        prisma.adminAuditLog.findMany({
          where: { createdAt: { gte: since } },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        prisma.adminAuditLog.groupBy({
          by: ['action'],
          where: { createdAt: { gte: since } },
          _count: { id: true },
        }),
        prisma.adminAuditLog.count({ where: { createdAt: { gte: since } } }),
      ])

      // 결제 대상 행(환불·복구)에 유저·팩을 붙인다.
      const paymentIds = Array.from(
        new Set(
          recentLogs
            .filter((l) => l.targetType === 'bonus_credit_purchase' && l.targetId)
            .map((l) => l.targetId as string)
        )
      )
      const purchases = paymentIds.length
        ? await prisma.bonusCreditPurchase.findMany({
            where: { stripePaymentId: { in: paymentIds } },
            select: { stripePaymentId: true, amount: true, userId: true },
          })
        : []
      const purchaseByPayment = new Map(purchases.map((p) => [p.stripePaymentId as string, p]))
      const buyerIds = Array.from(new Set(purchases.map((p) => p.userId)))
      const buyers = buyerIds.length
        ? await prisma.user.findMany({
            where: { id: { in: buyerIds } },
            select: { id: true, email: true },
          })
        : []
      const emailByUser = new Map(buyers.map((u) => [u.id, u.email]))

      return apiSuccess({
        rangeDays: days,
        totalLogs,
        actionBreakdown: actionBreakdown
          .map((a) => ({ action: a.action, count: a._count.id }))
          .sort((x, y) => y.count - x.count),
        recentLogs: recentLogs.map((l) => ({
          id: l.id,
          createdAt: l.createdAt.toISOString(),
          adminEmail: l.adminEmail,
          action: l.action,
          targetType: l.targetType,
          targetId: l.targetId,
          metadata: l.metadata,
          success: l.success,
          errorMessage: l.errorMessage,
          target: (() => {
            const p = l.targetId ? purchaseByPayment.get(l.targetId) : undefined
            return p
              ? {
                  userId: p.userId,
                  userEmail: emailByUser.get(p.userId) ?? null,
                  packCredits: p.amount,
                }
              : null
          })(),
        })),
      } as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/audit-log] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({
    route: '/api/admin/audit-log',
    limit: 30,
    windowSeconds: 60,
  })
)
