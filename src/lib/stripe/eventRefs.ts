/**
 * Stripe 결제 완료 이벤트의 결제 식별자(checkout session id, payment intent id)를
 * StripeEventLog.metadata 에 남기고 다시 읽는 공용 키 — 기록 전용, 돈 로직 없음.
 *
 * 웹훅이 결제 완료 이벤트 처리에 실패하면 이 둘을 실패 행 metadata 에 함께 적는다.
 * 어드민 웹훅 모니터는 그걸로 "그 뒤 크레딧이 들어갔는지"(다른 이벤트 id 로 온
 * Stripe 재시도, 어드민 결제 복구)를 확인해, 이미 복구된 실패를 '결제했는데
 * 크레딧 없음' 후보에서 뺀다. 이 기록이 생기기 전의 실패 행엔 식별자가 없다.
 */

export interface CheckoutRefs {
  sessionId?: string
  paymentIntentId?: string
}

const CHECKOUT_TYPES = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
])

function str(v: unknown, prefix: string): string | undefined {
  return typeof v === 'string' && v.startsWith(prefix) && v.length <= 255 ? v : undefined
}

/**
 * 웹훅 이벤트 → 실패 기록에 붙일 결제 식별자. 결제 완료 이벤트가 아니거나 값이
 * 없으면 빈 객체. 어떤 입력에도 throw 하지 않는다(실패 기록 경로에서 쓰므로).
 */
export function checkoutRefsForLog(event: {
  type?: unknown
  data?: { object?: unknown } | null
}): CheckoutRefs {
  if (typeof event?.type !== 'string' || !CHECKOUT_TYPES.has(event.type)) return {}
  const obj = event.data?.object
  if (!obj || typeof obj !== 'object') return {}
  const o = obj as { id?: unknown; payment_intent?: unknown }
  const pi =
    o.payment_intent && typeof o.payment_intent === 'object'
      ? (o.payment_intent as { id?: unknown }).id
      : o.payment_intent
  const out: CheckoutRefs = {}
  const sessionId = str(o.id, 'cs_')
  const paymentIntentId = str(pi, 'pi_')
  if (sessionId) out.sessionId = sessionId
  if (paymentIntentId) out.paymentIntentId = paymentIntentId
  return out
}

/** StripeEventLog.metadata → 기록된 결제 식별자(없으면 빈 객체). */
export function readCheckoutRefs(metadata: unknown): CheckoutRefs {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {}
  const m = metadata as Record<string, unknown>
  const out: CheckoutRefs = {}
  const sessionId = str(m.sessionId, 'cs_')
  const paymentIntentId = str(m.paymentIntentId, 'pi_')
  if (sessionId) out.sessionId = sessionId
  if (paymentIntentId) out.paymentIntentId = paymentIntentId
  return out
}
