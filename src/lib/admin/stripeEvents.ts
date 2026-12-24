/**
 * Stripe 웹훅 이벤트 로그(StripeEventLog) 읽기용 분류 — 어드민 웹훅 모니터 전용.
 *
 * StripeEventLog 행은 "현재 처리 상태 + 중복 방지 락"이다. 웹훅은 처리 시작 전에
 * success=false 로 행을 만들고, 성공하면 success=true·errorMsg=null 로 덮는다
 * (metadata 는 건드리지 않음). 실패하면 errorMsg 와 metadata.error 를 쓴다.
 * 그래서:
 *   - success=false + errorMsg 있음   → 실패(재시도 대기 또는 포기)
 *   - success=false + errorMsg 없음   → 처리 중이거나, 처리 도중 함수가 죽어 멈춘 행
 *   - success=true  + metadata.error → 한 번 실패했다가 재시도로 성공(복구됨)
 *
 * 처리 대상 타입은 /api/webhook/stripe 의 switch 와 같아야 한다(가드 테스트가
 * 소스를 읽어 확인). 그 밖의 타입은 default 분기에서 경고만 남기고 성공으로
 * 기록되므로 "처리 성공"이 아니라 "무시됨"으로 따로 센다.
 */

export const HANDLED_STRIPE_EVENT_TYPES = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'charge.refunded',
] as const

/** 결제 완료(크레딧 지급) 이벤트 — 실패가 남아 있으면 "결제했는데 크레딧 없음" 후보. */
export const CHECKOUT_EVENT_TYPES = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
] as const

/** success=false·errorMsg 없음 행을 "처리 중"이 아니라 "중단됨"으로 보는 기준. */
export const STUCK_AFTER_MS = 10 * 60 * 1000
/** 결제 완료 이벤트 실패가 이만큼 지나도 그대로면 결제 복구 확인 대상으로 올린다. */
export const PAID_NO_CREDIT_AFTER_MS = 60 * 60 * 1000

export function isHandledStripeEventType(type: string): boolean {
  return (HANDLED_STRIPE_EVENT_TYPES as readonly string[]).includes(type)
}

export function isCheckoutEventType(type: string): boolean {
  return (CHECKOUT_EVENT_TYPES as readonly string[]).includes(type)
}

/** 분쟁(차지백) 이벤트 — 웹훅 코드가 처리하지 않으므로 Stripe 에서 직접 대응해야 한다. */
export function isDisputeEventType(type: string): boolean {
  return type.startsWith('charge.dispute.')
}

export type WebhookFailureStatus = 'failed' | 'processing' | 'stuck'

export function classifyFailure(
  row: { errorMsg: string | null; processedAt: Date },
  now: Date
): WebhookFailureStatus {
  if (row.errorMsg) return 'failed'
  return now.getTime() - row.processedAt.getTime() > STUCK_AFTER_MS ? 'stuck' : 'processing'
}

/** 원시 오류 메시지 → 화면에 그대로 쓰는 쉬운 한 문장. 모르는 오류는 null. */
export function explainWebhookError(msg: string | null): string | null {
  if (!msg) return null
  if (/P1001|can't reach database|ECONNREFUSED/i.test(msg))
    return '저장하는 곳과 잠깐 연결되지 않았어요. Stripe가 다시 보내면 풀릴 수 있어요.'
  if (/P2024|connection pool|ECHECKOUTTIMEOUT/i.test(msg))
    return '저장하는 곳이 너무 바빴어요. Stripe가 다시 보내면 풀릴 수 있어요.'
  if (/P2034|deadlock|write conflict/i.test(msg))
    return '두 가지를 한꺼번에 저장하다가 부딪혔어요. 잠깐 생기는 일이에요.'
  if (/timed? ?out|ETIMEDOUT/i.test(msg))
    return '너무 오래 걸려서 멈췄어요. 잠깐 생긴 일일 수 있어요.'
  if (/metadata|creditPack|userId/i.test(msg))
    return '결제에 붙은 정보가 잘못됐어요. 저절로 풀리지 않으니 직접 확인해 주세요.'
  return null
}
