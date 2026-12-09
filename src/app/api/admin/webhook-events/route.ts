/**
 * Admin Webhook / Payment-event Monitor API
 *
 * GET /api/admin/webhook-events?days=N
 *
 * Stripe 웹훅 처리 로그(StripeEventLog)를 모니터링한다. 결제 실패·웹훅 에러를
 * 한눈에 보기 위함. 성공률, 타입별 집계, 최근 실패 목록을 반환한다.
 *
 * 읽기 전용 분류(@/lib/admin/stripeEvents):
 *   - 처리 대상 타입만으로 성공률(handledSuccessRate)을 따로 계산 — 처리하지 않는
 *     타입은 default 분기에서 그냥 성공으로 찍혀 성공률을 부풀린다.
 *   - 분쟁(charge.dispute.*) 건수 — 처리 코드가 없어 Stripe 에서 직접 대응해야 함.
 *   - 재시도로 복구된 건수(success=true 인데 metadata.error 가 남은 행).
 *   - 실패 행 상태: 실패 / 처리 중 / 중단됨(errorMsg 없이 오래 멈춘 행) + 쉬운 설명.
 *   - 확인 필요: 1시간 넘게 실패로 남은 결제 완료 이벤트(결제했는데 크레딧이
 *     안 들어갔을 수 있음 → 결제 복구), 매칭 구매 없이 남은 선도착 환불.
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
import { adminWebhookEventsQuerySchema, formatZodErrors } from '@/lib/api/zodValidation'
import {
  CHECKOUT_EVENT_TYPES,
  PAID_NO_CREDIT_AFTER_MS,
  STUCK_AFTER_MS,
  classifyFailure,
  explainWebhookError,
  isCheckoutEventType,
  isDisputeEventType,
  isHandledStripeEventType,
} from '@/lib/admin/stripeEvents'

export const dynamic = 'force-dynamic'

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    try {
      // 잘못된 days 는 silent clamp 대신 422 — 오타를 기본값으로 흡수하면
      // 운영자가 의도와 다른 기간을 보고 있는 걸 알아챌 수 없다.
      const parsedQuery = adminWebhookEventsQuerySchema.safeParse(
        Object.fromEntries(new URL(req.url).searchParams)
      )
      if (!parsedQuery.success) {
        return apiError(
          ErrorCodes.VALIDATION_ERROR,
          'days must be an integer between 1 and 90',
          formatZodErrors(parsedQuery.error)
        )
      }
      const { days } = parsedQuery.data
      const now = new Date()
      const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
      const paidNoCreditBefore = new Date(now.getTime() - PAID_NO_CREDIT_AFTER_MS)
      const stuckBefore = new Date(now.getTime() - STUCK_AFTER_MS)

      const [
        total,
        failed,
        byTypeRaw,
        recentFailures,
        retriedOkRows,
        paidNoCredit,
        pendingRevocations,
      ] = await Promise.all([
        prisma.stripeEventLog.count({ where: { processedAt: { gte: since } } }),
        prisma.stripeEventLog.count({ where: { processedAt: { gte: since }, success: false } }),
        prisma.stripeEventLog.groupBy({
          by: ['type', 'success'],
          where: { processedAt: { gte: since } },
          _count: { id: true },
        }),
        prisma.stripeEventLog.findMany({
          where: { processedAt: { gte: since }, success: false },
          orderBy: { processedAt: 'desc' },
          take: 50,
          select: { id: true, eventId: true, type: true, processedAt: true, errorMsg: true },
        }),
        // 한 번 실패했다가 재시도로 성공한 이벤트 — 성공 update 는 metadata 를
        // 건드리지 않아 metadata.error 가 남는다.
        prisma.$queryRaw<Array<{ n: bigint }>>`
          SELECT COUNT(*)::bigint AS n FROM "StripeEventLog"
          WHERE "processedAt" >= ${since} AND "success" = true
            AND ("metadata" ->> 'error') IS NOT NULL
        `,
        // 결제 완료 이벤트가 1시간 넘게 실패로 남음 → 결제했는데 크레딧 미지급 후보.
        prisma.stripeEventLog.count({
          where: {
            processedAt: { gte: since, lt: paidNoCreditBefore },
            success: false,
            type: { in: [...CHECKOUT_EVENT_TYPES] },
          },
        }),
        // 매칭 구매 없이 남은 선도착 환불(결제 웹훅이 실패했을 수 있음). 매칭되면
        // 즉시 삭제되고, 매칭 안 된 행은 만료 후 일일 크론이 지운다.
        prisma.pendingCreditRevocation.findMany({
          where: { createdAt: { lt: stuckBefore } },
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            stripePaymentIntentId: true,
            refundAmountCents: true,
            currency: true,
            createdAt: true,
          },
        }),
      ])

      // 타입별 total/failed 집계
      const typeMap = new Map<string, { total: number; failed: number }>()
      for (const row of byTypeRaw) {
        const cur = typeMap.get(row.type) || { total: 0, failed: 0 }
        cur.total += row._count.id
        if (!row.success) cur.failed += row._count.id
        typeMap.set(row.type, cur)
      }

      const rate = (ok: number, all: number) => (all > 0 ? Math.round((ok / all) * 1000) / 10 : 100)
      let handledTotal = 0
      let handledFailed = 0
      let ignored = 0
      let disputes = 0
      for (const [type, v] of typeMap) {
        if (isHandledStripeEventType(type)) {
          handledTotal += v.total
          handledFailed += v.failed
        } else {
          ignored += v.total
        }
        if (isDisputeEventType(type)) disputes += v.total
      }

      return apiSuccess({
        rangeDays: days,
        total,
        failed,
        successRate: rate(total - failed, total),
        // 웹훅이 실제로 처리하는 타입만의 성공률(무시되는 타입 제외).
        handledTotal,
        handledFailed,
        handledSuccessRate: rate(handledTotal - handledFailed, handledTotal),
        ignored,
        disputes,
        retriedOk: Number(retriedOkRows[0]?.n ?? 0),
        attention: {
          paidNoCredit,
          pendingRevocations: pendingRevocations.map((r) => ({
            paymentIntentId: r.stripePaymentIntentId,
            refundAmountMinor: r.refundAmountCents,
            currency: r.currency,
            createdAt: r.createdAt.toISOString(),
          })),
        },
        byType: Array.from(typeMap.entries())
          .map(([type, v]) => ({
            type,
            total: v.total,
            failed: v.failed,
            handled: isHandledStripeEventType(type),
            dispute: isDisputeEventType(type),
          }))
          .sort(
            (a, b) =>
              Number(b.dispute) - Number(a.dispute) || b.failed - a.failed || b.total - a.total
          ),
        recentFailures: recentFailures.map((e) => ({
          id: e.id,
          eventId: e.eventId,
          type: e.type,
          processedAt: e.processedAt.toISOString(),
          errorMsg: e.errorMsg,
          status: classifyFailure(e, now),
          reason: explainWebhookError(e.errorMsg),
          // 결제 완료 이벤트 실패가 1시간 넘게 남음 → 결제 복구로 확인할 것.
          needsReconcile: isCheckoutEventType(e.type) && e.processedAt < paidNoCreditBefore,
        })),
      } as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/webhook-events] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({ route: '/api/admin/webhook-events', limit: 30, windowSeconds: 60 })
)
