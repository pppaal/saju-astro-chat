/**
 * 상담사 CTA '추천 첫 질문' — 칩은 ?draft=(입력창만 채움, 자동 전송 없음)로, 기본 버튼은 기존
 * ?q= 그대로. 클릭은 trackFunnel 로(다른 상담사 버튼과 같은 비콘). '첫 질문 무료' 한 줄은
 * 게스트에게만(가입 보너스는 새 계정에만).
 */
import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useSession } from 'next-auth/react'

const trackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))

import CounselorCTA, { counselorCtaHref } from '@/components/report/CounselorCTA'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { signupQuestions } from '@/lib/config/signupBonus'

const BIRTH = {
  name: 'SynthB',
  birthDate: '1995-03-10',
  birthTime: '09:15',
  birthTimeUnknown: false,
  gender: 'male' as const,
  city: 'Los Angeles',
  latitude: 34.05,
  longitude: -118.24,
  timeZone: 'America/Los_Angeles',
}

const SUGGESTIONS = [
  { id: 'best-day', text: { ko: '12월 14일은?', en: 'What is Dec 14 good for?' } },
  {
    id: 'caution-day',
    text: { ko: '12월 9일은?', en: 'What should I keep in mind around Dec 9?' },
  },
]

function setStatus(status: 'authenticated' | 'unauthenticated' | 'loading') {
  ;(useSession as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
    status,
    data: status === 'authenticated' ? { user: { id: 'u1' } } : null,
    update: vi.fn(),
  })
}

beforeEach(() => {
  trackFunnel.mockClear()
  window.localStorage.clear()
  setStatus('unauthenticated')
})

describe('CounselorCTA suggestions', () => {
  it('renders chips that prefill (draft) instead of auto-sending (q)', () => {
    render(
      <CounselorCTA
        lang="en"
        birth={BIRTH}
        question={{ ko: 'q', en: 'Main question' }}
        suggestions={SUGGESTIONS}
        suggestionEvent="calendar.counselor_question"
        funnelEvent="calendar.counselor_cta"
      />
    )
    const chip = screen.getByRole('link', { name: 'What is Dec 14 good for?' })
    const url = new URL(chip.getAttribute('href') ?? '', 'https://x.test')
    expect(url.pathname).toBe('/destiny-counselor')
    expect(url.searchParams.get('draft')).toBe('What is Dec 14 good for?')
    expect(url.searchParams.has('q')).toBe(false)
    expect(url.searchParams.get('birthDate')).toBe('1995-03-10')

    // 기본 버튼은 기존 동작(?q= 즉시 전송) 그대로.
    const main = screen.getByRole('link', { name: /Ask the destiny counselor/ })
    const mainUrl = new URL(main.getAttribute('href') ?? '', 'https://x.test')
    expect(mainUrl.searchParams.get('q')).toBe('Main question')
    expect(mainUrl.searchParams.has('draft')).toBe(false)
  })

  it('records chip clicks and main clicks with their own funnel events', () => {
    render(
      <CounselorCTA
        lang="en"
        birth={BIRTH}
        suggestions={SUGGESTIONS}
        suggestionEvent="destiny.counselor_question"
        funnelEvent="destiny.counselor_cta"
      />
    )
    fireEvent.click(screen.getByRole('link', { name: 'What should I keep in mind around Dec 9?' }))
    expect(trackFunnel).toHaveBeenLastCalledWith('destiny.counselor_question')
    fireEvent.click(screen.getByRole('link', { name: /Ask the destiny counselor/ }))
    expect(trackFunnel).toHaveBeenLastCalledWith('destiny.counselor_cta')
  })

  it('renders no suggestion block without suggestions', () => {
    render(<CounselorCTA lang="en" birth={BIRTH} />)
    expect(screen.queryByTestId('counselor-suggestions')).toBeNull()
  })

  it('shows the free-questions line to guests only, with the signup bonus number', () => {
    const { unmount } = render(<CounselorCTA lang="en" birth={BIRTH} />)
    expect(screen.getByTestId('counselor-free-line').textContent).toBe(
      `Your first ${signupQuestions(CREDIT_COSTS.counselorTurn)} questions are free when you sign up.`
    )
    unmount()

    setStatus('authenticated')
    const r2 = render(<CounselorCTA lang="en" birth={BIRTH} />)
    expect(screen.queryByTestId('counselor-free-line')).toBeNull()
    r2.unmount()

    setStatus('loading')
    render(<CounselorCTA lang="en" birth={BIRTH} />)
    expect(screen.queryByTestId('counselor-free-line')).toBeNull()
  })
})

describe('counselorCtaHref without birth info', () => {
  it('falls back to the bare counselor with draft or q', () => {
    expect(counselorCtaHref(null, 'Hi there?', 'en', 'prefill')).toBe(
      '/destiny-counselor?lang=en&draft=Hi%20there%3F'
    )
    expect(counselorCtaHref(null, 'Hi there?', 'en')).toBe(
      '/destiny-counselor?lang=en&q=Hi%20there%3F'
    )
    expect(counselorCtaHref(null, '', 'en', 'prefill')).toBe('/destiny-counselor?lang=en')
  })
})
