import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'

const i18nState = vi.hoisted(() => ({ locale: 'en' as 'ko' | 'en' }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: i18nState.locale, setLocale: vi.fn(), t: (k: string) => k }),
}))
const openState = vi.hoisted(() => ({ result: 'manual' as string }))
vi.mock('@/lib/auth/openExternalBrowser', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/openExternalBrowser')>()
  return { ...actual, openInExternalBrowser: vi.fn(() => openState.result) }
})
const clip = vi.hoisted(() => ({ copied: [] as string[] }))
vi.mock('@/lib/utils/clipboard', () => ({
  copyToClipboard: vi.fn(async (text: string) => {
    clip.copied.push(text)
    return true
  }),
}))

import { InAppBrowserNotice } from '@/components/ui/InAppBrowserNotice'
import { signalLoginIntent, signalLoginPanelClosed } from '@/lib/auth/loginIntent'

const IG_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 339.0.0.19.106 (iPhone15,3; iOS 17_5; en_US; en; scale=3.00; 1290x2796; 612563123)'
const THREADS_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 339.0.0.19.106 (iPhone15,3; iOS 17_5; en_US; en; scale=3.00; 1290x2796; 612563123)'
const FB_ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/460.0.0.48.109;]'
const IG_IOS16_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0.0.1'
const SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

const originalUA = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent')
function setUA(ua: string) {
  Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true })
}

function intent(force = false) {
  act(() => {
    signalLoginIntent({ source: force ? 'google' : 'panel', force })
  })
}

describe('InAppBrowserNotice — shown on login intent, not on landing', () => {
  beforeEach(() => {
    cleanup()
    i18nState.locale = 'en'
    sessionStorage.clear()
  })
  afterEach(() => {
    cleanup()
    if (originalUA) Object.defineProperty(window.navigator, 'userAgent', originalUA)
  })

  it('does not show when an Instagram visitor lands on a no-login page', () => {
    setUA(IG_IOS_UA)
    render(<InAppBrowserNotice />)
    expect(screen.queryByTestId('inapp-browser-notice')).not.toBeInTheDocument()
  })

  it('shows after a login intent inside Instagram, naming the app, with iOS steps', () => {
    setUA(IG_IOS_UA)
    render(<InAppBrowserNotice />)
    intent()
    const notice = screen.getByTestId('inapp-browser-notice')
    expect(notice).toHaveTextContent("Google sign-in doesn't work inside Instagram")
    expect(notice).toHaveTextContent('Open in external browser')
  })

  it('detects Threads through the shared helper (Barcelona token)', () => {
    setUA(THREADS_IOS_UA)
    render(<InAppBrowserNotice />)
    intent()
    expect(screen.getByTestId('inapp-browser-notice')).toHaveTextContent('inside Threads')
  })

  it('keeps the Android "Open in Chrome" action for Facebook', () => {
    setUA(FB_ANDROID_UA)
    render(<InAppBrowserNotice />)
    intent()
    const notice = screen.getByTestId('inapp-browser-notice')
    expect(notice).toHaveTextContent('inside Facebook')
    expect(screen.getByRole('button', { name: 'Open in Chrome' })).toBeInTheDocument()
  })

  it('never shows in a regular browser, even on login intent', () => {
    setUA(SAFARI_UA)
    render(<InAppBrowserNotice />)
    intent(true)
    expect(screen.queryByTestId('inapp-browser-notice')).not.toBeInTheDocument()
  })

  it('stays closed for panel intents after dismiss, but reappears when Google is tapped', () => {
    setUA(IG_IOS_UA)
    render(<InAppBrowserNotice />)
    intent()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByTestId('inapp-browser-notice')).not.toBeInTheDocument()
    expect(sessionStorage.getItem('destinypal:inapp-notice-dismissed')).toBe('1')

    intent()
    expect(screen.queryByTestId('inapp-browser-notice')).not.toBeInTheDocument()

    intent(true)
    expect(screen.getByTestId('inapp-browser-notice')).toBeInTheDocument()
  })

  it('keeps a Korean copy pair', () => {
    i18nState.locale = 'ko'
    setUA(THREADS_IOS_UA)
    render(<InAppBrowserNotice />)
    intent()
    expect(screen.getByTestId('inapp-browser-notice')).toHaveTextContent(
      '스레드 안에서는 Google 로그인이 막혀요'
    )
  })

  it('stops listening after unmount', () => {
    setUA(IG_IOS_UA)
    const { unmount } = render(<InAppBrowserNotice />)
    unmount()
    expect(() => intent()).not.toThrow()
    expect(screen.queryByTestId('inapp-browser-notice')).not.toBeInTheDocument()
  })
})

