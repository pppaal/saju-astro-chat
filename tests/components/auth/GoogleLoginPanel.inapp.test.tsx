import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'

vi.mock('next-auth/react', () => ({
  signIn: vi.fn(),
  // 카카오 버튼 노출 판단용 — 기본은 provider 정보 없음(구글 단독과 동일 동작)
  getProviders: vi.fn(async () => null),
}))

import { signIn } from 'next-auth/react'

// Link mock keeps the test focused on the warning markup, not next/link routing.
vi.mock('next/link', () => ({
  default: ({ children, ...rest }: { children: React.ReactNode }) => (
    <a {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}>{children}</a>
  ),
}))

// The panel now pulls the warning copy through useI18n() (context), separate
// from its `locale` prop. Mock the provider with the real misc.json values for
// the two asserted keys, switching by a test-controlled locale.
const i18nState = vi.hoisted(() => ({ locale: 'ko' as 'ko' | 'en' }))

vi.mock('@/i18n/I18nProvider', () => ({
  I18nProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useI18n: () => ({
    locale: i18nState.locale,
    setLocale: vi.fn(),
    t: (key: string, fallback?: string) => {
      const dict = {
        ko: {
          'auth.inAppBrowserBlockedTitle': '이 화면에서는 Google 로그인이 차단됩니다.',
        },
        en: {
          'auth.inAppBrowserBlockedTitle': 'Google sign-in is blocked in this view.',
        },
      } as const
      return (dict[i18nState.locale] as Record<string, string>)[key] ?? fallback ?? key
    },
  }),
}))

import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import {
  LOGIN_INTENT_EVENT,
  LOGIN_PANEL_CLOSED_EVENT,
  readLoginIntent,
} from '@/lib/auth/loginIntent'

const KAKAOTALK_UA =
  'Mozilla/5.0 (Linux; Android 13; SM-S908N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120 Mobile Safari/537.36 KAKAOTALK 10.5.6'
const PLAIN_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 13; SM-S908N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'

function withUserAgent(ua: string, fn: () => void) {
  const original = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent')
  Object.defineProperty(window.navigator, 'userAgent', {
    value: ua,
    configurable: true,
  })
  try {
    fn()
  } finally {
    if (original) {
      Object.defineProperty(window.navigator, 'userAgent', original)
    }
  }
}

describe('GoogleLoginPanel — in-app browser warning', () => {
  beforeEach(() => {
    cleanup()
    i18nState.locale = 'ko'
  })
  afterEach(() => {
    cleanup()
  })

  it('renders the warning when opened in a blocked in-app browser', () => {
    // Regression: a referral-link friend hit Google's 403 disallowed_useragent
    // page after opening `/?ref=CODE` inside KakaoTalk's webview. The panel
    // must surface a warning + "open in browser" guidance BEFORE the user
    // taps Google sign-in, since there's no way back from Google's error.
    withUserAgent(KAKAOTALK_UA, () => {
      act(() => {
        render(<GoogleLoginPanel locale="ko" />)
      })
      expect(screen.getByTestId('inapp-browser-warning')).toBeInTheDocument()
      expect(screen.getByTestId('inapp-browser-warning')).toHaveTextContent(
        'Google 로그인이 차단됩니다'
      )
    })
  })

  it('does NOT render the warning in a normal mobile browser', () => {
    withUserAgent(PLAIN_CHROME_UA, () => {
      act(() => {
        render(<GoogleLoginPanel locale="ko" />)
      })
      expect(screen.queryByTestId('inapp-browser-warning')).not.toBeInTheDocument()
    })
  })

  it('shows English copy when locale=en', () => {
    i18nState.locale = 'en'
    withUserAgent(KAKAOTALK_UA, () => {
      act(() => {
        render(<GoogleLoginPanel locale="en" />)
      })
      expect(screen.getByTestId('inapp-browser-warning')).toHaveTextContent(
        'Google sign-in is blocked'
      )
    })
  })
})

// Mutable window.location stand-in so we can observe redirect assignments
// without jsdom throwing on real navigation.
function withLocation(href: string, origin: string, fn: (loc: { href: string }) => void) {
  const original = Object.getOwnPropertyDescriptor(window, 'location')
  const loc = { href, origin }
  Object.defineProperty(window, 'location', { value: loc, configurable: true, writable: true })
  try {
    fn(loc)
  } finally {
    if (original) Object.defineProperty(window, 'location', original)
  }
}

describe('GoogleLoginPanel — in-app sign-in redirect', () => {
  beforeEach(() => {
    cleanup()
    i18nState.locale = 'ko'
    vi.mocked(signIn).mockClear()
  })
  afterEach(() => cleanup())

  it('redirects to the KakaoTalk external-browser scheme instead of calling signIn', () => {
    withUserAgent(KAKAOTALK_UA, () => {
      withLocation('https://app.example.com/?ref=ABC', 'https://app.example.com', (loc) => {
        act(() => {
          render(<GoogleLoginPanel locale="ko" callbackUrl="/dashboard" />)
        })
        // 약관 동의 후 Google 버튼 탭 → 인앱이면 외부 브라우저로 점프해야 함.
        fireEvent.click(screen.getByRole('checkbox'))
        fireEvent.click(screen.getByRole('button', { name: 'Google로 로그인' }))

        expect(loc.href).toContain('kakaotalk://web/openExternal')
        expect(loc.href).toContain(encodeURIComponent('https://app.example.com/auth/signin'))
        expect(signIn).not.toHaveBeenCalled()
      })
    })
  })

  it('calls signIn normally in a regular mobile browser', () => {
    withUserAgent(PLAIN_CHROME_UA, () => {
      withLocation('https://app.example.com/', 'https://app.example.com', () => {
        act(() => {
          render(<GoogleLoginPanel locale="ko" callbackUrl="/dashboard" />)
        })
        fireEvent.click(screen.getByRole('checkbox'))
        fireEvent.click(screen.getByRole('button', { name: 'Google로 로그인' }))

        expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/dashboard' })
      })
    })
  })
})

