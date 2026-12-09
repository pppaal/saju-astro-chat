/**
 * Admin User Detail (drill-down) API
 *
 * GET /api/admin/users/[id]
 *
 * 검색 결과에서 유저 한 명을 클릭했을 때 보여줄 종합 상세:
 * 프로필 · 크레딧(사용가능 잔액) · 결제 이력 · 활동 타임라인 요약.
 *
 * 환불(관리자·셀프·Stripe 대시보드, 롤백 제외)은 결제 행에 refunded 로 표시하고
 * 구매 크레딧·실결제 건수 옆에 환불분을 따로 준다 — 환불된 팩은 lot 이 만료
 * 처리돼 예전엔 '(만료)'로만 보였다. 원장 행은 타입별로 라벨을 붙인다(환불·회수가
 * '크레딧 적립 -67' 로 보이던 문제).
 *
 * 타임라인:
 *  - lot 을 만드는 GRANT(구매·선물·프로모션·추천·가입 보너스)는 lot 행('구매 +70')과
 *    같은 사건이라 원장 쪽은 빼서 한 번만 보인다(롤백 GRANT 는 남김).
 *  - CONSUME 은 행 단위(턴마다 −1)로 보이면 많이 쓴 유저는 15분치만 보였다.
 *    activityRef(상담 세션·타로 리딩 id)로 묶어 해당 세션/리딩 행에
 *    '−95 크레딧 · 95회 차감' 으로 붙이고, 매칭 안 되는 묶음은 따로 한 줄.
 *  - 상담 세션은 시작 시각이 아니라 마지막 메시지(lastMessageAt) 기준으로 놓고,
 *    '마지막 활동'도 타로·상담 마지막 메시지·마지막 차감 중 최신.
 *  - 원장 reason 코드는 한국어로.
 *
 * 결제 이력은 최근 50건까지 주고 전체 lot 수(totalLots)를 함께 준다(잘림 표시용).
 */

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  apiSuccess,
  apiError,
  ErrorCodes,
  createAdminGuard,
  type ApiContext,
} from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { findPackRefunds, PACK_REFUND_REASON_LABEL } from '@/lib/admin/packRefunds'
import { kstDayKey } from '@/lib/admin/businessDay'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

// 원장 타입 → 타임라인 라벨.
const TX_TYPE_LABEL: Record<string, string> = {
  GRANT: '크레딧 적립',
  SIGNUP_BONUS: '가입 보너스',
  CONSUME: '크레딧 소비',
  REFUND: '오류 환급',
  REVOKE: '회수·환불',
  EXPIRE: '만료',
}

// 원장 reason 코드 → 한국어. 모르는 코드는 원문 그대로.
const TX_REASON_LABEL: Record<string, string> = {
  grant_purchase: '크레딧팩 구매',
  grant_gift: '운영자 선물',
  grant_promotion: '프로모션 지급',
  grant_referral: '추천 보상',
  signup_bonus: '가입 보너스',
  consume_reading: '이용 차감',
  consume_bonus_once: '이용 차감',
  counselor_stream_empty: '상담 응답 없음 → 환급',
  counselor_prestream_error: '상담 시작 전 오류 → 환급',
  tarot_claude_error: '타로 AI 오류 → 환급',
  expire_bonus: '유효기간 만료',
  stripe_refund: PACK_REFUND_REASON_LABEL.stripe_refund,
  admin_refund: PACK_REFUND_REASON_LABEL.admin_refund,
  self_refund: PACK_REFUND_REASON_LABEL.self_refund,
  referral_reversed_on_refund: '환불로 추천 보상 회수',
  admin_refund_rollback: '관리자 환불 실패 → 되돌림',
  self_refund_rollback: '셀프 환불 실패 → 되돌림',
}

// lot(BonusCreditPurchase)을 함께 만드는 원장 GRANT — lot 행과 중복이라 타임라인에서 제외.
const LOT_GRANT_REASONS = [
  'grant_purchase',
  'grant_gift',
  'grant_promotion',
  'grant_referral',
  'signup_bonus',
]

// CONSUME metadata.apiRoute → 서비스 라벨.
const CONSUME_ROUTE_LABEL: Record<string, string> = {
  'counselor/realtime': '사주 상담',
  'compatibility/counselor': '궁합 상담',
  'tarot/interpret-stream': '타로',
  'tarot/followup': '타로 후속 질문',
}

