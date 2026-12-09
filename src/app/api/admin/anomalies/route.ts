/**
 * Admin Anomaly Detection API
 *
 * GET /api/admin/anomalies?days=N
 *
 * 어뷰즈·부정사용 단서를 찾기 위한 이상치 목록:
 *  - 크레딧 과다 소비 유저 (기간 내 CONSUME 합계 상위)
 *  - 무료 크레딧 과다 수령 유저 (기간 내 비결제 지급/보너스 합계 상위)
 * 운영자가 빠르게 의심 계정을 좁히도록 상위 N명만 반환한다.
 *
 * 자동 경보 크론(/api/cron/anomaly-check)과 같은 임계값(thresholds)을 함께 준다 —
 * 화면의 24시간 보기에서 기준 초과 행을 표시하기 위함.
 *
 * 무료 수령은 출처별로 나눈다(운영자 지급 gift·promotion / 추천 / 가입 보너스).
 *  - 가입 보너스(5)만 받은 유저는 목록에서 뺀다 — 30일 목록의 대부분이 이들이라
 *    정작 볼 유저가 묻혔다. 인원수는 signupOnlyCount 로 따로 준다.
 *  - 환불로 회수된 lot(추천 보상 회수 등)은 회수분(REVOKE metadata.purchaseId)을 뺀다.
 *  - 운영자 지급은 어뷰즈가 아니라 운영자 본인의 행동이므로 따로 표시한다
 *    (크론은 내부 통제로서 계속 합산해 경보할 수 있다).
 * 소비는 크론과 같은 총 CONSUME 기준으로 순위를 매기고, 서비스 오류로 돌려준
 * 크레딧(REFUND)은 옆에 따로 준다.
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
import { getAnomalyThresholds } from '@/lib/admin/anomaly'

export const dynamic = 'force-dynamic'

const TOP_N = 20

async function emailMap(
  userIds: string[]
): Promise<Map<string, { email: string | null; name: string | null }>> {
  if (userIds.length === 0) return new Map()
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, email: true, name: true },
  })
  return new Map(users.map((u) => [u.id, { email: u.email, name: u.name }]))
}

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

      const [consumeGroups, freeLots, revokes] = await Promise.all([
        // 소비: CONSUME 은 amount 음수, REFUND(서비스 오류 환급)는 양수.
        prisma.creditTransaction.groupBy({
          by: ['userId', 'type'],
          where: { type: { in: ['CONSUME', 'REFUND'] }, createdAt: { gte: since } },
          _sum: { amount: true },
        }),
        // 무료 지급/보너스: 실결제(stripePaymentId) 가 아닌 발행.
        prisma.bonusCreditPurchase.findMany({
          where: { stripePaymentId: null, createdAt: { gte: since } },
          select: { id: true, userId: true, amount: true, source: true },
        }),
        // 회수(REVOKE) — 무료 lot 이 회수된 양을 metadata.purchaseId 로 찾는다.
        prisma.creditTransaction.findMany({
          where: { type: 'REVOKE', createdAt: { gte: since } },
          select: { amount: true, metadata: true },
        }),
      ])

      // 필터(>0) 후 전체 모수를 먼저 잡고 slice — "TOP N / 전체 M" 표기를 위해
      // 잘리기 전 인원수를 클라에 같이 내려준다(audit/webhooks 의 cap 표기와 통일).
      const consumeByUser = new Map<string, { consumed: number; serviceRefunded: number }>()
      for (const g of consumeGroups) {
        const cur = consumeByUser.get(g.userId) ?? { consumed: 0, serviceRefunded: 0 }
        if (g.type === 'CONSUME') cur.consumed += Math.abs(g._sum.amount ?? 0)
        else cur.serviceRefunded += Math.abs(g._sum.amount ?? 0)
        consumeByUser.set(g.userId, cur)
      }
      const consumersFiltered = Array.from(consumeByUser, ([userId, v]) => ({ userId, ...v }))
        .filter((g) => g.consumed > 0)
        .sort((a, b) => b.consumed - a.consumed)
      const topConsumersRaw = consumersFiltered.slice(0, TOP_N)

      const revokedByLot = new Map<string, number>()
      for (const r of revokes) {
        const meta = r.metadata
        const lotId =
          meta && typeof meta === 'object' && !Array.isArray(meta)
            ? (meta as Record<string, unknown>).purchaseId
            : null
        if (typeof lotId === 'string')
          revokedByLot.set(lotId, (revokedByLot.get(lotId) ?? 0) + Math.abs(r.amount))
      }
      const grantByUser = new Map<
        string,
        { admin: number; referral: number; signup: number; other: number; revoked: number }
      >()
      for (const lot of freeLots) {
        const cur = grantByUser.get(lot.userId) ?? {
          admin: 0,
          referral: 0,
          signup: 0,
          other: 0,
          revoked: 0,
        }
        const revoked = Math.min(lot.amount, revokedByLot.get(lot.id) ?? 0)
        const net = lot.amount - revoked
        cur.revoked += revoked
        if (lot.source === 'gift' || lot.source === 'promotion') cur.admin += net
        else if (lot.source === 'referral') cur.referral += net
        else if (lot.source === 'signup') cur.signup += net
        else cur.other += net
        grantByUser.set(lot.userId, cur)
      }
      // 순위 값 = 가입 보너스를 뺀 순수령(회수분 제외).
      const grantRows = Array.from(grantByUser, ([userId, b]) => ({
        userId,
        granted: b.admin + b.referral + b.other,
        grantBreakdown: b,
      }))
      const grantedFiltered = grantRows
        .filter((g) => g.granted > 0)
        .sort((a, b) => b.granted - a.granted)
      const signupOnlyCount = grantRows.filter(
        (g) => g.granted <= 0 && g.grantBreakdown.signup > 0
      ).length
      const topGrantedRaw = grantedFiltered.slice(0, TOP_N)

      const ids = [
        ...new Set([
          ...topConsumersRaw.map((c) => c.userId),
          ...topGrantedRaw.map((g) => g.userId),
        ]),
      ]
      const users = await emailMap(ids)

      const decorate = <T extends { userId: string }>(rows: T[]) =>
        rows.map((r) => ({
          ...r,
          email: users.get(r.userId)?.email ?? null,
          name: users.get(r.userId)?.name ?? null,
        }))

      return apiSuccess({
        rangeDays: days,
        topConsumers: decorate(topConsumersRaw),
        topGranted: decorate(topGrantedRaw),
        // 잘리기 전 전체 모수(>0 인 인원) — 클라가 "TOP N / 전체 M" 으로 표기.
        topConsumersTotal: consumersFiltered.length,
        topGrantedTotal: grantedFiltered.length,
        // 가입 보너스만 받아 목록에서 뺀 인원.
        signupOnlyCount,
        cap: TOP_N,
        thresholds: getAnomalyThresholds(),
      } as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/anomalies] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({ route: '/api/admin/anomalies', limit: 30, windowSeconds: 60 })
)
