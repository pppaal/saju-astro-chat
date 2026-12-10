'use client'

import * as React from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { openInExternalBrowser as openExternal } from '@/lib/auth/openExternalBrowser'
import {
  detectSocialInApp,
  isInAppBrowserUA,
  type SocialInAppFlag,
} from '@/lib/auth/detectInAppBrowser'
import { LOGIN_INTENT_EVENT, readLoginIntent } from '@/lib/auth/loginIntent'

// 카카오톡·페이스북·인스타그램·스레드 등 in-app webview 에서 Google OAuth 가
// "Error 403: disallowed_useragent" 로 차단된다 (Google "Use secure
// browsers" 정책). 사용자가 SNS 로 받은 destinypal 링크를 그대로 누르면
// 로그인 자체가 불가 → 신규 가입 막힘.
//
// 우회: in-app browser 에서 "외부 브라우저로 열기" 안내. Android 는
// intent://...;package=com.android.chrome 으로 Chrome 강제 launch 시도. iOS 는
// OS 차원에서 자동 launch 가 막혀 있어 텍스트 안내만 가능 (우상단 메뉴 →
// Safari/외부 브라우저로 열기).
//
// 언제 뜨나: 페이지에 들어왔을 때가 아니라 "로그인 의도"가 생겼을 때만
// (src/lib/auth/loginIntent.ts). /free 처럼 로그인 없이 쓰는 페이지에 SNS 에서
// 들어온 사람에게 들어오자마자 "로그인이 막혀요"를 띄우면 소음이라서다.
// 로그인 패널이 열릴 때(로그인 버튼·로그인이 필요한 구매/기능 클릭) 뜨고,
// 인앱에서 "Google로 로그인"을 직접 누르면 구글로 보내기 전에 다시 뜬다.
//
// dismiss 한 사용자는 그 session 동안 패널 열림 신호로는 다시 안 뜸 — 구글
// 버튼을 직접 누른 순간(force)만 예외.

const STORAGE_KEY = 'destinypal:inapp-notice-dismissed'

// UA 판정은 공용 헬퍼(detectInAppBrowser) 한 곳에서 — 로그인 패널·방문 출처
// 집계와 같은 표를 쓴다(Threads 'Barcelona'/'Threads' 토큰 포함).

function getPlatform(ua: string): 'android' | 'ios' | 'other' {
  if (/Android/i.test(ua)) return 'android'
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
  return 'other'
}

const SOCIAL_APP_NAME: Record<Exclude<SocialInAppFlag, 'none'>, { ko: string; en: string }> = {
  instagram: { ko: '인스타그램', en: 'Instagram' },
  threads: { ko: '스레드', en: 'Threads' },
  facebook: { ko: '페이스북', en: 'Facebook' },
}

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    /* private mode 등 — 닫은 적 없는 것으로 */
    return false
  }
}

