/**
 * 결제 길목 이벤트 비콘(클라이언트) — /api/track/event 로 보내 DB(FunnelEvent)에 영구 저장.
 *
 * trackFunnel(인메모리 카운터 + 같은 테이블)과 달리 '로그인 안내·크레딧 소진·스타터 제안·
 * 결제창 이동·결제 완료' 같은 유료 전환 단계만 받는다. best-effort — 실패해도 사용자
 * 흐름에 영향 없음. keepalive 라 결제창으로 이동하는 순간에도 전송이 끊기지 않는다.
 *
 * 개인정보 금지: 경로는 pathname 만(쿼리에 생년월일이 실릴 수 있음), 나머지는 고정 라벨.
 */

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
  try {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return
    const body: Record<string, string> = { type, path: window.location.pathname }
    if (opts.source) body.source = opts.source
    if (opts.context) body.context = opts.context
    if (opts.pack) body.pack = opts.pack
    void fetch('/api/track/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
      cache: 'no-store',
    }).catch(() => {})
  } catch {
    /* noop — tracking is non-critical */
  }
}
