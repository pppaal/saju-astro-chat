/**
 * 결제 길목 이벤트 비콘(클라이언트) — /api/track/event 로 보내 DB(FunnelEvent)에 영구 저장.
 *
 * trackFunnel(인메모리 카운터 + 같은 테이블)과 달리 '로그인 안내·크레딧 소진·스타터 제안·
 * 결제창 이동·결제 완료' 같은 유료 전환 단계만 받는다. 보내는 방법(best-effort · keepalive ·
 * 방문 수에서 뺀 기기는 안 보냄)은 analytics/postCount.
 *
 * 개인정보 금지: 경로는 pathname 만(쿼리에 생년월일이 실릴 수 있음), 나머지는 고정 라벨.
 */

import { postCount } from '@/lib/analytics/postCount'
import type { CreditPackType } from '@/lib/config/pricing'
import type { FunnelEventContext, FunnelEventType } from './funnelEventTypes'

export interface FunnelEventOptions {
  /** 어느 화면/버튼에서 — 소문자 라벨(예: 'modal_depleted', 'low_notice', 'pricing'). */
  source?: string
  /** login_prompt_shown 의 맥락. */
  context?: FunnelEventContext
  /** 결제 관련 이벤트의 팩 id. */
  pack?: CreditPackType
}

export function trackFunnelEvent(type: FunnelEventType, opts: FunnelEventOptions = {}): void {
  if (typeof window === 'undefined') return
  const body: Record<string, string> = { type, path: window.location.pathname }
  if (opts.source) body.source = opts.source
  if (opts.context) body.context = opts.context
  if (opts.pack) body.pack = opts.pack
  postCount('/api/track/event', body)
}
