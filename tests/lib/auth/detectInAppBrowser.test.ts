import { describe, it, expect } from 'vitest'
import {
  detectSocialInApp,
  isInAppBrowserUA,
  SOCIAL_IN_APP_TOKENS,
} from '@/lib/auth/detectInAppBrowser'

// Regression: a referral-link friend opened `/?ref=CODE` inside KakaoTalk's
// embedded webview, clicked "Continue with Google", and Google replied with
// `403 disallowed_useragent / 액세스 차단됨`. We can't unblock Google's policy,
// but we can detect the same UAs Google does and route users to a real
// browser before they ever hit the OAuth handoff. These cases lock in the
// detection so the warning doesn't silently regress when the marker list
// drifts.
describe('isInAppBrowserUA', () => {
  it('flags KakaoTalk webview', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 13; SM-S908N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.5.6'
    expect(isInAppBrowserUA(ua)).toBe(true)
  })

  it('flags NAVER in-app browser', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 2000; 12.6.5)'
    expect(isInAppBrowserUA(ua)).toBe(true)
  })

  it('flags Facebook in-app browser variants', () => {
    expect(
      isInAppBrowserUA(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/450.0]'
      )
    ).toBe(true)
    expect(
      isInAppBrowserUA(
        'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0]'
      )
    ).toBe(true)
  })

  it('flags Instagram webview', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.34.111'
    expect(isInAppBrowserUA(ua)).toBe(true)
  })

  it('flags Line webview', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 Line/13.10.0'
    expect(isInAppBrowserUA(ua)).toBe(true)
  })

  it('flags WeChat (micromessenger)', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 MicroMessenger/8.0.49'
    expect(isInAppBrowserUA(ua)).toBe(true)
  })

  it('does NOT flag plain Mobile Safari', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    expect(isInAppBrowserUA(ua)).toBe(false)
  })

  it('does NOT flag plain Chrome on Android', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 13; SM-S908N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
    expect(isInAppBrowserUA(ua)).toBe(false)
  })

  it('does NOT flag desktop Chrome', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    expect(isInAppBrowserUA(ua)).toBe(false)
  })

  it('flags generic Android WebView (자사 Capacitor 포함) via "; wv)" token', () => {
    // Android WebView UA 는 "...; wv) AppleWebKit..." 형태. Google OAuth 가
    // 모든 webview 를 차단하므로 특정 앱 열거 대신 이 공통 표식으로 잡는다.
    const ua =
      'Mozilla/5.0 (Linux; Android 13; SM-S908N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36'
    expect(isInAppBrowserUA(ua)).toBe(true)
  })

  it('handles empty UA without throwing', () => {
    expect(isInAppBrowserUA('')).toBe(false)
  })
})

// 소셜 앱 인앱 브라우저 종류 — 방문 출처(PageView.inApp)와 로그인 안내가 같은 표를 쓴다.
// Threads 토큰 'Barcelona' 는 외부 자료 기준(미확인)이라 'Threads' 토큰도 함께 본다.
const UA = {
  threadsIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 339.0.0.19.106 (iPhone15,3; iOS 17_5; en_US; en; scale=3.00; 1290x2796; 612563123)',
  threadsToken:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36 Threads 339.0.0.19.106 Android',
  threadsWithInstagramToken:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 339.0.0 Barcelona 339.0.0.19.106',
  instagramIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.34.111 (iPhone14,5; iOS 17_0; en_US)',
  instagramAndroid:
    'Mozilla/5.0 (Linux; Android 14; SM-S918U Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 Instagram 330.0.0.40.92 Android',
  facebookIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.0;FBAV/450.0.0]',
  facebookAndroid:
    'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0]',
  safari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
  desktop:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
}

describe('detectSocialInApp', () => {
  it.each([
    ['threadsIos', 'threads'],
    ['threadsToken', 'threads'],
    // Threads 앱 UA 에 Instagram 토큰이 섞여도 threads 가 먼저.
    ['threadsWithInstagramToken', 'threads'],
    ['instagramIos', 'instagram'],
    ['instagramAndroid', 'instagram'],
    ['facebookIos', 'facebook'],
    ['facebookAndroid', 'facebook'],
    ['safari', 'none'],
    ['chromeAndroid', 'none'],
    ['desktop', 'none'],
  ] as const)('%s → %s', (key, app) => {
    expect(detectSocialInApp(UA[key])).toBe(app)
  })

  it('returns none for empty / missing UA', () => {
    expect(detectSocialInApp('')).toBe('none')
    expect(detectSocialInApp(null)).toBe('none')
    expect(detectSocialInApp(undefined)).toBe('none')
  })

  it('does not match tokens inside other words', () => {
    expect(detectSocialInApp('Mozilla/5.0 FooBarcelonaBar MyThreadsApp')).toBe('none')
  })

  it('keeps the token table ordered threads → instagram → facebook (first match wins)', () => {
    expect(SOCIAL_IN_APP_TOKENS.map(([app]) => app)).toEqual(['threads', 'instagram', 'facebook'])
  })
})

describe('isInAppBrowserUA — Threads', () => {
  it('flags the Threads in-app browser (Barcelona / Threads tokens)', () => {
    expect(isInAppBrowserUA(UA.threadsIos)).toBe(true)
    expect(isInAppBrowserUA(UA.threadsToken)).toBe(true)
  })

  it('still does not flag plain Safari / Chrome', () => {
    expect(isInAppBrowserUA(UA.safari)).toBe(false)
    expect(isInAppBrowserUA(UA.chromeAndroid)).toBe(false)
  })
})
