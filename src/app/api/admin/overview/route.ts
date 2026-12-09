/**
 * Admin Overview API
 *
 * GET /api/admin/overview
 *
 * /admin 개요 페이지 전용 경량 집계. 기존 /api/admin/metrics 는 in-memory
 * 요청 지표(요청수/에러/레이턴시)라 회원수·결제 같은 DB 카운트가 없다.
 * comprehensive 는 섹션별 무거운 쿼리라 개요엔 과하다. 그래서 개요에 필요한
 * 숫자만 직접 prisma 로 집계해 한 번에 돌려준다. 화면이 쓰지 않는 개인정보
 * (최근 가입자 이메일·이름 등)는 내려보내지 않는다 — 집계값만.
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
import { realUserWhere } from '@/lib/admin/realUser'
import {
  BUSINESS_TZ_LABEL,
  kstDayKey,
  kstDayKeys,
  kstStartOfDay,
  kstWindowStart,
} from '@/lib/admin/businessDay'
import { findPackRefunds } from '@/lib/admin/packRefunds'

export const dynamic = 'force-dynamic'

export const GET = withApiMiddleware(
  async (_req: NextRequest, _context: ApiContext) => {
    try {
      const now = new Date()
      // 한국시간(KST) 영업일 기준 — "오늘" = KST 자정부터, "최근 N일" = 오늘 포함
      // KST 달력일 N개. (서버는 UTC 라 setHours(0) 이면 KST 09:00 부터였다.)
      const startOfToday = kstStartOfDay(now)
      const last7d = kstWindowStart(7, now)
      const last30d = kstWindowStart(30, now)

      // "실제 회원" 정의(realUserWhere) 는 @/lib/admin/realUser 로 공용화 —
      // 출처불명 껍데기(~41,500행)를 제외해 overview·users-by·funnel 이 같은
      // 회원 기준을 쓰도록 한다.
      const [
        usersTotal,
        usersToday,
        users7d,
        users30d,
        readingsTotal,
        readingsToday,
        activeToday,
        bonusOutstanding,
        purchaseCount,
        purchasesToday,
        purchases7d,
        purchases30d,
        payingUsers,
        signupRows,
      ] = await Promise.all([
        prisma.user.count({ where: realUserWhere }),
        prisma.user.count({
          where: { AND: [realUserWhere, { createdAt: { gte: startOfToday } }] },
        }),
        prisma.user.count({ where: { AND: [realUserWhere, { createdAt: { gte: last7d } }] } }),
        prisma.user.count({ where: { AND: [realUserWhere, { createdAt: { gte: last30d } }] } }),
        // 총 활동 = 타로 + 상담(사주·궁합). Reading 테이블은 타로 커플리딩이
        // 부수적으로 쓰는 것이라 tarotReading 과 중복 → 집계에서 제외(사용량
        // 분석·상세지표와 동일하게 tarot + counselor 기준).
        Promise.all([prisma.tarotReading.count(), prisma.counselorChatSession.count()]).then(
          ([a, b]) => a + b
        ),
        Promise.all([
          prisma.tarotReading.count({ where: { createdAt: { gte: startOfToday } } }),
          prisma.counselorChatSession.count({ where: { createdAt: { gte: startOfToday } } }),
        ]).then(([a, b]) => a + b),
        // 오늘 활성 = 오늘 타로·상담 중 하나라도 한 distinct 유저.
        Promise.all([
          prisma.tarotReading.groupBy({
            by: ['userId'],
            where: { createdAt: { gte: startOfToday } },
          }),
          prisma.counselorChatSession.groupBy({
            by: ['userId'],
            where: { createdAt: { gte: startOfToday } },
          }),
        ]).then(([a, b]) => new Set([...a, ...b].map((r) => r.userId)).size),
        // 만료 전 미사용 '구매' 크레딧 (실제 결제 후 미사용 = 환불 위험 부채).
        // source 기본값이 'purchase' 라 신뢰 불가 → 실결제 표식인 stripePaymentId
        // 가 있는 행만 집계한다.
        prisma.bonusCreditPurchase
          .aggregate({
            where: {
              stripePaymentId: { not: null },
              expired: false,
              expiresAt: { gt: now },
              remaining: { gt: 0 },
            },
            _sum: { remaining: true },
          })
          .then((r) => r._sum.remaining ?? 0),
        // 실결제(크레딧팩 구매)만 — Stripe 결제 표식(stripePaymentId)이 있는 행.
        // (source='purchase' 는 addBonusCredits 기본값이라 추천·지급도 섞인다.)
        prisma.bonusCreditPurchase.count({ where: { stripePaymentId: { not: null } } }),
        prisma.bonusCreditPurchase.count({
          where: { stripePaymentId: { not: null }, createdAt: { gte: startOfToday } },
        }),
        prisma.bonusCreditPurchase.count({
          where: { stripePaymentId: { not: null }, createdAt: { gte: last7d } },
        }),
        prisma.bonusCreditPurchase.count({
          where: { stripePaymentId: { not: null }, createdAt: { gte: last30d } },
        }),
        prisma.bonusCreditPurchase
          .groupBy({ by: ['userId'], where: { stripePaymentId: { not: null } } })
          .then((rows) => rows.length),
        // 일별 가입 추이용: 최근 30일 신규 실회원의 가입일시.
        prisma.user.findMany({
          where: { AND: [realUserWhere, { createdAt: { gte: last30d } }] },
          select: { createdAt: true },
        }),
      ])

      // 환불된 크레딧팩 결제(관리자·셀프·Stripe 대시보드 환불, 롤백 제외).
      // 구매 건수·결제 유저는 총액(gross) 기준이라 환불된 결제도 들어 있다 →
      // 환불 건수와 "환불만 한 유저를 뺀 결제 유저 수"를 따로 내려 화면이
      // 순(net) 숫자를 함께 보여주게 한다. 환불은 드물어 집합이 작다.
      const refundedIds = Array.from((await findPackRefunds()).keys())
      const [refundedRows, payingNet] = await Promise.all([
        refundedIds.length
          ? prisma.bonusCreditPurchase.findMany({
              where: { stripePaymentId: { in: refundedIds } },
              select: { createdAt: true },
            })
          : Promise.resolve([] as { createdAt: Date }[]),
        refundedIds.length
          ? prisma.bonusCreditPurchase
              .groupBy({
                by: ['userId'],
                where: { stripePaymentId: { not: null, notIn: refundedIds } },
              })
              .then((rows) => rows.length)
          : Promise.resolve(payingUsers),
      ])
      const refundedSince = (d: Date) => refundedRows.filter((r) => r.createdAt >= d).length

      // 최근 30일 일별 신규 가입 (빈 날도 0) — KST 날짜 버킷
      const signupMap = new Map<string, number>()
      for (const k of kstDayKeys(30, now)) signupMap.set(k, 0)
      for (const u of signupRows) {
        const k = kstDayKey(u.createdAt)
        if (signupMap.has(k)) signupMap.set(k, (signupMap.get(k) ?? 0) + 1)
      }
      const signupsDaily = Array.from(signupMap.entries()).map(([date, count]) => ({ date, count }))

      return apiSuccess({
        generatedAt: now.toISOString(),
        timeZone: BUSINESS_TZ_LABEL,
        users: {
          total: usersTotal,
          today: usersToday,
          last7d: users7d,
          last30d: users30d,
          activeToday,
          paying: payingUsers,
          // 결제한 팩이 전부 환불된 유저를 뺀 결제 유저 수.
          payingNet,
        },
        readings: {
          total: readingsTotal,
          today: readingsToday,
        },
        credits: {
          outstanding: bonusOutstanding,
        },
        purchases: {
          total: purchaseCount,
          today: purchasesToday,
          last7d: purchases7d,
          last30d: purchases30d,
          // 위 건수에 포함된 환불 건(결제일 기준 같은 기간).
          refunded: {
            total: refundedRows.length,
            today: refundedSince(startOfToday),
            last7d: refundedSince(last7d),
            last30d: refundedSince(last30d),
          },
        },
        signupsDaily,
      } as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/overview] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({
    route: '/api/admin/overview',
    limit: 30,
    windowSeconds: 60,
  })
)
