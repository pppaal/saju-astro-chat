/**
 * 영구 저장되는 결제 길목(paywall) 이벤트 — 클라이언트·서버 공용 SSOT (DB/서버 의존 없음).
 *
 * /api/track/event 가 이 목록만 받아 FunnelEvent 테이블에 쌓고, 어드민 무료 퍼널 화면이
 * 미국 동부(ET) 하루 단위로 센다. 개인정보는 싣지 않는다 — 사람은 userId(로그인) 또는
 * 일별 회전 익명 해시(visitorId)로만, 경로는 pathname 만, 나머지는 고정 라벨뿐.
 */

export const FUNNEL_EVENT_TYPES = [
  /** 로그인 안내 모달이 열림 — context 로 어디서 막혔는지(상담·궁합·타로·그 외). */
  'login_prompt_shown',
  /** 인앱 브라우저(인스타·스레드 등)에서 Google 로그인을 누름 — 외부 브라우저로 넘겨야 하는 순간. */
  'inapp_google_blocked',
  /** 크레딧 소진(402) 안내 모달이 열림. */
  'credits_depleted_shown',
  /** 첫구매 스타터팩 제안이 화면에 보임(모달 또는 '무료 질문 1개 남음' 안내). */
  'starter_offer_shown',
  /** 스타터팩 제안을 누름. */
  'starter_offer_clicked',
  /** 결제 페이지(Stripe)로 보내기 직전(클라이언트). */
  'checkout_started',
  /** 결제 성공 페이지(/success)에 도착. */
  'checkout_returned_success',
] as const

export type FunnelEventType = (typeof FUNNEL_EVENT_TYPES)[number]

/** 로그인 안내 맥락 — loginPrompt.LoginPromptContext 와 같은 값. */
export const FUNNEL_EVENT_CONTEXTS = ['counselor', 'compatibility', 'tarot', 'generic'] as const
export type FunnelEventContext = (typeof FUNNEL_EVENT_CONTEXTS)[number]

/** source — 짧은 고정 라벨(어느 화면/버튼에서). 자유 텍스트 금지: 소문자·숫자·_·- 만. */
export const FUNNEL_EVENT_SOURCE_RE = /^[a-z0-9_-]{1,32}$/

/** 어드민 표의 사람이 읽는 라벨(ko). */
export const FUNNEL_EVENT_LABEL: Record<FunnelEventType, string> = {
  login_prompt_shown: '로그인 안내',
  inapp_google_blocked: '인앱 구글 막힘',
  credits_depleted_shown: '크레딧 소진',
  starter_offer_shown: '스타터 제안 노출',
  starter_offer_clicked: '스타터 클릭',
  checkout_started: '결제창 이동',
  checkout_returned_success: '결제 완료 도착',
}
