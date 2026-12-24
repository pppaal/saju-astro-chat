/**
 * Stripe 가 보내는 알림 종류의 쉬운 이름. 화면에는 이 이름을 보이고, 원래 이름
 * (checkout.session.completed 같은 영문)은 표의 title 에만 남긴다.
 */
const EVENT_KIND_NAME: Record<string, string> = {
  'checkout.session.completed': '결제 완료',
  'checkout.session.async_payment_succeeded': '결제 완료 (나중에 확인됨)',
  'checkout.session.async_payment_failed': '결제 실패 (나중에 확인됨)',
  'checkout.session.expired': '결제하지 않고 시간이 지난 결제창',
  'payment_intent.created': '결제 시작',
  'payment_intent.succeeded': '결제 성공',
  'payment_intent.payment_failed': '결제 실패',
  'payment_intent.canceled': '결제 취소',
  'charge.succeeded': '카드 결제 성공',
  'charge.failed': '카드 결제 실패',
  'charge.updated': '결제 정보 바뀜',
  'charge.refunded': '환불',
  'charge.refund.updated': '환불 상태 바뀜',
  'refund.created': '환불 시작',
  'refund.updated': '환불 상태 바뀜',
  'refund.failed': '환불 실패',
  'charge.dispute.created': '분쟁 시작',
  'charge.dispute.updated': '분쟁 내용 바뀜',
  'charge.dispute.closed': '분쟁 끝남',
  'charge.dispute.funds_withdrawn': '분쟁으로 돈이 빠져나감',
  'charge.dispute.funds_reinstated': '분쟁으로 나간 돈이 돌아옴',
  'customer.created': '새 고객 정보',
  'customer.updated': '고객 정보 바뀜',
}

/** 처음 보는 종류는 앞부분으로 무엇에 관한 알림인지만 말한다. */
const EVENT_GROUP_NAME: [prefix: string, name: string][] = [
  ['charge.dispute.', '분쟁 관련 알림'],
  ['refund.', '환불 관련 알림'],
  ['checkout.', '결제창 관련 알림'],
  ['payment_', '결제 관련 알림'],
  ['charge.', '결제 관련 알림'],
  ['customer.', '고객 정보 관련 알림'],
  ['payout.', '입금 관련 알림'],
]

export function eventKindName(type: string): string {
  return (
    EVENT_KIND_NAME[type] ??
    EVENT_GROUP_NAME.find(([prefix]) => type.startsWith(prefix))?.[1] ??
    '그 밖의 알림'
  )
}
