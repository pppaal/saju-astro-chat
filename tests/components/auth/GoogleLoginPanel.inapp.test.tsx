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

vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (key: string, fallback?: string) => fallback ?? key }),
}))
const clip = vi.hoisted(() => ({ works: true, copied: [] as string[] }))
vi.mock('@/lib/utils/clipboard', () => ({
  copyToClipboard: vi.fn(async (text: string) => {
    clip.copied.push(text)
    return clip.works
  }),
}))

const track = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: track }))

import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'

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

describe('GoogleLoginPanel — the box for the terms', () => {
  afterEach(cleanup)

  it('says out loud that the box is not ticked, and does not sign in', () => {
    withUserAgent(PLAIN_CHROME_UA, () => {
      render(<GoogleLoginPanel locale="en" />)
      expect(screen.queryByRole('alert')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /Google/ }))
      expect(screen.getByRole('alert')).toHaveTextContent('Please check the consent box above')
      expect(signIn).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('checkbox'))
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })
})

describe('GoogleLoginPanel — in-app browser warning', () => {
  beforeEach(() => {
    cleanup()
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
        '이 앱 안에서는 Google 로그인이 안 돼요.'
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
    withUserAgent(KAKAOTALK_UA, () => {
      act(() => {
        render(<GoogleLoginPanel locale="en" />)
      })
      expect(screen.getByTestId('inapp-browser-warning')).toHaveTextContent(
        'Google sign-in doesn’t work inside this app.'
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

const IG_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 339.0.0.19.106 (iPhone15,3; iOS 17_5; en_US; en; scale=3.00; 1290x2796; 612563123)'
const IG_IOS16 = IG_IOS.replace('OS 17_5', 'OS 16_7').replace('iOS 17_5', 'iOS 16_7')
const THREADS_IOS = IG_IOS.replace('Instagram', 'Barcelona')
const FB_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/460.0.0.48.109;]'

// The one note about it. It names the app, and its button names the browser that really opens.
describe('GoogleLoginPanel — the way out of the app', () => {
  const plainUa = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent')
  const open = (ua: string, locale: 'ko' | 'en' = 'en') => {
    Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true })
    render(<GoogleLoginPanel locale={locale} callbackUrl="/pricing" />)
    return screen.getByTestId('inapp-browser-warning')
  }
  const tap = async (name: string) => {
    fireEvent.click(screen.getByRole('button', { name }))
    await flushProviders()
  }
  beforeEach(() => {
    cleanup()
    clip.works = true
    clip.copied = []
    localStorage.clear()
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
    if (plainUa) Object.defineProperty(window.navigator, 'userAgent', plainUa)
    window.history.replaceState(null, '', '/')
  })

  it.each([
    ['Instagram', 'Open in Safari', IG_IOS],
    ['Threads', 'Open in Safari', THREADS_IOS],
    ['Instagram', 'Copy link', IG_IOS16],
    ['Facebook', 'Open in Chrome', FB_ANDROID],
    ['this app', 'Open in your browser', KAKAOTALK_UA],
  ])('inside %s: "%s"', async (app, button, ua) => {
    expect(open(ua)).toHaveTextContent(`Google sign-in doesn’t work inside ${app}.`)
    expect(screen.getByRole('button', { name: button })).toBeInTheDocument()
    await flushProviders()
  })

  it('says it in Korean too', async () => {
    expect(open(THREADS_IOS, 'ko')).toHaveTextContent('스레드 안에서는 Google 로그인이 안 돼요.')
    expect(screen.getByRole('button', { name: 'Safari에서 열기' })).toBeInTheDocument()
    await flushProviders()
  })

  it('copies the link and says what to do when no browser may have opened', async () => {
    open(IG_IOS)
    await tap('Open in Safari')
    expect(clip.copied).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Link copied. If nothing opened')
  })

  it('counts a press on the button of the box as her own step out', async () => {
    track.mockClear()
    open(IG_IOS)
    expect(track).not.toHaveBeenCalled()
    await tap('Open in Safari')
    expect(track.mock.calls).toEqual([['inapp_google_blocked', { source: 'open_button' }]])
  })

  it('never says "copied" when copying failed', async () => {
    clip.works = false
    open(IG_IOS16)
    await tap('Copy link')
    expect(screen.getByRole('status')).toHaveTextContent('If nothing opened, tap ⋯')
    expect(screen.getByRole('status')).not.toHaveTextContent('copied')
  })

  it('tells the same after a tap on Google, and never sends anybody to Google from there', async () => {
    vi.mocked(signIn).mockClear()
    const note = open(IG_IOS)
    note.scrollIntoView = vi.fn()
    fireEvent.click(screen.getByRole('checkbox'))
    await tap('Continue with Google')
    await flushProviders()
    expect(screen.getByRole('status')).toHaveTextContent('Link copied')
    expect(note.scrollIntoView).toHaveBeenCalled()
    expect(signIn).not.toHaveBeenCalled()
  })

  it('says that a question comes along only when there is one', async () => {
    expect(open(IG_IOS)).not.toHaveTextContent('Your question')
    await flushProviders()
    cleanup()
    window.history.replaceState(null, '', '/destiny-counselor?lang=en')
    localStorage.setItem(
      'pending_chat:destiny',
      JSON.stringify({
        savedAt: Date.now(),
        payload: { messages: [{ role: 'user', content: 'Will I find a better job next year?' }] },
      })
    )
    expect(open(IG_IOS)).toHaveTextContent('Your question comes along.')
    await flushProviders()
  })
})

// Added to the home screen: Google may come back in the browser, not here.
describe('GoogleLoginPanel — as an installed app', () => {
  const nav = window.navigator as Navigator & { standalone?: boolean }
  beforeEach(() => {
    cleanup()
    clip.works = true
    clip.copied = []
    nav.standalone = true
    Object.defineProperty(nav, 'userAgent', { value: PLAIN_CHROME_UA, configurable: true })
  })
  afterEach(() => {
    cleanup()
    delete nav.standalone
  })

  it.each([
    [true, 'Link copied. Paste it into Chrome or Safari.'],
    [false, `We couldn’t copy it. Open ${window.location.host} in Chrome or Safari instead.`],
  ])('answers a tap on "Copy link" (copied: %s)', async (works, answer) => {
    clip.works = works
    render(<GoogleLoginPanel locale="en" />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    await flushProviders()
    expect(screen.getByRole('status')).toHaveTextContent(answer)
    expect(clip.copied).toEqual([window.location.href])
  })
})