/** 타임라인 소비 묶음을 위해 최근 CONSUME 을 최대 이만큼 본다. */
const CONSUME_SCAN_LIMIT = 2000
/** 결제 이력 최대 표시 건수. */
const PURCHASE_LIST_LIMIT = 50

function metaString(meta: unknown, key: string): string | null {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null
  const v = (meta as Record<string, unknown>)[key]
  return typeof v === 'string' && v ? v : null
}

interface ConsumeGroup {
  key: string
  activityRef: string | null
  apiRoute: string | null
  count: number
  credits: number
  last: Date
}

/** CONSUME 행을 activityRef(없으면 서비스+KST 날짜)로 묶는다. */
function groupConsumes(
  rows: { createdAt: Date; amount: number; metadata: unknown }[]
): Map<string, ConsumeGroup> {
  const out = new Map<string, ConsumeGroup>()
  for (const r of rows) {
    const activityRef = metaString(r.metadata, 'activityRef')
    const apiRoute = metaString(r.metadata, 'apiRoute')
    const key = activityRef ?? `${apiRoute ?? 'unknown'}|${kstDayKey(r.createdAt)}`
    const g = out.get(key) ?? {
      key,
      activityRef,
      apiRoute,
      count: 0,
      credits: 0,
      last: r.createdAt,
    }
    g.count += 1
    g.credits += Math.abs(r.amount)
    if (r.createdAt > g.last) g.last = r.createdAt
    out.set(key, g)
  }
  return out
}

function consumeDetail(g: ConsumeGroup | undefined): string {
  return g ? `−${g.credits} 크레딧 · ${g.count}회 차감` : ''
}

