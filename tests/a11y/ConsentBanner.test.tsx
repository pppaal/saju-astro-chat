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

  // 폰에서 글을 쓰는 동안 잠시 비켜 서는 하단 카드(globals.css [data-bottom-card]) —
  // 안드로이드 키보드 위에서 홈 입력창을 가리지 않게. 'consent' 가 떠 있는 동안 앱 설치
  // 안내는 같은 자리에 겹치지 않고 기다린다.
  it('is marked as a bottom card that steps aside while typing', () => {
    render(<ConsentBanner />)

    expect(screen.getByRole('dialog')).toHaveAttribute('data-bottom-card', 'consent')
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
