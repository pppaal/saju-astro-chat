/**
 * /2027 '열기'의 로그인 창(성장 계획 #1) — 실제 모달 + 실제 로그인 패널.
 *  - 맥락 'year_report': 'Sign in to unlock your full 2027' + 가격 · 덮는 팩(pricing.ts) · 'Your free
 *    preview stays.' — 인앱 브라우저에서도 같은 글.
 *  - 이메일 코드 로그인이 켜진 배포(getProviders 에 'email-code' — 서버 플래그 AUTH_EMAIL_CODE)면 같은 패널에
 *    'Continue with email'. 인스타그램 · 스레드 인앱에선 이메일이 먼저(펼침). 코드에서 켜지 않는다 — 여기선
 *    providers 목만 켠다.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'

vi.mock('next-auth/react', () => ({
  signIn: vi.fn(),
  useSession: () => ({ status: 'unauthenticated' }),
  getProviders: vi.fn(async () => ({
    google: { id: 'google', name: 'Google', type: 'oidc' },
    'email-code': { id: 'email-code', name: 'Email code', type: 'credentials' },
  })),
}))
vi.mock('next/link', () => ({
  default: ({ children, ...rest }: { children: React.ReactNode }) => (
    <a {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}>{children}</a>
  ),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  I18nProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useI18n: () => ({
    locale: 'en',
    setLocale: vi.fn(),
    t: (_key: string, fallback?: string) => fallback ?? _key,
  }),
}))
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: vi.fn() }))

import '@/components/auth/LoginRequiredModal' // fetched on demand: read once here, a slow machine cannot fail a test
import { LoginModalProvider, useLoginModal } from '@/contexts/LoginModalContext'
import { loginPromptCopy } from '@/lib/auth/loginPrompt'

const UAS = {
  instagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 321.0.0.0 (iPhone14,5; iOS 17_4; en_US)',
  threads:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A.240205.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/122.0.6261.105 Mobile Safari/537.36 Barcelona 321.0.0.0',
  safari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
}

let restoreUa: () => void = () => {}
function setUserAgent(ua: string) {
  const original = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent')
  Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true })
  restoreUa = () => {
    if (original) Object.defineProperty(window.navigator, 'userAgent', original)
  }
}

function Opener() {
  const { showLogin } = useLoginModal()
  return (
    <button type="button" onClick={() => showLogin('/2027?date=1992-03-14', 'year_report')}>
      unlock
    </button>
  )
}

async function openPrompt() {
  render(
    <LoginModalProvider>
      <Opener />
    </LoginModalProvider>
  )
  fireEvent.click(screen.getByText('unlock'))
  await screen.findByRole('dialog')
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0))
  })
}

beforeEach(() => {
  window.history.pushState({}, '', '/2027')
})
afterEach(() => {
  cleanup()
  restoreUa()
})

describe('/2027 unlock login prompt', () => {
  const copy = loginPromptCopy('year_report', 'en')

  for (const [name, ua] of Object.entries(UAS)) {
    it(`${name}: year copy + 'Continue with email' in the same panel`, async () => {
      setUserAgent(ua)
      await openPrompt()
      expect(screen.getByRole('heading', { name: copy.title })).toBeInTheDocument()
      expect(screen.getByText(`${copy.body} ${copy.note}`)).toBeInTheDocument()
      expect(screen.getByText(/Your free preview stays\./)).toBeInTheDocument()
      if (name === 'safari') {
        // 일반 브라우저: 구글 아래 접힌 'Continue with email'.
        expect(screen.getByTestId('email-code-open')).toHaveTextContent('Continue with email')
      } else {
        // 인앱: 이메일이 먼저, 펼친 채(입력 칸이 바로 보인다).
        expect(screen.getByTestId('email-code-login')).toBeInTheDocument()
        expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
      }
    })
  }
})
