/**
 * 클라이언트 퍼널 비콘 — 무료 리포트 결과 화면/CTA 클릭처럼 서버 카운터를 직접
 * 못 부르는 클라 컴포넌트에서 호출한다. /api/track/funnel 이 화이트리스트된
 * 이벤트만 받아 `funnel.<event>` 카운터로 집계한다.
 *
 * best-effort: 실패해도 사용자 흐름에 영향 없음. keepalive 로 네비게이션 직전
 * (CTA 클릭→이동)에도 전송이 끊기지 않게 한다.
 *
 * 라벨(선택)은 이벤트마다 허용된 키만 받는다(FUNNEL_EVENT_LABELS) — 팩 id · 표면 ·
 * 장수 같은 고정 값뿐이고, 사용자 텍스트 · 출생 정보 · 이메일은 타입상 실을 수 없다.
 * 쿠키 · 식별자 없이 익명 카운터만 올리므로 기존 퍼널 이벤트와 같은 경로로 보낸다.
 */

// 이벤트 allowlist 는 funnelEvents.ts 한 곳 — 서버 라우트의 z.enum 과 같은 배열에서 나온 타입.
import type { FunnelEvent, FunnelLabelsFor } from './funnelEvents'

export type { FunnelEvent }

export function trackFunnel<E extends FunnelEvent>(
  event: E,
  ...labels: [FunnelLabelsFor<E>] extends [never] ? [] : [labels?: FunnelLabelsFor<E>]
): void {
  try {
    void fetch('/api/track/funnel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...((labels as unknown[])[0] ?? {}), event }),
      keepalive: true,
      cache: 'no-store',
    }).catch(() => {})
  } catch {
    /* noop — tracking is non-critical */
  }
}
