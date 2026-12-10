import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'

const i18nState = vi.hoisted(() => ({ locale: 'en' as 'ko' | 'en' }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: i18nState.locale, setLocale: vi.fn(), t: (k: string) => k }),
}))
vi.mock('@/lib/auth/openExternalBrowser', () => ({
  openInExternalBrowser: vi.fn(() => 'manual'),
}))

import { InAppBrowserNotice } from '@/components/ui/InAppBrowserNotice'
import { signalLoginIntent } from '@/lib/auth/loginIntent'

const IG_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 339.0.0.19.106 (iPhone15,3; iOS 17_5; en_US; en; scale=3.00; 1290x2796; 612563123)'
const THREADS_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 339.0.0.19.106 (iPhone15,3; iOS 17_5; en_US; en; scale=3.00; 1290x2796; 612563123)'
const FB_ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/460.0.0.48.109;]'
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
