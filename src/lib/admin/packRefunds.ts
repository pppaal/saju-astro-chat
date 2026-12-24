/**
 * 크레딧팩 환불 집합(어드민 리포팅 전용, 읽기 전용).
 *
 * 크레딧팩 환불은 세 경로가 각자 다른 reason 으로 원장(CreditTransaction)에
 * REVOKE 를 남긴다.
 *   - Stripe 대시보드 환불 → charge.refunded 웹훅 → revokeBonusCreditPurchase: 'stripe_refund'
 *   - 어드민 환불(/admin/credits)                → claimBonusPurchaseForRefund: 'admin_refund'
 *   - 고객 셀프 환불(프로필 결제 내역)            → claimBonusPurchaseForRefund: 'self_refund'
 * 어드민·셀프 환불은 Stripe 호출 전에 lot 을 만료시키므로, 뒤이어 오는
 * charge.refunded 웹훅은 expired 조기 반환으로 아무것도 기록하지 않는다. 그래서
 * 'stripe_refund' 만 보면 어드민·셀프 환불이 통째로 빠진다.
 *
 * Stripe 환불이 실패해 claim 을 되돌린 경우엔 같은 sourceRef 로
 * '*_refund_rollback' GRANT 가 남는다 → REVOKE 수 − 롤백 수 > 0 인 결제만 환불.
 * 'referral_reversed_on_refund' 는 환불의 부수효과(추천 보상 회수)라 돈이 아니므로
 * 제외한다.
 *
 * 회수할 잔여가 0 이었던 환불(전부 쓴 팩)은 REVOKE 원장이 안 남는다. 어드민
 * 환불은 성공 시 AdminAuditLog(refund_credit_pack, success)가 항상 남으므로 그걸로
 * 보충한다. 다 쓴 팩의 Stripe 대시보드·셀프 환불은 원장에 흔적이 없어 여기서
 * 잡을 수 없다(셀프 환불은 미사용 팩만 허용되므로 사실상 Stripe 대시보드 경로만 해당).
 */

import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'

export const PACK_REFUND_REASONS = ['stripe_refund', 'admin_refund', 'self_refund'] as const
export type PackRefundReason = (typeof PACK_REFUND_REASONS)[number]
export const PACK_REFUND_ROLLBACK_REASONS = [
  'admin_refund_rollback',
  'self_refund_rollback',
] as const

export const PACK_REFUND_REASON_LABEL: Record<PackRefundReason, string> = {
  stripe_refund: 'Stripe 대시보드 환불',
  admin_refund: '관리자 환불',
  self_refund: '고객 셀프 환불',
}

export interface PackRefundActual {
  originalAmount: number
  refundAmount: number
  feeWithheld: number
  /** 소문자 ISO. */
  currency?: string
}

export interface PackRefund {
  paymentId: string
  reason: PackRefundReason
  /** 마지막 환불(REVOKE 또는 감사 로그) 시각. */
  refundedAt: Date
  /** 환불로 회수한 크레딧(이미 쓴 만큼은 회수 불가라 팩 크기보다 작을 수 있음). */
  creditsRevoked: number
  /** 원구매 팩 크레딧 수(원구매 행이 없으면 null). */
  packCredits: number | null
  /** 원구매 유저. */
  userId: string | null
  /** 크레딧은 거뒀고, 돈이 나갔는지는 Stripe 답을 기다린다. */
  open: boolean
  /**
   * 어드민 환불만: 감사 로그에 남은 실제 Stripe 금액(통화의 최소 단위). 통화 칸이
   * 없는 옛 기록은 정산 금액이라 결제 통화와 다를 수 있다.
   */
  actual?: PackRefundActual
}

export interface FindPackRefundsOptions {
  /** 이 시각 이후에 처리된 환불만. */
  since?: Date
  /** 이 결제(stripePaymentId)들로 한정. */
  paymentIds?: string[]
}

function isReason(r: string): r is PackRefundReason {
  return (PACK_REFUND_REASONS as readonly string[]).includes(r)
}

function field(meta: Prisma.JsonValue | null, key: string): unknown {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return undefined
  return (meta as Record<string, unknown>)[key]
}

