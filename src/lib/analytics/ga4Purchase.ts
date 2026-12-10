// src/lib/analytics/ga4Purchase.ts
//
// /success 페이지 → GA4 'purchase' 이벤트. 결제 성공 페이지가 이미 가진 값만 쓴다:
//  - transaction_id = Stripe Checkout 세션 id(?session_id=, GA4 가 같은 id 를 중복 제거)
//  - value/currency = ?pack= 의 pricing.ts 정가(USD). Stripe 가 실제 청구한 금액을 새로
//    조회하지 않는다(돈 코드에 서버 호출 추가 금지). Stripe Price 가 USD·같은 금액인지는
//    어드민 '결제 설정 점검' 카드가 확인한다.
// 개인정보 없음: 이메일·이름·사용자 id 를 싣지 않는다.
// GA 가 꺼져 있거나(측정 ID 없음) 동의가 없으면 window.gtag 자체가 없어 아무것도 안 보낸다.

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
