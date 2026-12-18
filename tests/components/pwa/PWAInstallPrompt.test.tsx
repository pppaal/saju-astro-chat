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
import { BOTTOM_TOAST_STYLE } from '@/components/ui/bottomToastStyle'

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
    const { container } = render(<PWAInstallPrompt locale="en" />)
    expect(container.firstChild).toBeNull()
  })

  it('renders nothing when already running as a standalone PWA', () => {
    pwaState.standalone = true
    const { container } = render(<PWAInstallPrompt locale="en" />)
    fireBeforeInstallPrompt()
    expect(container.firstChild).toBeNull()
  })

  it('renders nothing when permanently dismissed', () => {
    localStorage.setItem('destinypal:pwa:dismissed', '1')
    const { container } = render(<PWAInstallPrompt locale="en" />)
    fireBeforeInstallPrompt()
    expect(container.firstChild).toBeNull()
  })

  it('renders nothing when the user has no stored birth date', () => {
    pwaState.birthDate = null
    const { container } = render(<PWAInstallPrompt locale="en" />)
    fireBeforeInstallPrompt()
    expect(container.firstChild).toBeNull()
  })

  it('shows the install banner after a beforeinstallprompt event', async () => {
    render(<PWAInstallPrompt locale="en" />)
    fireBeforeInstallPrompt()
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Install' })).toBeInTheDocument()
  })

  // 폰에서 전역 [role='dialog'] { position: fixed; inset: 0 } 규칙이 이 카드를 화면 전체 흰 상자로
  // 늘렸다. 위치를 인라인으로 박아(top: auto, bottom 여백) 아래 카드로 남게 한다.
  it('pins the banner to the bottom with inline offsets (not stretched full screen)', async () => {
    setUA(IOS_SAFARI_UA)
    render(<PWAInstallPrompt locale="en" />)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.style.top).toBe('auto')
    expect(dialog.style.overflowY).toBe('visible')
    // 폰에서 글을 쓰는 동안 비켜 서고, 쿠키 동의 배너가 떠 있으면 그동안 기다리는 하단 카드
    // (globals.css [data-bottom-card]).
    expect(dialog).toHaveAttribute('data-bottom-card', 'install')
    // max()/env() 값은 테스트 DOM 이 버리므로 공용 스타일 상수로 확인한다.
    expect(BOTTOM_TOAST_STYLE.bottom).toContain('safe-area-inset-bottom')
    expect(BOTTOM_TOAST_STYLE.left).toBeTruthy()
    expect(BOTTOM_TOAST_STYLE.right).toBeTruthy()
  })

  it('shows the iOS guide variant (no install button) on iOS Safari', async () => {
    setUA(IOS_SAFARI_UA)
    render(<PWAInstallPrompt locale="en" />)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Install' })).not.toBeInTheDocument()
  })

  it('calls the deferred prompt and dismisses when the user accepts install', async () => {
    render(<PWAInstallPrompt locale="en" />)
    const event = fireBeforeInstallPrompt()
    await screen.findByRole('dialog')

    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    await waitFor(() => expect(event.prompt).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(localStorage.getItem('destinypal:pwa:dismissed')).toBe('1')
  })

  it('keeps the banner visible (no dismiss flag) when install is declined', async () => {
    render(<PWAInstallPrompt locale="en" />)
    const event = new Event('beforeinstallprompt') as any
    event.prompt = vi.fn().mockResolvedValue(undefined)
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    act(() => {
      window.dispatchEvent(event)
    })
    await screen.findByRole('dialog')

    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    await waitFor(() => expect(event.prompt).toHaveBeenCalled())
    expect(localStorage.getItem('destinypal:pwa:dismissed')).toBeNull()
  })

  it('dismisses via the "Later" button and persists the flag', async () => {
    render(<PWAInstallPrompt locale="en" />)
    fireBeforeInstallPrompt()
    await screen.findByRole('dialog')

    fireEvent.click(screen.getByRole('button', { name: 'Later' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem('destinypal:pwa:dismissed')).toBe('1')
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
      const { container } = render(<PWAInstallPrompt locale="en" />)
      await act(async () => {})
      expect(container.firstChild).toBeNull()
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original)
      else delete (window as { localStorage?: Storage }).localStorage
    }
    expect(() => window.localStorage.getItem('x')).not.toThrow()
  })

  it('dismisses via the close (✕) button', async () => {
    render(<PWAInstallPrompt locale="en" />)
    fireBeforeInstallPrompt()
    await screen.findByRole('dialog')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem('destinypal:pwa:dismissed')).toBe('1')
  })
})