function numField(meta: Prisma.JsonValue | null, key: string): number | null {
  const v = field(meta, key)
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function textField(meta: Prisma.JsonValue | null, key: string): string | null {
  const v = field(meta, key)
  return typeof v === 'string' && v ? v : null
}

/**
 * 환불된 크레딧팩 결제를 stripePaymentId → PackRefund 로 돌려준다.
 * 롤백된 환불 시도는 제외한다.
 */
export async function findPackRefunds(
  opts: FindPackRefundsOptions = {}
): Promise<Map<string, PackRefund>> {
  const out = new Map<string, PackRefund>()
  if (opts.paymentIds && opts.paymentIds.length === 0) return out

  const refFilter: Prisma.StringNullableFilter = opts.paymentIds
    ? { in: opts.paymentIds }
    : { not: null }
  const timeFilter = opts.since ? { createdAt: { gte: opts.since } } : {}

  const [windowRevokes, audits] = await Promise.all([
    prisma.creditTransaction.findMany({
      where: {
        type: 'REVOKE',
        reason: { in: [...PACK_REFUND_REASONS] },
        sourceRef: refFilter,
        ...timeFilter,
      },
      select: { sourceRef: true },
    }),
    prisma.adminAuditLog.findMany({
      where: {
        action: 'refund_credit_pack',
        success: true,
        targetId: refFilter,
        ...timeFilter,
      },
      select: { targetId: true, createdAt: true, metadata: true },
    }),
  ])

  const refs = Array.from(
    new Set(
      [...windowRevokes.map((t) => t.sourceRef), ...audits.map((a) => a.targetId)].filter(
        (x): x is string => Boolean(x)
      )
    )
  )
  if (refs.length === 0) return out

  // 같은 결제의 전체 환불·롤백 이력(기간 무관) — "환불 후 롤백 후 재환불" 도 정확히.
  const [history, purchases] = await Promise.all([
    prisma.creditTransaction.findMany({
      where: {
        sourceRef: { in: refs },
        OR: [
          { type: 'REVOKE', reason: { in: [...PACK_REFUND_REASONS] } },
          { type: 'GRANT', reason: { in: [...PACK_REFUND_ROLLBACK_REASONS] } },
        ],
      },
      select: {
        sourceRef: true,
        type: true,
        reason: true,
        amount: true,
        createdAt: true,
        metadata: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.bonusCreditPurchase.findMany({
      where: { stripePaymentId: { in: refs } },
      select: { stripePaymentId: true, amount: true, userId: true },
    }),
  ])
  const purchaseByRef = new Map(purchases.map((p) => [p.stripePaymentId as string, p]))

  const tally = new Map<
    string,
    {
      revokes: number
      rollbacks: number
      credits: number
      reason?: PackRefundReason
      at?: Date
      open?: boolean
    }
  >()
  for (const t of history) {
    if (!t.sourceRef) continue
    const cur = tally.get(t.sourceRef) ?? { revokes: 0, rollbacks: 0, credits: 0 }
    if (t.type === 'REVOKE' && isReason(t.reason)) {
      cur.revokes += 1
      cur.credits += Math.abs(t.amount)
      cur.reason = t.reason
      cur.at = t.createdAt
      cur.open = field(t.metadata, 'stripeRefund') === 'open'
    } else if (t.type === 'GRANT') {
      cur.rollbacks += 1
      cur.credits -= Math.abs(t.amount)
    }
    tally.set(t.sourceRef, cur)
  }

  for (const [ref, t] of tally) {
    if (t.revokes <= t.rollbacks || !t.reason || !t.at) continue
    if (opts.since && t.at < opts.since) continue
    const p = purchaseByRef.get(ref)
    out.set(ref, {
      paymentId: ref,
      reason: t.reason,
      refundedAt: t.at,
      creditsRevoked: Math.max(0, t.credits),
      packCredits: p?.amount ?? null,
      userId: p?.userId ?? null,
      open: t.open ?? false,
    })
  }

  // 어드민 환불 감사 로그 — 실제 금액을 붙이고, 회수 0(REVOKE 없음) 환불도 보충.
  for (const a of audits) {
    if (!a.targetId) continue
    const original = numField(a.metadata, 'originalAmount')
    const refunded = numField(a.metadata, 'refundAmount')
    const fee = numField(a.metadata, 'feeWithheld')
    const currency = textField(a.metadata, 'currency')
    const actual: PackRefundActual | undefined =
      original !== null && refunded !== null
        ? {
            originalAmount: original,
            refundAmount: refunded,
            feeWithheld: fee ?? 0,
            ...(currency ? { currency } : {}),
          }
        : undefined
    const existing = out.get(a.targetId)
    if (existing) {
      if (existing.reason === 'admin_refund' && actual) existing.actual = actual
      continue
    }
    const p = purchaseByRef.get(a.targetId)
    out.set(a.targetId, {
      paymentId: a.targetId,
      reason: 'admin_refund',
      refundedAt: a.createdAt,
      creditsRevoked: numField(a.metadata, 'creditsRevoked') ?? 0,
      packCredits: p?.amount ?? null,
      userId: p?.userId ?? null,
      open: false,
      ...(actual ? { actual } : {}),
    })
  }

  return out
}
