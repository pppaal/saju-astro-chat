/**
 * Admin Revenue & Credit-economy API
 *
 * GET /api/admin/revenue?days=N
 *
 * 매출(정가 기준 추정)과 크레딧 경제(발행/소비/만료/잔여)를 한 번에 반환한다.
 * StripeEventLog·BonusCreditPurchase 엔 결제 금액·통화 컬럼이 없어, 구매 크레딧
 * 수량을 pricing.ts 의 팩 정가로 환산해 매출을 추정한다(라벨에 "추정" 명시).
 * 고객 화면(EN 전용 /pricing)은 USD 정가를 보여주므로 USD(센트)를 주 지표로,
 * 같은 팩의 KRW 정가를 보조로 함께 돌려준다. 실제 청구 통화·금액은 env 의 Stripe
 * Price 설정을 따르므로 Stripe 대시보드와 정확히 일치하지 않을 수 있다.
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
import { CREDIT_PACKS, BASE_CREDIT_PRICE_KRW } from '@/lib/config/pricing'
import { findPackRefunds, PACK_REFUND_REASON_LABEL, type PackRefund } from '@/lib/admin/packRefunds'
import {
  BUSINESS_TZ_LABEL,
  kstDayKey,
  kstDayKeys,
  kstStartOfDay,
  kstWindowStart,
} from '@/lib/admin/businessDay'

export const dynamic = 'force-dynamic'

// 구매 크레딧 수량 → 팩 정가(KRW / USD 센트). 정확히 일치하는 팩이 있으면 그
// 가격, 없으면(과거 정책 등) 기본 단가(mini 팩 단가)로 보수적 추정 — 이런 건은
// unmatchedCount 로 따로 알려 화면이 "기타 N건은 단가 추정"이라고 밝힌다.
const PACK_BY_CREDITS = new Map(Object.values(CREDIT_PACKS).map((p) => [p.credits, p]))
const BASE_USD_CENTS_PER_CREDIT = (CREDIT_PACKS.mini.pricing.usd * 100) / CREDIT_PACKS.mini.credits
function creditsToKrw(credits: number): number {
  return PACK_BY_CREDITS.get(credits)?.pricing.krw ?? credits * BASE_CREDIT_PRICE_KRW
}
function creditsToUsdCents(credits: number): number {
  const p = PACK_BY_CREDITS.get(credits)
  return p ? Math.round(p.pricing.usd * 100) : Math.round(credits * BASE_USD_CENTS_PER_CREDIT)
}
/**
 * 환불 1건을 매출에서 뺄 금액(USD 센트·원화).
 *
 * 어드민 환불은 감사 로그에 실제 Stripe 금액(결제 통화 최소 단위, 통화 미기록)이
 * 남는다(actual). 원결제 금액이 그 팩의 USD 정가(센트)와 같으면 USD 결제로 보고
 * 실제 환불액을 그대로 쓴다(수수료를 뺀 부분 환불이라 정가보다 작다). 다르면(다른
 * 통화·할인) 환불 비율(환불액 ÷ 원결제액)만 정가에 적용한다 — 추정. 원화도 같은
 * 규칙(원결제가 원화 정가와 같을 때만 실제 금액). 실제 금액이 없는 환불(Stripe
 * 대시보드·셀프 환불)은 정가 그대로 — 추정.
 */
function refundValue(r: PackRefund): { usdCents: number; krw: number; usdEstimated: boolean } {
  const credits = r.packCredits ?? r.creditsRevoked
  const listUsd = creditsToUsdCents(credits)
  const listKrw = creditsToKrw(credits)
  const a = r.actual
  if (!a || !(a.originalAmount > 0) || !(a.refundAmount >= 0)) {
    return { usdCents: listUsd, krw: listKrw, usdEstimated: true }
  }
  const share = Math.min(1, a.refundAmount / a.originalAmount)
  const usdExact = a.originalAmount === listUsd
  return {
    usdCents: usdExact ? a.refundAmount : Math.round(listUsd * share),
    krw: a.originalAmount === listKrw ? a.refundAmount : Math.round(listKrw * share),
    usdEstimated: !usdExact,
  }
}