// provider 조회(getProviders → 이메일 로그인 켜짐 여부)는 비동기 — 그 뒤의 상태·신호를 기다린다.
async function flushProviders() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

// 이메일 코드 로그인이 꺼진 배포(getProviders 에 'email-code' 없음): 예전 화면 그대로.
describe('GoogleLoginPanel — email-code sign-in off', () => {
  beforeEach(() => {
    cleanup()
    i18nState.locale = 'ko'
  })
  afterEach(() => cleanup())

  it('shows no email option, in an in-app browser or not', async () => {
    for (const ua of [KAKAOTALK_UA, PLAIN_CHROME_UA]) {
      withUserAgent(ua, () => {
        act(() => {
          render(<GoogleLoginPanel locale="ko" />)
        })
      })
      await flushProviders()
      expect(screen.queryByTestId('email-code-login')).not.toBeInTheDocument()
      expect(screen.queryByTestId('email-code-open')).not.toBeInTheDocument()
      cleanup()
    }
  })
})

// 상단 "외부 브라우저로 열기" 배너(InAppBrowserNotice)는 페이지 진입이 아니라
// 이 패널이 보내는 로그인 의도 신호로만 뜬다.
describe('GoogleLoginPanel — login intent signal for the in-app notice', () => {
  const seen: Array<ReturnType<typeof readLoginIntent>> = []
  const onIntent = (e: Event) => seen.push(readLoginIntent(e))
  beforeEach(() => {
    cleanup()
    i18nState.locale = 'ko'
    seen.length = 0
    vi.mocked(signIn).mockClear()
    window.addEventListener(LOGIN_INTENT_EVENT, onIntent)
  })
  afterEach(() => {
    cleanup()
    window.removeEventListener(LOGIN_INTENT_EVENT, onIntent)
  })

  it('signals a panel intent when it opens inside an in-app browser', async () => {
    withUserAgent(KAKAOTALK_UA, () => {
      act(() => {
        render(<GoogleLoginPanel locale="ko" />)
      })
    })
    // 신호는 provider 조회(이메일 로그인 켜짐 여부) 뒤에 나간다 — 꺼져 있으면 예전과 같다.
    await flushProviders()
    expect(seen).toEqual([{ source: 'panel', force: false }])
  })

  it('signals nothing in a normal browser', () => {
    withUserAgent(PLAIN_CHROME_UA, () => {
      act(() => {
        render(<GoogleLoginPanel locale="ko" />)
      })
      fireEvent.click(screen.getByRole('checkbox'))
      fireEvent.click(screen.getByRole('button', { name: 'Google로 로그인' }))
    })
    expect(seen).toEqual([])
  })

  it('signals a forced intent before leaving for Google inside an in-app browser', async () => {
    withUserAgent(KAKAOTALK_UA, () => {
      act(() => {
        render(<GoogleLoginPanel locale="ko" callbackUrl="/dashboard" />)
      })
    })
    await flushProviders()
    withUserAgent(KAKAOTALK_UA, () => {
      withLocation('https://app.example.com/', 'https://app.example.com', () => {
        fireEvent.click(screen.getByRole('checkbox'))
        fireEvent.click(screen.getByRole('button', { name: 'Google로 로그인' }))
      })
    })
    expect(seen).toEqual([
      { source: 'panel', force: false },
      { source: 'google', force: true },
    ])
    expect(signIn).not.toHaveBeenCalled()
  })
})

// FX-03 — 패널이 닫히면 상단 배너도 내려가도록 '패널 닫힘' 신호를 낸다(인앱에서만).
describe('GoogleLoginPanel — tells the in-app notice when it closes', () => {
  beforeEach(() => {
    cleanup()
    i18nState.locale = 'en'
  })

  it('signals panel-closed on unmount inside an in-app browser', () => {
    const onClosed = vi.fn()
    window.addEventListener(LOGIN_PANEL_CLOSED_EVENT, onClosed)
    let unmount = () => {}
    withUserAgent(KAKAOTALK_UA, () => {
      act(() => {
        unmount = render(<GoogleLoginPanel locale="en" />).unmount
      })
    })
    expect(onClosed).not.toHaveBeenCalled()
    act(() => unmount())
    expect(onClosed).toHaveBeenCalledTimes(1)
    window.removeEventListener(LOGIN_PANEL_CLOSED_EVENT, onClosed)
  })

  it('stays quiet in a normal browser', () => {
    const onClosed = vi.fn()
    window.addEventListener(LOGIN_PANEL_CLOSED_EVENT, onClosed)
    let unmount = () => {}
    withUserAgent(PLAIN_CHROME_UA, () => {
      act(() => {
        unmount = render(<GoogleLoginPanel locale="en" />).unmount
      })
    })
    act(() => unmount())
    expect(onClosed).not.toHaveBeenCalled()
    window.removeEventListener(LOGIN_PANEL_CLOSED_EVENT, onClosed)
  })
})
