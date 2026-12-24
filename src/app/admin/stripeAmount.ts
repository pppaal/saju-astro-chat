/**
 * 어드민 화면용 Stripe 금액 표기. 자릿수 규칙은 손님 화면과 같다(stripeMoney.ts).
 */
import { formatStripeMoney } from '@/lib/payments/stripeMoney'

// Stripe 금액은 결제 통화의 최소 단위다(USD 999 = $9.99, KRW 999 = ₩999). 통화를
// 모르면 기호를 붙이지 않는다 — 예전엔 무조건 ₩ 를 붙여 $9.99 결제가 '₩999'로 보였다.
export function formatStripeAmount(minor: number, currency?: string): string {
  if (!currency) return `${minor.toLocaleString('ko-KR')} (최소 단위)`
  return formatStripeMoney(minor, currency, 'en')
}
