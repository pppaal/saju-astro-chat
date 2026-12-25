import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/components/ui/ScrollToTop', () => ({ default: () => null }))
vi.mock('@/app/faq/faq.module.css', () => ({
  default: new Proxy({}, { get: (_t, k: string) => k }),
}))

import FaqPage from '@/app/faq/page'

afterEach(() => cleanup())

// FAQ 답변이 코드로 확인한 사실만 말하는지 — 실제 렌더 텍스트로 확인.
describe('FAQ page (honest copy)', () => {
  it('says what is free, what takes credits and how long they last', () => {
    render(<FaqPage />)
    const text = document.body.textContent ?? ''
    expect(text).toContain('These are free and need no credits: the Saju × astrology report')
    expect(text).toContain('for your whole 2027 calendar (25 credits)')
    expect(text).toContain('Each counselor question uses 1 credit')
    expect(text).toContain('Purchased credits are valid for 3 months from the purchase date')
    expect(text).toContain('the 5 free sign-up credits for 90 days')
    expect(text).not.toMatch(/extended Yearly\/Monthly\/Daily/i)
  })

  it('does not describe a password reset flow (Google sign-in only)', () => {
    render(<FaqPage />)
    expect(
      screen.getByText(/uses Google sign-in, so there's no separate DestinyPal password/)
    ).toBeInTheDocument()
  })

  it('does not claim Korean support while the product ships English-only', () => {
    render(<FaqPage />)
    expect(screen.getByText('DestinyPal is currently available in English.')).toBeInTheDocument()
  })
})