export function InAppBrowserNotice() {
  const { locale } = useI18n()
  const [visible, setVisible] = React.useState(false)
  const [platform, setPlatform] = React.useState<'android' | 'ios' | 'other'>('other')
  const [app, setApp] = React.useState<SocialInAppFlag>('none')
  const [copiedToast, setCopiedToast] = React.useState(false)

  // 마운트 시에는 아무것도 띄우지 않는다 — 로그인 의도 신호를 기다린다.
  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return
    const onIntent = (event: Event) => {
      const ua = navigator.userAgent || ''
      if (!isInAppBrowserUA(ua)) return
      const { force } = readLoginIntent(event)
      if (!force && wasDismissed()) return
      setPlatform(getPlatform(ua))
      setApp(detectSocialInApp(ua))
      setVisible(true)
    }
    window.addEventListener(LOGIN_INTENT_EVENT, onIntent)
    return () => window.removeEventListener(LOGIN_INTENT_EVENT, onIntent)
  }, [])

  const openInExternalBrowser = () => {
    // 공용 헬퍼로 위임: KakaoTalk 전용 스킴(kakaotalk://web/openExternal) →
    // Android Chrome intent → iOS 폴백 순으로 처리. iOS 인스타/페북 등
    // 자동 점프 불가('manual')일 때만 클립보드 복사 + 토스트로 안내.
    const result = openExternal()
    if (result === 'redirected') return
    void (async () => {
      try {
        await navigator.clipboard?.writeText(window.location.href)
        setCopiedToast(true)
        window.setTimeout(() => setCopiedToast(false), 1800)
      } catch {
        /* clipboard 차단 환경 — 무시. 사용자가 수동으로 주소 길게-누름 복사. */
      }
    })()
  }

  const dismiss = () => {
    setVisible(false)
    try {
      sessionStorage.setItem(STORAGE_KEY, '1')
    } catch {
      /* ignore */
    }
  }

  if (!visible) return null

  const isKo = locale === 'ko'
  const appName = app === 'none' ? null : SOCIAL_APP_NAME[app]
  const title = isKo
    ? appName
      ? `${appName.ko} 안에서는 Google 로그인이 막혀요`
      : '카톡·인스타·스레드·페북 등에서는 로그인이 막혀요'
    : appName
      ? `Google sign-in doesn't work inside ${appName.en}`
      : 'Sign-in is blocked inside in-app browsers'
  const body = isKo
    ? platform === 'android'
      ? '아래 버튼을 누르면 Chrome 으로 열려요. (Google 정책상 카톡·SNS 인앱 브라우저는 로그인 차단)'
      : platform === 'ios'
        ? '우측 상단 ⋯ 메뉴 → "외부 브라우저로 열기"(또는 "Safari로 열기")를 눌러주세요. (Google 정책상 인앱 브라우저는 로그인 차단)'
        : '외부 브라우저로 열어주세요. (Google 정책상 인앱 브라우저는 로그인 차단)'
    : platform === 'android'
      ? 'Tap below to open in Chrome. (Google blocks sign-in inside in-app browsers like Instagram, Threads and Facebook.)'
      : platform === 'ios'
        ? 'Tap the ⋯ menu at the top-right, then "Open in external browser" (or "Open in Safari"). (Google blocks sign-in inside in-app browsers.)'
        : 'Please open this in an external browser. (Google blocks sign-in inside in-app browsers.)'
  const cta = isKo
    ? platform === 'android'
      ? 'Chrome 으로 열기'
      : platform === 'ios'
        ? '주소 복사하기'
        : '주소 복사하기'
    : platform === 'android'
      ? 'Open in Chrome'
      : platform === 'ios'
        ? 'Copy link'
        : 'Copy link'

  return (
    <div
      role="alert"
      aria-live="polite"
      // viewport 의 절대 상단에 박는다. sticky 는 부모가 overflow:hidden +
      // 100dvh (운명상담사 / 궁합상담사 등 풀스크린 페이지)
      // 인 경우 stick 할 scrolling ancestor 가 없어 안 보이는 회귀가 있었다.
      // fixed + inset-x-0 으로 어느 페이지든 동일하게 노출.
      // z-index: 로그인 의도가 생긴 뒤에만 뜨고, 그때는 보통 로그인 모달
      // (--z-modal 610)이 열려 있으므로 그 위 알림 층(--z-alert)에 둔다.
      // notch / status bar 와 겹치지 않도록 safe-area 패딩 적용.
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        zIndex: 'var(--z-alert, 920)',
      }}
      data-testid="inapp-browser-notice"
      className="fixed top-0 inset-x-0 flex items-start gap-3 border-b border-amber-300/50 bg-amber-50 px-4 pb-3 text-[13px] leading-snug text-amber-900 shadow-sm"
    >
      <div className="mt-0.5 text-base" aria-hidden>
        ⚠️
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="mt-1 text-[12.5px] opacity-90">{body}</p>
        <button
          type="button"
          onClick={openInExternalBrowser}
          className="mt-2 inline-flex items-center justify-center rounded-full bg-amber-900 px-4 py-1.5 text-[12.5px] font-semibold text-amber-50 transition active:scale-[0.98]"
        >
          {cta}
        </button>
        {copiedToast && (
          <span className="ml-2 text-[12px] font-medium text-amber-900/85">
            {isKo ? '복사됐어요' : 'Copied'}
          </span>
        )}
      </div>
      <button
        type="button"
        aria-label={isKo ? '닫기' : 'Dismiss'}
        onClick={dismiss}
        className="-mr-1 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-amber-900/70 transition hover:bg-amber-900/10"
      >
        ✕
      </button>
    </div>
  )
}
