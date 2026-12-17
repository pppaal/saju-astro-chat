// 로그인 의도 신호 — "사용자가 로그인(또는 로그인이 필요한 구매)을 눌렀다".
//
// 인앱 브라우저(인스타·스레드·페북 등) 안내 배너(InAppBrowserNotice)는 예전엔
// 페이지에 들어오자마자 떴다. /free 처럼 로그인이 필요 없는 페이지에 SNS 링크로
// 들어온 사람에게까지 "로그인이 막혀요"를 띄우는 건 소음이라, 이제는 이 신호가
// 왔을 때만 뜬다. 신호는 로그인 패널(GoogleLoginPanel)이 낸다 — 그 패널은
// 로그인 버튼·로그인이 필요한 구매/기능 클릭·/auth/signin 에서만 열리기 때문에
// "로그인 또는 구매를 눌렀을 때"와 정확히 겹친다.
//
// 브라우저 전용. SSR 에서는 아무것도 하지 않는다.

export const LOGIN_INTENT_EVENT = 'destinypal:login-intent'

/**
 * - 'panel'  : 로그인 패널이 열림(로그인 버튼 / 로그인이 필요한 구매·기능 클릭)
 * - 'google' : 인앱 브라우저에서 "Google로 로그인"을 누름 — 구글로 보내기 직전
 */
export type LoginIntentSource = 'panel' | 'google'

export interface LoginIntentDetail {
  source: LoginIntentSource
  /** true 면 이번 세션에 배너를 닫았더라도 다시 보여준다(구글 버튼을 직접 누른 순간). */
  force?: boolean
}

export function signalLoginIntent(detail: LoginIntentDetail): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent<LoginIntentDetail>(LOGIN_INTENT_EVENT, { detail }))
  } catch {
    /* CustomEvent 미지원 구형 웹뷰 — 배너 없이도 로그인 패널의 인라인 경고가 남는다 */
  }
}

/** 리스너용: 이벤트에서 detail 을 안전하게 꺼낸다. */
export function readLoginIntent(event: Event): LoginIntentDetail {
  const detail = (event as CustomEvent<Partial<LoginIntentDetail> | undefined>).detail
  const source: LoginIntentSource = detail?.source === 'google' ? 'google' : 'panel'
  return { source, force: detail?.force === true }
}

// ── 로그인 패널이 닫힘 ────────────────────────────────────────────────
// 배너는 로그인 패널과 함께 뜨는 안내라서, 패널(로그인 모달·메뉴 속 패널·/auth/signin)이
// 닫히면 같이 내려간다(FX-03: 모달을 닫은 뒤에도 배너가 남아 헤더의 ☰ 메뉴를 가렸다).
// '닫기'로 숨긴 것과 달리 다음 로그인 의도 때 다시 뜬다.
export const LOGIN_PANEL_CLOSED_EVENT = 'destinypal:login-panel-closed'

export function signalLoginPanelClosed(): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new Event(LOGIN_PANEL_CLOSED_EVENT))
  } catch {
    /* 구형 웹뷰 — 배너는 '닫기'로 숨길 수 있다 */
  }
}
