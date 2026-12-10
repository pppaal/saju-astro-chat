// src/lib/analytics/ga4Purchase.ts
//
// /success 페이지 → GA4 'purchase' 이벤트. 결제 성공 페이지가 이미 가진 값만 쓴다:
//  - transaction_id = Stripe Checkout 세션 id(?session_id=, GA4 가 같은 id 를 중복 제거)
//  - value/currency = ?pack= 의 pricing.ts 정가(USD). Stripe 가 실제 청구한 금액을 새로
//    조회하지 않는다(돈 코드에 서버 호출 추가 금지). Stripe Price 가 USD·같은 금액인지는
//    어드민 '결제 설정 점검' 카드가 확인한다.
// 개인정보 없음: 이메일·이름·사용자 id 를 싣지 않는다.
// GA 가 꺼져 있거나(측정 ID 없음) 동의가 없으면 window.gtag 자체가 없어 아무것도 안 보낸다.
//
// 실결제 확인: 세션 id 형식이나 크레딧 잔액만으로는 결제를 증명하지 못한다(이미 크레딧이 많은
// 사용자가 /success?session_id=cs_live_아무거나&pack=… 을 손으로 열면 잔액 조건을 바로 통과).
// 그래서 기존 읽기 전용 /api/me/purchases 에 방금(30분 안) 지급된 이 팩의 실결제 행
// (source='purchase', amount=팩 크레딧)이 있을 때만 보내고, 그 행 id 당 1회로 묶는다.

import { CREDIT_PACKS, type CreditPackType } from '@/lib/config/pricing'

export const GA4_PURCHASE_CURRENCY = 'USD'

/** Stripe Checkout 세션 id 형식 — 손으로 친 값·다른 문자열은 보내지 않는다. */
const CHECKOUT_SESSION_RE = /^cs_(?:test|live)_[A-Za-z0-9]{8,200}$/

export interface Ga4PurchaseParams {
  transaction_id: string
  value: number
  currency: typeof GA4_PURCHASE_CURRENCY
  items: Array<{
    item_id: CreditPackType
    item_name: string
    item_category: 'credit_pack'
    price: number
    quantity: 1
  }>
}

/** 성공 페이지 쿼리 → GA4 purchase 파라미터. 세션 id·팩이 올바르지 않으면 null. */
export function buildGa4Purchase(
  sessionId: string | null | undefined,
  pack: string | null | undefined
): Ga4PurchaseParams | null {
  if (!sessionId || !CHECKOUT_SESSION_RE.test(sessionId)) return null
  if (!pack || !Object.prototype.hasOwnProperty.call(CREDIT_PACKS, pack)) return null
  const p = CREDIT_PACKS[pack as CreditPackType]
  const value = p.pricing.usd
  if (!Number.isFinite(value) || value <= 0) return null
  return {
    transaction_id: sessionId,
    value,
    currency: GA4_PURCHASE_CURRENCY,
    items: [
      {
        item_id: p.id,
        item_name: `${p.credits} credits`,
        item_category: 'credit_pack',
        price: value,
        quantity: 1,
      },
    ],
  }
}

/** 기기 안 중복 방지 키(세션 id 당 1회). */
export function ga4PurchaseOnceKey(transactionId: string): string {
  return `dp:ga4-purchase:${transactionId}`
}

/** 기기 안 중복 방지 키(실결제 행 id 당 1회) — 다른 가짜 세션 id 로 같은 결제를 또 세지 않게. */
export function ga4PurchaseRowOnceKey(rowId: string): string {
  return `dp:ga4-purchase-row:${rowId}`
}

/** 실결제 행이 '방금' 것으로 인정되는 창 — webhook 지급 → 성공 페이지 도착은 보통 수 초. */
export const GA4_PURCHASE_ROW_MAX_AGE_MS = 30 * 60 * 1000
/** 기기 시계가 조금 빠르거나 느려도 방금 행을 놓치지 않게 허용하는 미래 쪽 여유. */
const ROW_CLOCK_SKEW_MS = 5 * 60 * 1000

/**
 * /api/me/purchases 응답(봉투 data.purchases 또는 purchases) → 이 팩의 최근 실결제 행 id.
 * source='purchase' · amount=팩 크레딧 · createdAt 이 now 기준 30분 안. 없으면 null.
 */
export function findRecentPurchaseRowId(
  json: unknown,
  pack: string | null | undefined,
  now: Date = new Date()
): string | null {
  if (!pack || !Object.prototype.hasOwnProperty.call(CREDIT_PACKS, pack)) return null
  const credits = CREDIT_PACKS[pack as CreditPackType].credits
  const obj = (json ?? {}) as Record<string, unknown>
  const inner = (obj.data ?? obj) as Record<string, unknown>
  const rows = Array.isArray(inner.purchases) ? inner.purchases : []
  const nowMs = now.getTime()
  let best: { id: string; at: number } | null = null
  for (const r of rows as Array<Record<string, unknown>>) {
    if (!r || typeof r.id !== 'string' || !r.id) continue
    if (r.source !== 'purchase' || r.amount !== credits) continue
    const at = typeof r.createdAt === 'string' ? Date.parse(r.createdAt) : NaN
    if (!Number.isFinite(at)) continue
    if (at < nowMs - GA4_PURCHASE_ROW_MAX_AGE_MS || at > nowMs + ROW_CLOCK_SKEW_MS) continue
    if (!best || at > best.at) best = { id: r.id, at }
  }
  return best?.id ?? null
}

type Gtag = (...args: unknown[]) => void

/**
 * gtag 가 있으면 once 를 통과할 때만 보낸다. 보냈으면 true. gtag 가 아직 없으면(스크립트
 * 로딩 전·동의 없음) once 를 소모하지 않고 false — 호출 측이 잠시 뒤 다시 시도한다.
 */
export function sendGa4PurchaseOnce(
  params: Ga4PurchaseParams,
  deps: { gtag: Gtag | undefined; claim: (key: string) => boolean }
): 'sent' | 'duplicate' | 'no-gtag' {
  if (typeof deps.gtag !== 'function') return 'no-gtag'
  if (!deps.claim(ga4PurchaseOnceKey(params.transaction_id))) return 'duplicate'
  deps.gtag('event', 'purchase', params)
  return 'sent'
}
