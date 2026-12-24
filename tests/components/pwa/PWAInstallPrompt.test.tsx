import React from 'react'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (_k: string, fallback?: string) => fallback ?? _k }),
}))

const pwaState = vi.hoisted(() => ({ standalone: false, birthDate: '1990-01-01' as string | null }))

vi.mock('@/lib/auth/detectPWA', () => ({
  isStandalonePWA: () => pwaState.standalone,
}))

vi.mock('@/app/(main)/birthInfoStorage', () => ({
  getStoredBirthInfo: () =>
    pwaState.birthDate
      ? { birthDate: pwaState.birthDate, birthTime: '08:00', gender: 'male' }
      : null,
}))

import PWAInstallPrompt from '@/components/pwa/PWAInstallPrompt'

const CHROME_UA =
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36'
const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1'

function setUA(ua: string) {
  Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true })
}

function fireBeforeInstallPrompt() {
  const event = new Event('beforeinstallprompt') as any
  event.prompt = vi.fn().mockResolvedValue(undefined)
  event.userChoice = Promise.resolve({ outcome: 'accepted' })
  act(() => {
    window.dispatchEvent(event)
  })
  return event
}

describe('PWAInstallPrompt', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    pwaState.standalone = false
    pwaState.birthDate = '1990-01-01'
    setUA(CHROME_UA)
  })

  it('renders nothing initially before any install event', () => {
    const { container } = render(<PWAInstallPrompt />)
    expect(container.firstChild).toBeNull()
  })

  it('renders nothing when already running as a standalone PWA', () => {
    pwaState.standalone = true
    const { container } = render(<PWAInstallPrompt />)
    fireBeforeInstallPrompt()
    expect(container.firstChild).toBeNull()
  })

  it("renders nothing in Instagram's own browser, where nobody can install anything", () => {
    setUA(`${CHROME_UA} Instagram 334.0.0.42.95 Android`)
    const { container } = render(<PWAInstallPrompt />)
    fireBeforeInstallPrompt()
    expect(container.firstChild).toBeNull()
  })

  it('renders nothing when permanently dismissed', () => {
    localStorage.setItem('destinypal:pwa:dismissed', '1')
    const { container } = render(<PWAInstallPrompt />)
    fireBeforeInstallPrompt()
    expect(container.firstChild).toBeNull()
  })

  it('renders nothing when the user has no stored birth date', () => {
    pwaState.birthDate = null
    const { container } = render(<PWAInstallPrompt />)
    fireBeforeInstallPrompt()
    expect(container.firstChild).toBeNull()
  })

  it('shows the install banner after a beforeinstallprompt event', async () => {
    render(<PWAInstallPrompt />)
    fireBeforeInstallPrompt()
    expect(await screen.findByRole('region')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Install' })).toBeInTheDocument()
  })

  // 홈의 다섯 칸을 가리는 카드가 아니라 페이지 맨 끝의 한 줄 — 하단 카드 표시도, 대화창도 아니다.
  it('says in Safari on an iPhone how to do it, because no button can', async () => {
    setUA(IOS_SAFARI_UA)
    render(<PWAInstallPrompt />)
    const card = await screen.findByRole('region', { name: 'Put DestinyPal on your home screen' })
    expect(card).not.toHaveAttribute('data-bottom-card')
    expect(card).toHaveTextContent('In Safari, tap Share, then “Add to Home Screen”.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install' })).not.toBeInTheDocument()
  })

  it('calls the deferred prompt and dismisses when the user accepts install', async () => {
    render(<PWAInstallPrompt />)
    const event = fireBeforeInstallPrompt()
    await screen.findByRole('region')

    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    await waitFor(() => expect(event.prompt).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
    expect(localStorage.getItem('destinypal:pwa:dismissed')).toBe('1')
  })

  it('keeps the banner visible (no dismiss flag) when install is declined', async () => {
    render(<PWAInstallPrompt />)
    const event = new Event('beforeinstallprompt') as any
    event.prompt = vi.fn().mockResolvedValue(undefined)
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    act(() => {
      window.dispatchEvent(event)
    })
    await screen.findByRole('region')

    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    await waitFor(() => expect(event.prompt).toHaveBeenCalled())
    expect(localStorage.getItem('destinypal:pwa:dismissed')).toBeNull()
  })

  // 사이트 데이터를 막은 브라우저 — localStorage 를 건드리기만 해도 SecurityError. 예전엔 effect 에서
  // 던져 홈 전체가 오류 화면이 됐다. 이제 조용히 안내를 띄우지 않는다(닫기를 저장할 수 없으니).
  it('renders nothing and does not throw when localStorage access throws', async () => {
    setUA(IOS_SAFARI_UA)
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError')
      },
    })
    try {
      const { container } = render(<PWAInstallPrompt />)
      await act(async () => {})
      expect(container.firstChild).toBeNull()
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original)
      else delete (window as { localStorage?: Storage }).localStorage
    }
    expect(() => window.localStorage.getItem('x')).not.toThrow()
  })

  // The card never comes back after this, so the button is a cross and does not say "Later".
  it('goes away for good with the cross', async () => {
    render(<PWAInstallPrompt />)
    fireBeforeInstallPrompt()
    await screen.findByRole('region')
    expect(
      screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
    ).toEqual(['Install', 'Close'])

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(localStorage.getItem('destinypal:pwa:dismissed')).toBe('1')
  })
})