// FX-03 — 배너가 닫기(X)·☰ 를 가리지 않게, iOS 에선 Safari 를 직접 열어 보고, 쓰던 질문을 싣는다.
describe('InAppBrowserNotice — no overlap, open Safari, carry the question', () => {
  beforeEach(() => {
    cleanup()
    i18nState.locale = 'en'
    openState.result = 'manual'
    clip.copied = []
    sessionStorage.clear()
    localStorage.clear()
    document.documentElement.style.removeProperty('--inapp-notice-h')
  })
  afterEach(() => {
    cleanup()
    localStorage.clear()
    if (originalUA) Object.defineProperty(window.navigator, 'userAgent', originalUA)
  })

  it('publishes its height as --inapp-notice-h while shown and clears it when dismissed', () => {
    setUA(IG_IOS_UA)
    render(<InAppBrowserNotice />)
    expect(document.documentElement.style.getPropertyValue('--inapp-notice-h')).toBe('')
    intent()
    expect(document.documentElement.style.getPropertyValue('--inapp-notice-h')).toMatch(/^\d+px$/)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(document.documentElement.style.getPropertyValue('--inapp-notice-h')).toBe('')
  })

  it('goes away with the login panel (so it cannot cover the menu afterwards), and comes back next time', async () => {
    setUA(IG_IOS_UA)
    render(<InAppBrowserNotice />)
    intent()
    expect(screen.getByTestId('inapp-browser-notice')).toBeInTheDocument()
    await act(async () => {
      signalLoginPanelClosed()
      await new Promise((r) => setTimeout(r, 5))
    })
    expect(screen.queryByTestId('inapp-browser-notice')).not.toBeInTheDocument()
    // '닫기'가 아니라서 다음 로그인 의도엔 다시 뜬다.
    intent()
    expect(screen.getByTestId('inapp-browser-notice')).toBeInTheDocument()
  })

  it('stays while another login panel with the in-app warning is still open', async () => {
    setUA(IG_IOS_UA)
    render(
      <>
        <InAppBrowserNotice />
        <div data-testid="inapp-browser-warning" />
      </>
    )
    intent()
    await act(async () => {
      signalLoginPanelClosed()
      await new Promise((r) => setTimeout(r, 5))
    })
    expect(screen.getByTestId('inapp-browser-notice')).toBeInTheDocument()
  })

  it('iOS 17+: "Open in Safari" tries Safari, copies the link and explains the fallback', async () => {
    setUA(IG_IOS_UA)
    openState.result = 'attempted'
    render(<InAppBrowserNotice />)
    intent()
    const btn = screen.getByRole('button', { name: 'Open in Safari' })
    await act(async () => {
      fireEvent.click(btn)
    })
    expect(screen.getByTestId('inapp-notice-hint')).toHaveTextContent('Open in external browser')
    expect(clip.copied).toHaveLength(1)
  })

  it('iOS 16: keeps "Copy link"', () => {
    setUA(IG_IOS16_UA)
    render(<InAppBrowserNotice />)
    intent()
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
  })

  it('says the question comes along only when there is one to carry', () => {
    setUA(IG_IOS_UA)
    const { unmount } = render(<InAppBrowserNotice />)
    intent()
    expect(screen.getByTestId('inapp-browser-notice')).not.toHaveTextContent('Your question')
    unmount()

    window.history.replaceState(null, '', '/destiny-counselor?lang=en')
    localStorage.setItem(
      'pending_chat:destiny',
      JSON.stringify({
        savedAt: Date.now(),
        payload: { messages: [{ role: 'user', content: 'Will I find a better job next year?' }] },
      })
    )
    render(<InAppBrowserNotice />)
    intent()
    expect(screen.getByTestId('inapp-browser-notice')).toHaveTextContent(
      'Your question comes along.'
    )
    window.history.replaceState(null, '', '/')
  })
})
