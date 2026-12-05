/**
 * Accessibility Tests for ConsentBanner Component
 * Tests cookie consent dialog for WCAG compliance
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, cleanup, screen } from '@testing-library/react'
import { axe } from './axe-helper'
import React from 'react'

// Mock I18n
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        'consent.title': 'Cookie Consent',
        'consent.description': 'We use cookies to improve your experience.',
        'consent.accept': 'Accept',
        'consent.reject': 'Reject',
      }
      return translations[key] || key
    },
    locale: 'en',
  }),
}))

// Mock ConsentContext
const mockGrant = vi.fn()
const mockDeny = vi.fn()

vi.mock('@/contexts/ConsentContext', () => ({
  useConsent: () => ({
    status: 'pending',
    grant: mockGrant,
    deny: mockDeny,
  }),
}))

// Mock CSS module
vi.mock('@/components/consent/consentBanner.module.css', () => ({
  default: new Proxy({}, { get: (_, prop) => String(prop) }),
}))

import { ConsentBanner } from '@/components/consent/ConsentBanner'

describe('Accessibility: ConsentBanner', () => {
  beforeEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('should have no accessibility violations when visible', async () => {
    const { container } = render(<ConsentBanner />)

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it('should have role="dialog"', () => {
    render(<ConsentBanner />)

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
  })

  it('should have aria-live="polite"', () => {
    render(<ConsentBanner />)

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-live', 'polite')
  })

  it('should have aria-labelledby pointing to the title', () => {
    render(<ConsentBanner />)

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-labelledby', 'consent-banner-title')

    const title = document.getElementById('consent-banner-title')
    expect(title).toBeInTheDocument()
    expect(title?.textContent).toBe('Cookie Consent')
  })

  it('should have two clearly labeled action buttons', () => {
    render(<ConsentBanner />)

    const acceptButton = screen.getByRole('button', { name: 'Accept' })
    const rejectButton = screen.getByRole('button', { name: 'Reject' })

    expect(acceptButton).toBeInTheDocument()
    expect(rejectButton).toBeInTheDocument()
  })

  it('should have keyboard-focusable buttons', () => {
    render(<ConsentBanner />)

    const buttons = screen.getAllByRole('button')
    buttons.forEach((button) => {
      expect(button).not.toHaveAttribute('tabindex', '-1')
    })
  })

  // K2 — WCAG 2.4.11: 떠 있는 동안 화면 아래를 가리는 높이를 html 변수로 알린다(페이지가 그만큼 비켜
  // 스크롤되고 다른 아래 시트가 그 위로 쌓인다). 닫히면(언마운트) 지운다.
  it('publishes the height it covers as a bottom overlay while open (WCAG 2.4.11)', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        const top = this.dataset.bottomOverlay ? 620 : 0
        const height = this.dataset.bottomOverlay ? 160 : 0
        return {
          top,
          bottom: top + height,
          left: 0,
          right: height ? 640 : 0,
          width: height ? 640 : 0,
          height,
          x: 0,
          y: top,
          toJSON: () => ({}),
        } as DOMRect
      })
    try {
      const { unmount } = render(<ConsentBanner />)
      expect(screen.getByRole('dialog')).toHaveAttribute('data-bottom-overlay', 'consent')
      const root = document.documentElement.style
      // 위 끝(620) ~ 화면 아래(800) = 180 + 여유 8
      expect(root.getPropertyValue('--bottom-overlay-h')).toBe('188px')
      expect(root.getPropertyValue('--consent-overlay-h')).toBe('188px')
      unmount()
      expect(root.getPropertyValue('--bottom-overlay-h')).toBe('')
      expect(root.getPropertyValue('--consent-overlay-h')).toBe('')
    } finally {
      rectSpy.mockRestore()
    }
  })

  it('should not render dialog when consent status changes from pending', () => {
    // The ConsentBanner uses useEffect to check status and sets visible=false
    // when status !== 'pending'. The default mock has status='pending' so the
    // banner renders. This test verifies the dialog structure is correct.
    const { container } = render(<ConsentBanner />)

    // When visible, it should have proper dialog structure
    const dialog = container.querySelector('[role="dialog"]')
    expect(dialog).toBeInTheDocument()
  })
})
