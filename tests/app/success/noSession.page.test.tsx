/**
 * /success 를 결제 세션 없이(주소 직접 입력·북마크) 열면 "처리 중" 스피너 대신 중립 안내와
 * 갈 곳(요금제·홈)을 보여 준다. 세션 id 가 있으면 기존 흐름(처리 중 → polling) 그대로.
 * 표시만 바뀐다 — 크레딧·결제 로직(polling·GA4)은 건드리지 않는다.
 */
import React from 'react'
import { render, screen, cleanup } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

let search = ''
let authStatus: 'authenticated' | 'unauthenticated' = 'unauthenticated'

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/success',
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    status: authStatus,
    data: authStatus === 'authenticated' ? { user: { email: 'synth@example.test' } } : null,
    update: vi.fn(async () => null),
  }),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (k: string) => k, locale: 'en' }),
}))

import SuccessPage from '@/app/success/page'

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  search = ''
  authStatus = 'unauthenticated'
  window.localStorage.clear()
  fetchMock = vi.fn(async () => new Response('{}'))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/success without a checkout session', () => {
  it('shows a neutral message with pricing and home links instead of a spinner', () => {
    render(<SuccessPage />)
    expect(screen.getByTestId('success-no-session')).toBeInTheDocument()
    expect(screen.getByText('No payment to confirm here')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See credit packs' })).toHaveAttribute(
      'href',
      '/pricing'
    )
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/')
    // 결제를 단정하는 문구·스피너·영수증 안내가 없다.
    expect(screen.queryByText(/Processing your payment/)).not.toBeInTheDocument()
    expect(screen.queryByText('success.message')).not.toBeInTheDocument()
    expect(screen.queryByText('success.emailNote')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Processing')).not.toBeInTheDocument()
  })

  it('does not poll credits when signed in but no session id', () => {
    authStatus = 'authenticated'
    render(<SuccessPage />)
    expect(screen.getByText('No payment to confirm here')).toBeInTheDocument()
    const urls = fetchMock.mock.calls.map((c) => String(c[0]))
    expect(urls.some((u) => u.includes('/api/me/credits'))).toBe(false)
  })

  it('keeps the existing processing view when a session id is present', () => {
    search = 'session_id=cs_test_a1B2c3D4e5F6&pack=mini'
    render(<SuccessPage />)
    expect(screen.queryByTestId('success-no-session')).not.toBeInTheDocument()
    expect(screen.getByText('Processing your payment…')).toBeInTheDocument()
    expect(screen.getByText('success.message')).toBeInTheDocument()
  })
})
