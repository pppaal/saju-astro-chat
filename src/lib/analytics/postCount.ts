/**
 * 방문·단계 비콘을 보내는 한 곳 — VisitorBeacon · trackFunnel · trackFunnelEvent 가 쓴다.
 *
 * "이 기기는 방문 수에서 빼기" 표시가 있으면 아무것도 보내지 않는다. 자동으로 조종되는 브라우저
 * (Playwright 등 — 우리 점검)는 그렇다고 알려 서버가 세지 않게 한다.
 *
 * best-effort: 실패해도 화면에 영향이 없고, keepalive 라 다른 화면으로 넘어가는 순간에도 간다.
 */

import { isDeviceUncounted, TEST_BROWSER_HEADER } from './countMark'

export function postCount(
  url: '/api/track/visit' | '/api/track/event' | '/api/track/funnel',
  body: Record<string, unknown>
): void {
  if (isDeviceUncounted()) return
  try {
    void fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(navigator.webdriver ? { [TEST_BROWSER_HEADER]: '1' } : {}),
      },
      body: JSON.stringify(body),
      keepalive: true,
      cache: 'no-store',
    }).catch(() => {})
  } catch {
    /* noop — tracking is non-critical */
  }
}
