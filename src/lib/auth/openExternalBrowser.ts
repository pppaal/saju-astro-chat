// 인앱 브라우저(카톡·인스타·페북 등)에서 Google OAuth 는 `disallowed_useragent`
// 로 막힌다. 다른 사이트들이 "그냥 되는" 것처럼 보이는 이유는, 로그인 시도
// 순간 **외부 브라우저(크롬/사파리)로 매끄럽게 점프**시켜 거기서 OAuth 를
// 끝내기 때문이다. 이 헬퍼가 그 점프를 담당한다.
//
// 플랫폼/앱별 전략:
// - KakaoTalk : `kakaotalk://web/openExternal?url=` → 카톡이 기기 기본
//   브라우저로 직접 열어준다 (iOS·Android 공통, 가장 매끄러움).
// - Android (그 외 인앱) : `intent://...;package=com.android.chrome` 으로
//   Chrome 강제 실행. 미설치 시 browser_fallback_url 로 안전 폴백.
// - iOS 17+ (인스타·페북 등) : `x-safari-https://` 스킴으로 Safari 를 직접 열어 본다
//   ('attempted'). 앱·버전에 따라 막힐 수 있어 성공 여부를 알 수 없으므로 호출부는
//   링크를 복사해 두고 '안 열리면 ⋯ → 외부 브라우저로 열기' 안내를 함께 보여준다.
// - iOS 16 이하 : 자동 점프 불가 → 'manual'. 호출부에서 링크 복사 + 안내 노출.
//
// 옮겨 가는 URL 에는 상담사 페이지에서 막 보낸 질문을 `?draft=` 로 붙인다(carryDraft.ts) —
// 외부 브라우저의 저장소는 비어 있어 질문이 사라지던 문제(FX-03).
import { isInAppBrowserUA } from '@/lib/auth/detectInAppBrowser'
import { withCarriedDraft } from '@/lib/counselor/carryDraft'

export type ExternalOpenResult = 'redirected' | 'attempted' | 'manual' | 'not-in-app'

function getUA(): string {
  if (typeof navigator === 'undefined') return ''
  return navigator.userAgent || ''
}

function getMobilePlatform(ua = getUA()): 'android' | 'ios' | 'other' {
  if (/Android/i.test(ua)) return 'android'
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
  return 'other'
}

function isKakaoTalkInApp(ua = getUA()): boolean {
  return /kakaotalk/i.test(ua)
}

/** iOS 주 버전("CPU iPhone OS 17_5 like Mac OS X" → 17). 모르면 null. */
export function iosMajorVersion(ua = getUA()): number | null {
  const m = ua.match(/\bOS (\d+)[_\d]* like Mac OS X/i)
  return m ? Number(m[1]) : null
}

/** 이 기기에서 Safari 를 직접 여는 `x-safari-https://` 스킴을 시도할 수 있나(iOS 17+ 인앱). */
export function canTrySafariScheme(ua = getUA()): boolean {
  if (getMobilePlatform(ua) !== 'ios' || isKakaoTalkInApp(ua)) return false
  const major = iosMajorVersion(ua)
  return major != null && major >= 17
}

/** openInExternalBrowser 가 여기서 여는 브라우저 — 버튼 문구용. null 이면 못 열고 주소를 복사해야 한다. */
export function externalBrowserName(ua = getUA()): 'Chrome' | 'Safari' | 'browser' | null {
  if (isKakaoTalkInApp(ua)) return 'browser'
  if (getMobilePlatform(ua) === 'android') return 'Chrome'
  return canTrySafariScheme(ua) ? 'Safari' : null
}

// 외부 브라우저에서 열 목표 URL. signin 페이지로 보내 callbackUrl 을 보존하면
// 외부 브라우저에서 그대로 로그인 → 원래 가려던 곳으로 복귀할 수 있다.
function buildTargetUrl(callbackUrl?: string): string {
  if (typeof window === 'undefined') return ''
  const origin = window.location.origin
  if (callbackUrl) {
    return `${origin}/auth/signin?callbackUrl=${encodeURIComponent(withCarriedDraft(callbackUrl))}`
  }
  return withCarriedDraft(window.location.href)
}

/**
 * 자동 점프가 안 될 때 복사해 둘 주소 — 지금 페이지 + (상담사면) 막 보낸 질문.
 * 붙여넣은 브라우저에서 같은 화면이 열리고 질문이 입력창에 채워진다.
 */
export function externalCopyUrl(): string {
  if (typeof window === 'undefined') return ''
  return withCarriedDraft(window.location.href)
}

/**
 * 인앱 브라우저면 외부 브라우저로 점프시킨다.
 * @returns 'redirected' 점프 성공(브라우저가 이어받음) / 'attempted' iOS Safari 스킴을
 *   시도함(열렸는지 모름 — 호출부에서 링크 복사 + 안내) / 'manual' 자동 불가
 *   (호출부에서 링크 복사 안내) / 'not-in-app' 인앱이 아님(그냥 진행).
 */
export function openInExternalBrowser(callbackUrl?: string): ExternalOpenResult {
  if (typeof window === 'undefined') return 'not-in-app'
  const ua = getUA()
  if (!isInAppBrowserUA(ua)) return 'not-in-app'

  const target = buildTargetUrl(callbackUrl)

  // 1) KakaoTalk — 전용 스킴이 가장 확실. iOS·Android 모두 동작.
  if (isKakaoTalkInApp(ua)) {
    window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(target)}`
    return 'redirected'
  }

  // 2) Android — Chrome intent 강제 실행 + 안전 폴백.
  if (getMobilePlatform(ua) === 'android') {
    const fallback = encodeURIComponent(target)
    const intentUrl =
      `intent://${target.replace(/^https?:\/\//, '')}` +
      `#Intent;scheme=https;package=com.android.chrome` +
      `;S.browser_fallback_url=${fallback};end`
    window.location.href = intentUrl
    return 'redirected'
  }

  // 3) iOS 17+ 인스타·페북 등 — Safari 스킴을 시도한다. 열렸는지 알 수 없어 'attempted'.
  if (canTrySafariScheme(ua) && /^https:\/\//i.test(target)) {
    window.location.href = `x-safari-${target}`
    return 'attempted'
  }

  // 4) 그 밖의 iOS 인앱 — 자동 점프 불가. 호출부에서 복사+안내.
  return 'manual'
}
