/**
 * 한 화면에 한 번만 보내는 퍼널 이벤트 — '보임' 류(calendar.shown · year.preview_view ·
 * calendar.form_view · year.form_view)는 다시 그리기(시계 바꾸기 · router.refresh · 리마운트)마다
 * 또 세면 안 된다. 같은 key 로 이 탭에서 이미 보냈으면 건너뛴다.
 *
 * key 는 브라우저 메모리에만 있다(보내지 않는다) — 주소처럼 출생 쿼리가 섞인 값을 써도 밖으로 나가지
 * 않는다. 보내는 것은 trackFunnel 과 똑같이 이벤트 이름뿐이고, 모으는 규칙(동의 · 저장)도 같다.
 */
import { trackFunnel, type FunnelEvent } from './trackFunnel'

const sent = new Set<string>()

export function trackFunnelOnce(event: FunnelEvent, key: string): void {
  const k = `${event}\u0000${key}`
  if (sent.has(k)) return
  sent.add(k)
  trackFunnel(event)
}

/** 지금 화면의 key — 경로 + 쿼리(브라우저 안에서만 쓴다). */
export function currentViewKey(): string {
  if (typeof window === 'undefined') return ''
  return `${window.location.pathname}${window.location.search}`
}

/** 테스트 전용 — 보낸 기록을 비운다. */
export function resetFunnelOnceForTests(): void {
  sent.clear()
}
