// Detect in-app webviews that Google OAuth blocks with `disallowed_useragent`
// (403). When a referral link is opened from a messenger like KakaoTalk, the
// page renders inside that app's embedded webview; clicking "Continue with
// Google" then dead-ends on Google's own "액세스 차단됨 / disallowed_useragent"
// page, with no path back into our app. Users only escape by re-opening the
// link in a real browser, which they can't figure out without help.
//
// We detect the most common offenders client-side so the login UI can warn
// before they click. The list is conservative — false positives downgrade the
// CTA to a warning but don't block sign-in, so the cost of an extra entry is
// low; false negatives leak users into the Google error page.
//
// Markers are case-insensitive substrings of `navigator.userAgent`. Keep this
// list lowercase.
const IN_APP_UA_MARKERS = [
  'kakaotalk',
  'naver(inapp', // NAVER(inapp; search; ...)
  'fb_iab',
  'fbav', // Facebook
  'fban',
  'instagram',
  'line/', // matches "Line/" but not unrelated "lineage" etc.
  'daumapps',
  'band/',
  'twitter',
  'snapchat',
  'micromessenger', // WeChat
  'kakaostory',
  'everytimeapp',
  'tossapp',
  // 일반 Android WebView 표식. Android WebView(및 그 위에 뜨는 Capacitor 자사 앱,
  // 그 외 특정-앱 목록에 없는 임베디드 webview)의 UA 는 "...; wv) AppleWebKit..."
  // 형태로 "; wv)" 토큰을 담는다. Google OAuth 는 *모든* webview 를 차단하므로
  // (disallowed_useragent) 특정 앱을 열거하는 대신 이 공통 표식으로 커버리지를
  // 넓힌다. 일반 모바일 브라우저(Chrome/Safari) UA 엔 "; wv)" 가 없어 웹 사용자
  // 오탐 없음. 예전엔 이 표식이 없어 자사 Capacitor WebView 사용자가 경고 없이
  // Google 에러 페이지에서 막혔다.
  '; wv)',
] as const

// ── 소셜 앱 인앱 브라우저 — 어느 앱인지까지 ─────────────────────────────────
// 방문 출처 집계(/api/track/visit 의 PageView.inApp)와 로그인 안내가 같은 표를 쓴다.
// 위에서부터 첫 일치. 새 토큰은 해당 앱 줄의 정규식에 `|토큰` 으로 더하면 된다.
//
// - Threads: 'Barcelona'(Threads 의 내부 코드명)는 Meta 공식 문서가 아니라 외부 자료에서
//   나온 토큰이라 미확인(UNCONFIRMED). 그래서 'Threads' 토큰도 같이 본다. Threads 앱은
//   Instagram 기반이라 UA 에 'Instagram' 이 같이 붙을 수 있어 Instagram 보다 먼저 검사한다.
// - Instagram 은 Facebook 표식(FBAN 등)이 섞일 수 있어 Facebook 보다 먼저.
export type SocialInApp = 'instagram' | 'threads' | 'facebook'
/** PageView.inApp 에 저장하는 값 — 소셜 인앱이 아니면 'none'. */
export type SocialInAppFlag = SocialInApp | 'none'

export const SOCIAL_IN_APP_TOKENS: ReadonlyArray<readonly [SocialInApp, RegExp]> = [
  ['threads', /\b(?:Barcelona|Threads)\b/i],
  ['instagram', /\bInstagram\b/i],
  ['facebook', /FBAN|FBAV|FB_IAB|FB4A/i],
]

/** UA → 소셜 앱 인앱 브라우저 종류(없으면 'none'). 순수 함수, 서버/클라 공용. */
export function detectSocialInApp(userAgent: string | null | undefined): SocialInAppFlag {
  if (!userAgent) return 'none'
  for (const [app, pattern] of SOCIAL_IN_APP_TOKENS) {
    if (pattern.test(userAgent)) return app
  }
  return 'none'
}

export function isInAppBrowserUA(userAgent: string): boolean {
  if (!userAgent) return false
  const ua = userAgent.toLowerCase()
  if (IN_APP_UA_MARKERS.some((marker) => ua.includes(marker))) return true
  // Threads('Barcelona'/'Threads') 등 소셜 앱 표 — 위 목록에 없는 토큰도 여기서 잡는다.
  return detectSocialInApp(userAgent) !== 'none'
}

// Browser-only helper. Returns false during SSR so the server-rendered markup
// matches the first client render (no hydration mismatch).
export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false
  return isInAppBrowserUA(navigator.userAgent)
}