export async function GET(request: NextRequest, routeContext: RouteContext) {
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (_req: NextRequest, _context: ApiContext) => {
      try {
        if (!id) {
          return apiError(ErrorCodes.VALIDATION_ERROR, 'id is required')
        }

        const user = await prisma.user.findUnique({
          where: { id },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            image: true,
            createdAt: true,
            passwordHash: true,
            accounts: { select: { provider: true } },
          },
        })
        if (!user) {
          return apiError(ErrorCodes.NOT_FOUND, 'user_not_found')
        }

        const [
          credits,
          purchases,
          recentPurchases,
          tarot,
          counselor,
          recentTarot,
          recentCounselor,
          recentTx,
          purchasedAgg,
          consumedAgg,
          firstPurchase,
          validBonusAgg,
          totalLots,
          recentConsumes,
          paidRefs,
        ] = await Promise.all([
          prisma.userCredits.findUnique({ where: { userId: id } }),
          prisma.bonusCreditPurchase.count({
            where: { userId: id, stripePaymentId: { not: null } },
          }),
          prisma.bonusCreditPurchase.findMany({
            where: { userId: id },
            orderBy: { createdAt: 'desc' },
            take: PURCHASE_LIST_LIMIT,
            select: {
              amount: true,
              remaining: true,
              source: true,
              expired: true,
              createdAt: true,
              stripePaymentId: true,
            },
          }),
          // Reading 모델 제거 (2026-06-06) — 타로 + 상담챗 counter 만.
          prisma.tarotReading.count({ where: { userId: id } }),
          prisma.counselorChatSession.count({ where: { userId: id } }),
          // 타임라인용 최근 활동
          prisma.tarotReading.findMany({
            where: { userId: id },
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: { id: true, createdAt: true },
          }),
          // 이어서 대화한 세션이 앞에 오도록 마지막 메시지 기준.
          prisma.counselorChatSession.findMany({
            where: { userId: id },
            orderBy: { lastMessageAt: 'desc' },
            take: 10,
            select: { id: true, createdAt: true, lastMessageAt: true, type: true },
          }),
          // 소비 외 원장 행(환급·회수·만료·롤백 등). lot 을 만드는 GRANT 는 lot 행과 중복이라 제외.
          prisma.creditTransaction.findMany({
            where: {
              userId: id,
              type: { not: 'CONSUME' },
              NOT: { reason: { in: LOT_GRANT_REASONS } },
            },
            orderBy: { createdAt: 'desc' },
            take: 15,
            select: { createdAt: true, amount: true, reason: true, type: true },
          }),
          // 총 구매(실결제) 크레딧 — stripePaymentId 있는 pack 의 amount 합.
          prisma.bonusCreditPurchase.aggregate({
            _sum: { amount: true },
            where: { userId: id, stripePaymentId: { not: null } },
          }),
          // 총 소비 크레딧 — CONSUME 감사행 amount 합(음수)이라 부호 뒤집어 노출.
          prisma.creditTransaction.aggregate({
            _sum: { amount: true },
            where: { userId: id, type: 'CONSUME' },
          }),
          // 첫 실결제 시각 — 가입→첫구매 전환 파악용.
          prisma.bonusCreditPurchase.findFirst({
            where: { userId: id, stripePaymentId: { not: null } },
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true },
          }),
          // 지금 실제로 차감 가능한 lot 합 — getValidBonusCredits 와 같은 필터.
          // (만료 시각이 지났지만 일일 만료 크론이 아직 안 돈 lot 은 제외)
          prisma.bonusCreditPurchase.aggregate({
            _sum: { remaining: true },
            where: {
              userId: id,
              expired: false,
              expiresAt: { gt: new Date() },
              remaining: { gt: 0 },
            },
          }),
          prisma.bonusCreditPurchase.count({ where: { userId: id } }),
          // 소비 묶음용 최근 CONSUME(활동 링크 메타 포함).
          prisma.creditTransaction.findMany({
            where: { userId: id, type: 'CONSUME' },
            orderBy: { createdAt: 'desc' },
            take: CONSUME_SCAN_LIMIT,
            select: { createdAt: true, amount: true, metadata: true },
          }),
          // 이 유저의 실결제 id 전체 — 환불 조회를 이 유저로 한정.
          prisma.bonusCreditPurchase.findMany({
            where: { userId: id, stripePaymentId: { not: null } },
            select: { stripePaymentId: true },
          }),
        ])

        // 이 유저의 환불된 결제(전체 이력 — 표시 lot 과 무관하게 합계도 정확히).
        const paymentIds = paidRefs
          .map((p) => p.stripePaymentId)
          .filter((x): x is string => Boolean(x))
        const refunds = Array.from((await findPackRefunds({ paymentIds })).values()).filter(
          (r) => r.userId === id
        )
        const refundByPayment = new Map(refunds.map((r) => [r.paymentId, r]))
        const refundedCredits = refunds.reduce((sum, r) => sum + (r.packCredits ?? 0), 0)

        // 소비를 세션·리딩 단위로 묶는다.
        const consumeGroups = groupConsumes(recentConsumes)
        const shownActivityIds = new Set([
          ...recentTarot.map((t) => t.id),
          ...recentCounselor.map((c) => c.id),
        ])
        const sessionLast = (c: (typeof recentCounselor)[number]) =>
          c.lastMessageAt && c.lastMessageAt > c.createdAt ? c.lastMessageAt : c.createdAt

        // 여러 소스를 하나의 시간순 타임라인으로 병합 (최근 25개)
        const timeline = [
          ...recentTarot.map((t) => ({
            type: 'tarot',
            label: '타로',
            detail: consumeDetail(consumeGroups.get(t.id)),
            at: t.createdAt.toISOString(),
          })),
          ...recentCounselor.map((c) => {
            const last = sessionLast(c)
            const resumed = last.getTime() - c.createdAt.getTime() > 60_000
            return {
              type: 'counselor',
              label: c.type === 'compat' ? '궁합 상담' : '사주 상담',
              detail: consumeDetail(consumeGroups.get(c.id)),
              at: last.toISOString(),
              ...(resumed ? { startedAt: c.createdAt.toISOString() } : {}),
            }
          }),
          // 위 세션·리딩에 붙지 않은 소비 묶음(오래된 세션, 링크 없는 차감 등).
          ...Array.from(consumeGroups.values())
            .filter((g) => !(g.activityRef && shownActivityIds.has(g.activityRef)))
            .map((g) => ({
              type: 'consume',
              label: `${(g.apiRoute && CONSUME_ROUTE_LABEL[g.apiRoute]) || '기타'} 소비`,
              detail: consumeDetail(g),
              at: g.last.toISOString(),
            })),
          ...recentPurchases.map((p) => {
            const refund = p.stripePaymentId ? refundByPayment.get(p.stripePaymentId) : undefined
            return {
              type: 'purchase',
              // 실결제 여부는 source 기본값('purchase') 대신 stripePaymentId 로 판별.
              label: p.stripePaymentId ? '구매' : `보너스(${p.source})`,
              detail: `+${p.amount} 크레딧${
                refund ? ` · 환불됨(${PACK_REFUND_REASON_LABEL[refund.reason]})` : ''
              }`,
              at: p.createdAt.toISOString(),
            }
          }),
          ...recentTx.map((tx) => ({
            type: tx.type === 'REVOKE' ? 'refund' : 'credit',
            label: TX_TYPE_LABEL[tx.type] ?? tx.type,
            detail: `${tx.amount > 0 ? '+' : ''}${tx.amount} · ${
              TX_REASON_LABEL[tx.reason] ?? tx.reason
            }`,
            at: tx.createdAt.toISOString(),
          })),
        ]
          .sort((a, b) => (a.at < b.at ? 1 : -1))
          .slice(0, 25)

        return apiSuccess({
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            image: user.image,
            createdAt: user.createdAt.toISOString(),
            hasPassword: !!user.passwordHash,
            providers: user.accounts.map((a) => a.provider),
          },
          credits: credits
            ? {
                // 실제 사용가능 잔액 = bonusCredits (SSOT). monthlyCredits/
                // usedCredits 는 폐기된 frozen 컬럼이라 제외 — getCreditBalance/
                // canUseCredits 와 동일한 bonus-only 정의로 맞춰 과금 로직과 어긋나지
                // 않게 한다(직전엔 monthly @default(1) 만큼 +1 부풀려졌다).
                // 지금 쓸 수 있는 양 = min(원장 카운터, 유효 lot 합) — getCreditBalance 와
                // 같은 정의. 만료 시각~만료 크론 사이엔 카운터가 부풀어 있다.
                usable: Math.max(
                  0,
                  Math.min(credits.bonusCredits, validBonusAgg._sum.remaining ?? 0)
                ),
                bonusCredits: credits.bonusCredits,
                totalBonusReceived: credits.totalBonusReceived,
              }
            : null,
          activity: {
            tarot,
            counselor,
            total: tarot + counselor,
            // 마지막 활동 시각 — 타로 생성, 상담 마지막 메시지, 마지막 크레딧 차감 중 최신.
            lastActiveAt:
              [
                recentTarot[0]?.createdAt,
                recentCounselor[0] ? sessionLast(recentCounselor[0]) : undefined,
                recentConsumes[0]?.createdAt,
              ]
                .filter((d): d is Date => !!d)
                .sort((a, b) => b.getTime() - a.getTime())[0]
                ?.toISOString() ?? null,
          },
          spend: {
            // 실결제로 받은 크레딧 총량.
            purchasedCredits: purchasedAgg._sum.amount ?? 0,
            // 환불된 결제 건수·팩 크레딧(위 구매 크레딧·실결제 건수에 포함돼 있음).
            refundedCount: refunds.length,
            refundedCredits,
            // 소비 총량(양수로 노출). CONSUME amount 는 음수.
            consumedCredits: Math.abs(consumedAgg._sum.amount ?? 0),
            firstPurchaseAt: firstPurchase?.createdAt.toISOString() ?? null,
          },
          purchases: {
            paidCount: purchases,
            // 전체 lot 수 — recent 가 잘렸는지 표시용(recent 는 최근 PURCHASE_LIST_LIMIT 건).
            totalLots,
            recent: recentPurchases.map((p) => {
              const refund = p.stripePaymentId ? refundByPayment.get(p.stripePaymentId) : undefined
              return {
                amount: p.amount,
                remaining: p.remaining,
                source: p.source,
                expired: p.expired,
                createdAt: p.createdAt.toISOString(),
                stripePaymentId: p.stripePaymentId,
                refunded: Boolean(refund),
                refundReason: refund ? PACK_REFUND_REASON_LABEL[refund.reason] : null,
              }
            }),
          },
          timeline,
        } as Record<string, unknown>)
      } catch (err) {
        logger.error('[admin/users/:id] error', err)
        return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
      }
    },
    createAdminGuard({
      route: '/api/admin/users/[id]',
      limit: 60,
      windowSeconds: 60,
    })
  )

  return handler(request)
}
