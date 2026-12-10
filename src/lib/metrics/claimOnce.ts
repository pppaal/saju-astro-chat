/**
 * "이 키로는 한 번만" — 브라우저 localStorage 에 표시를 남겨 새로고침·재방문에도 같은
 * 일을 두 번 하지 않게 한다(예: 결제 성공 페이지의 이벤트 전송을 Stripe 세션 id 당 1회).
 *
 * 처음이면 true(표시를 남김), 이미 했으면 false. 저장소를 못 쓰는 환경(사생활 모드·
 * 차단)에서는 true — 전송이 중복될 수는 있어도 빠지지는 않게 한다.
 */
export function claimOnce(key: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true
    if (window.localStorage.getItem(key)) return false
    window.localStorage.setItem(key, '1')
    return true
  } catch {
    return true
  }
}
