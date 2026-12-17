'use client'

import * as React from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import {
  canTrySafariScheme,
  externalCopyUrl,
  openInExternalBrowser as openExternal,
} from '@/lib/auth/openExternalBrowser'
import {
  detectSocialInApp,
  isInAppBrowserUA,
  type SocialInAppFlag,
} from '@/lib/auth/detectInAppBrowser'
import {
  LOGIN_INTENT_EVENT,
  LOGIN_PANEL_CLOSED_EVENT,
  readLoginIntent,
} from '@/lib/auth/loginIntent'
import { copyToClipboard } from '@/lib/utils/clipboard'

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

/**
 * 배너 높이(px)를 이 CSS 변수로 :root 에 알린다(숨으면 지움). 로그인 모달·메뉴 드로어·
 * /auth/signin 이 이만큼 내려앉아 배너가 닫기(X)·☰ 를 가리지 않는다(FX-03).
 */
export const INAPP_NOTICE_HEIGHT_VAR = '--inapp-notice-h'

/** 복사·이동할 주소에 상담사 질문(?draft=)이 실리는가. */
function copyUrlCarriesQuestion(): boolean {
  try {
    return new URL(externalCopyUrl()).searchParams.has('draft')
  } catch {
    return false
  }
}

/** 배너가 아직 필요한가 — 인앱 경고를 담은 로그인 패널이 화면에 남아 있으면 true. */
function loginPanelStillOpen(): boolean {
  if (typeof document === 'undefined') return false
  return document.querySelector('[data-testid="inapp-browser-warning"]') != null
}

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
  // iOS 17+ 인앱 — Safari 스킴을 시도할 수 있어 버튼이 'Safari로 열기'.
  const [safariScheme, setSafariScheme] = React.useState(false)
  // 자동으로 못 열었거나(열렸는지 모름) 복사로 대신했을 때 '안 열리면 이렇게' 한 줄.
  const [fallbackHint, setFallbackHint] = React.useState<null | 'copied' | 'manual'>(null)
  // 옮겨 갈 주소에 쓰던 질문(?draft=)이 실리는가 — 실릴 때만 '질문도 함께 넘어가요'라고 말한다.
  const [carriesQuestion, setCarriesQuestion] = React.useState(false)
  const boxRef = React.useRef<HTMLDivElement | null>(null)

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
      setSafariScheme(canTrySafariScheme(ua))
      setCarriesQuestion(copyUrlCarriesQuestion())
      setVisible(true)
    }
    // 로그인 패널이 닫히면 배너도 내려간다(다음 로그인 의도 때 다시 뜬다). 패널 DOM 이
    // 빠진 뒤에 확인하려고 한 틱 미룬다 — 다른 패널이 아직 열려 있으면 그대로 둔다.
    let closeTimer: number | undefined
    const onPanelClosed = () => {
      window.clearTimeout(closeTimer)
      closeTimer = window.setTimeout(() => {
        if (!loginPanelStillOpen()) {
          setVisible(false)
          setFallbackHint(null)
        }
      }, 0)
    }
    window.addEventListener(LOGIN_INTENT_EVENT, onIntent)
    window.addEventListener(LOGIN_PANEL_CLOSED_EVENT, onPanelClosed)
    return () => {
      window.clearTimeout(closeTimer)
      window.removeEventListener(LOGIN_INTENT_EVENT, onIntent)
      window.removeEventListener(LOGIN_PANEL_CLOSED_EVENT, onPanelClosed)
    }
  }, [])

  // 보이는 동안 배너 높이를 :root 변수로 알린다 — 모달·드로어가 그만큼 아래에서 시작.
  React.useEffect(() => {
    if (!visible) return
    const el = boxRef.current
    const root = document.documentElement
    if (!el) return
    const publish = () => {
      root.style.setProperty(
        INAPP_NOTICE_HEIGHT_VAR,
        `${Math.ceil(el.getBoundingClientRect().height)}px`
      )
    }
    publish()
    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(publish)
      observer.observe(el)
    } else {
      window.addEventListener('resize', publish)
    }
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', publish)
      root.style.removeProperty(INAPP_NOTICE_HEIGHT_VAR)
    }
  }, [visible])

  const openInExternalBrowser = () => {
    // 공용 헬퍼로 위임: KakaoTalk 전용 스킴(kakaotalk://web/openExternal) →
    // Android Chrome intent → iOS 17+ Safari 스킴(x-safari-https://) → 그 밖엔 복사.
    // Safari 스킴은 열렸는지 알 수 없어('attempted') 복사도 같이 해 두고 안내를 보인다.
    // 복사·이동하는 주소엔 상담사에서 막 보낸 질문이 ?draft= 로 붙는다(carryDraft.ts).
    const result = openExternal()
    if (result === 'redirected') return
    void copyToClipboard(externalCopyUrl()).then((ok) => {
      setFallbackHint(ok ? 'copied' : 'manual')
      if (!ok) return
      setCopiedToast(true)
      window.setTimeout(() => setCopiedToast(false), 1800)
    })
  }

  const dismiss = () => {
    setVisible(false)
    setFallbackHint(null)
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
        ? safariScheme
          ? `아래 버튼으로 Safari 에서 열어 주세요. 안 열리면 우측 상단 ⋯ 메뉴 → "외부 브라우저로 열기".${carriesQuestion ? ' 쓰던 질문은 함께 넘어가요.' : ''}`
          : `우측 상단 ⋯ 메뉴 → "외부 브라우저로 열기"(또는 "Safari로 열기")를 눌러주세요.${carriesQuestion ? ' 쓰던 질문은 복사한 주소에 담겨요.' : ' (Google 정책상 인앱 브라우저는 로그인 차단)'}`
        : '외부 브라우저로 열어주세요. (Google 정책상 인앱 브라우저는 로그인 차단)'
    : platform === 'android'
      ? 'Tap below to open in Chrome. (Google blocks sign-in inside in-app browsers like Instagram, Threads and Facebook.)'
      : platform === 'ios'
        ? safariScheme
          ? `Tap below to open this page in Safari. If it doesn’t open, tap the ⋯ menu at the top-right, then "Open in external browser".${carriesQuestion ? ' Your question comes along.' : ''}`
          : `Tap the ⋯ menu at the top-right, then "Open in external browser" (or "Open in Safari").${carriesQuestion ? ' Your question is kept in the copied link.' : ' (Google blocks sign-in inside in-app browsers.)'}`
        : 'Please open this in an external browser. (Google blocks sign-in inside in-app browsers.)'
  const cta = isKo
    ? platform === 'android'
      ? 'Chrome 으로 열기'
      : platform === 'ios' && safariScheme
        ? 'Safari 로 열기'
        : '주소 복사하기'
    : platform === 'android'
      ? 'Open in Chrome'
      : platform === 'ios' && safariScheme
        ? 'Open in Safari'
        : 'Copy link'
  // 자동으로 못 열었을 때 — 복사해 둔 주소를 어떻게 쓰는지.
  const hint = isKo
    ? fallbackHint === 'copied'
      ? '주소를 복사해 뒀어요. 안 열렸다면 ⋯ 메뉴 → "외부 브라우저로 열기"를 누르거나, Safari 주소창에 붙여 넣어 주세요.'
      : '안 열렸다면 우측 상단 ⋯ 메뉴 → "외부 브라우저로 열기"를 눌러 주세요.'
    : fallbackHint === 'copied'
      ? 'Link copied. If nothing opened, tap ⋯ → "Open in external browser", or paste the link into Safari.'
      : 'If nothing opened, tap ⋯ at the top-right, then "Open in external browser".'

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
      ref={boxRef}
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
        {fallbackHint && platform !== 'android' ? (
          <p data-testid="inapp-notice-hint" className="mt-2 text-[12px] opacity-90">
            {hint}
          </p>
        ) : null}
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