function packLabel(credits: number): string {
  const p = PACK_BY_CREDITS.get(credits)
  return p ? `${p.id} (${credits})` : `기타 (${credits})`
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
      const now = new Date()
      // "오늘"·"최근 N일"·일별 버킷 모두 한국시간(KST) 달력일 기준. 윈도 =
      // 오늘 포함 N개의 KST 날짜(N−1일 전 KST 자정부터) — 롤링 N×24h 였을 땐
      // 첫날 일부 구매가 차트 버킷 밖으로 빠져 차트·CSV 합계가 상단과 어긋났다.
      const since = kstWindowStart(days, now)
      const startOfToday = kstStartOfDay(now)

      // 실결제 표식. source 기본값이 'purchase' 라 신뢰 불가 →
      // Stripe 결제 표식(stripePaymentId)이 있는 행만 '구매'로 본다.
      const paidWhere = { stripePaymentId: { not: null } }

      const [windowPurchases, economy, consumeAgg, windowRefunds] = await Promise.all([
        // 기간 내 실결제 구매 (일별·팩별·매출 추정용)
        prisma.bonusCreditPurchase.findMany({
          where: { ...paidWhere, createdAt: { gte: since } },
          select: { amount: true, createdAt: true },
        }),
        // 크레딧 경제 스냅샷(전체 기간): 발행/잔여/만료
        Promise.all([
          prisma.bonusCreditPurchase.aggregate({
            where: paidWhere,
            _sum: { amount: true },
          }),
          prisma.bonusCreditPurchase.aggregate({
            where: { stripePaymentId: null },
            _sum: { amount: true },
          }),
          // 미사용 잔여 = 실제로 쓸 수 있는 lot(만료 표시 전 + 만료시각 전)만.
          // 유료(환불 위험 부채)와 무료(보너스·추천·지급)를 나눠 홈의
          // "미사용 구매 크레딧"(유료) 과 같은 정의를 쓴다. expiresAt 을 안 보면
          // 만료 크론(15:00 UTC) 전까지 이미 만료된 lot 이 잔여로 남았다.
          prisma.bonusCreditPurchase.aggregate({
            where: { ...paidWhere, expired: false, expiresAt: { gt: now } },
            _sum: { remaining: true },
          }),
          prisma.bonusCreditPurchase.aggregate({
            where: { stripePaymentId: null, expired: false, expiresAt: { gt: now } },
            _sum: { remaining: true },
          }),
          prisma.bonusCreditPurchase.aggregate({
            where: { expired: true },
            _sum: { remaining: true },
          }),
        ]),
        // 기간 내 소비(CONSUME = 음수)와 서비스 오류 환급(REFUND = 양수) 합계 —
        // 순소비 = 소비 − 오류 환급.
        Promise.all([
          prisma.creditTransaction.aggregate({
            where: { type: 'CONSUME', createdAt: { gte: since } },
            _sum: { amount: true },
          }),
          prisma.creditTransaction.aggregate({
            where: { type: 'REFUND', createdAt: { gte: since } },
            _sum: { amount: true },
          }),
        ]),
        // 기간 내 크레딧팩 환불 — Stripe 대시보드·관리자·고객 셀프 환불 전부.
        // (예전엔 reason='stripe_refund' 만 봐서 관리자·셀프 환불이 순매출에서
        // 빠졌다. 기준은 @/lib/admin/packRefunds 참고. type='REFUND' 는 서비스
        // 실패 시 크레딧을 되돌려주는 별개 개념이라 매출 환불 아님 → 제외.)
        findPackRefunds({ since }),
      ])

      const [paidAgg, freeAgg, outstandingPaidAgg, outstandingFreeAgg, expiredAgg] = economy
      const outstandingPaid = outstandingPaidAgg._sum.remaining ?? 0
      const outstandingFree = outstandingFreeAgg._sum.remaining ?? 0
      const consumedGross = Math.abs(consumeAgg[0]._sum.amount ?? 0)
      const serviceRefunded = Math.abs(consumeAgg[1]._sum.amount ?? 0)

      // 환불액을 매출에서 차감해 순매출(net)을 낸다. 실제 Stripe 환불액이 있으면
      // 그것(refundValue), 없으면 원구매 팩 정가(원구매 행이 없으면 회수 크레딧).
      const refundList = Array.from(windowRefunds.values())
      const refundValues = new Map(refundList.map((r) => [r.paymentId, refundValue(r)]))
      let refundedKrw = 0
      let refundedUsdCents = 0
      let refundedUsdCentsEstimated = 0
      for (const v of refundValues.values()) {
        refundedKrw += v.krw
        refundedUsdCents += v.usdCents
        if (v.usdEstimated) refundedUsdCentsEstimated += 1
      }
      const creditsRefunded = refundList.reduce((s, r) => s + r.creditsRevoked, 0)

      // 일별 매출 (빈 날도 0 으로 채움) — 윈도와 같은 KST 날짜 N개, 오늘이 마지막.
      const dailyMap = new Map<string, { krw: number; usdCents: number; count: number }>()
      for (const k of kstDayKeys(days, now)) dailyMap.set(k, { krw: 0, usdCents: 0, count: 0 })
      const packMap = new Map<number, { count: number; krw: number; usdCents: number }>()
      let windowKrw = 0
      let todayKrw = 0
      let windowUsdCents = 0
      let todayUsdCents = 0
      let unmatchedCount = 0
      for (const p of windowPurchases) {
        const krw = creditsToKrw(p.amount)
        const usdCents = creditsToUsdCents(p.amount)
        if (!PACK_BY_CREDITS.has(p.amount)) unmatchedCount += 1
        windowKrw += krw
        windowUsdCents += usdCents
        if (p.createdAt >= startOfToday) {
          todayKrw += krw
          todayUsdCents += usdCents
        }
        const k = kstDayKey(p.createdAt)
        const cur = dailyMap.get(k)
        if (cur) {
          cur.krw += krw
          cur.usdCents += usdCents
          cur.count += 1
        }
        const pk = packMap.get(p.amount) || { count: 0, krw: 0, usdCents: 0 }
        pk.count += 1
        pk.krw += krw
        pk.usdCents += usdCents
        packMap.set(p.amount, pk)
      }

      return apiSuccess({
        rangeDays: days,
        // 일·윈도 경계 기준(화면 표기용).
        timeZone: BUSINESS_TZ_LABEL,
        since: since.toISOString(),
        revenue: {
          windowKrw, // 총매출(추정, 환불 전)
          netKrw: windowKrw - refundedKrw, // 순매출 = 총매출 − 기간 내 환불액
          refundedKrw, // 기간 내 환불 처리된 결제의 정가 합(추정)
          todayKrw,
          // USD 정가 기준(센트) — 고객이 보는 가격표 기준 주 지표.
          windowUsdCents,
          netUsdCents: windowUsdCents - refundedUsdCents,
          refundedUsdCents,
          // 환불액 중 실제 Stripe 금액이 아니라 정가·비율로 추정한 건수(화면 '추정' 표기).
          refundedUsdCentsEstimated,
          todayUsdCents,
          purchaseCount: windowPurchases.length,
          // 현재 팩 크기와 안 맞아 기본 단가로 추정한 구매 건수.
          unmatchedCount,
          daily: Array.from(dailyMap.entries()).map(([date, v]) => ({
            date,
            usdCents: v.usdCents,
            krw: v.krw,
            count: v.count,
          })),
          byPack: Array.from(packMap.entries())
            .map(([credits, v]) => ({
              pack: packLabel(credits),
              credits,
              count: v.count,
              usdCents: v.usdCents,
              krw: v.krw,
            }))
            .sort((a, b) => b.usdCents - a.usdCents),
        },
        credits: {
          issuedPaid: paidAgg._sum.amount ?? 0,
          issuedFree: freeAgg._sum.amount ?? 0,
          // 순소비(기간) = 소비 − 서비스 오류로 돌려준 크레딧
          consumed: Math.max(0, consumedGross - serviceRefunded),
          consumedGross,
          serviceRefunded,
          // 미사용 잔여(쓸 수 있는 lot) — 유료 + 무료
          outstanding: outstandingPaid + outstandingFree,
          outstandingPaid,
          outstandingFree,
          expiredLost: expiredAgg._sum.remaining ?? 0,
        },
        // 기간 내 크레딧팩 환불 — count=환불 건수, usdCents·krw=순매출에서 뺀 환불액,
        // creditsRefunded=회수 크레딧. items 는 건별 상세(관리자 환불은 감사 로그의
        // 실제 Stripe 금액(최소 단위, 통화 미기록)을 actual 로 함께 싣는다).
        refunds: {
          count: refundList.length,
          krw: refundedKrw,
          usdCents: refundedUsdCents,
          usdEstimatedCount: refundedUsdCentsEstimated,
          creditsRefunded,
          items: refundList
            .sort((a, b) => b.refundedAt.getTime() - a.refundedAt.getTime())
            .map((r) => ({
              paymentId: r.paymentId,
              reason: r.reason,
              reasonLabel: PACK_REFUND_REASON_LABEL[r.reason],
              refundedAt: r.refundedAt.toISOString(),
              packCredits: r.packCredits,
              creditsRevoked: r.creditsRevoked,
              // 순매출에서 뺀 환불액(refundValue) — usdEstimated 면 정가·비율 추정.
              krw: refundValues.get(r.paymentId)?.krw ?? 0,
              usdCents: refundValues.get(r.paymentId)?.usdCents ?? 0,
              usdEstimated: refundValues.get(r.paymentId)?.usdEstimated ?? true,
              listUsdCents: creditsToUsdCents(r.packCredits ?? r.creditsRevoked),
              actual: r.actual ?? null,
            })),
        },
      } as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/revenue] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({ route: '/api/admin/revenue', limit: 30, windowSeconds: 60 })
)
