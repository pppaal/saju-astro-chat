/**
 * /auth/signin · /auth/error — v9 종이 페이지(S2, 브리프 §3.3).
 *  - <h1> 하나(M1) — /auth/signin 은 'Sign in to DestinyPal'(메타 title 과 같은 말, signinCopy ko/en 쌍).
 *  - 상단 바(V9TopBar)는 루트 레이아웃의 <main> 안 → 바로 뒤 SkipTarget, 그다음 제목(K1).
 *  - 로그인 시트와 같은 블록: 값 한 줄(SIGNUP_BONUS) + Google 패널(v9 변형). ?error= 면 패널에 오류 문구
 *    (옛 한국어 기본값이 영어 화면에 새던 자리 — 이제 ko/en 쌍).
 *  - /auth/error: 코드별 제목 · 설명, 다시 로그인(callbackUrl 보존) · 홈으로, 오류 코드는 영문자만.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import React from 'react'
import { PAGE } from '@/components/auth/signinCopy'
import { SIGNUP_BONUS } from '@/lib/credits/creditService'

const state = vi.hoisted(() => ({ locale: 'en' as 'en' | 'ko', query: 'callbackUrl=/profile' }))

vi.mock('next-auth/react', () => ({
  getProviders: vi.fn(() => Promise.resolve({ google: { id: 'google' } })),
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(state.query),
}))
vi.mock('next/link', () => ({
  default: ({ children, ...rest }: { children: React.ReactNode }) => (
    <a {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}>{children}</a>
  ),
}))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({
  default: (props: { errorMessage?: string; variant?: string; callbackUrl?: string }) => (
    <p
      data-testid="panel"
      data-variant={props.variant}
      data-callback={props.callbackUrl}
      data-error={props.errorMessage ?? ''}
    >
      Sign in to continue
    </p>
  ),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: state.locale, t: (_k: string, fallback?: string) => fallback ?? _k }),
}))

import SignInPage from '@/app/auth/signin/page'
import AuthErrorPage from '@/app/auth/error/page'

beforeEach(() => {
  state.locale = 'en'
  state.query = 'callbackUrl=/profile'
})

describe('/auth/signin', () => {
  it('제목 문구는 ko/en 한 쌍 — 메타 title 과 같은 말', () => {
    expect(PAGE.title.en).toBe('Sign in to DestinyPal')
    expect(PAGE.title.ko).toBe('DestinyPal 로그인')
  })

  it.each([
    ['en', 'Sign in to DestinyPal'],
    ['ko', 'DestinyPal 로그인'],
  ] as const)('%s — 제목이 하나, 상단 바 → SkipTarget → 제목 → 패널 순서', async (lang, title) => {
    state.locale = lang
    const { container } = render(<SignInPage />)
    const h1 = await screen.findByRole('heading', { level: 1 })
    expect(h1).toHaveTextContent(title)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const bar = container.querySelector('[data-v9-topbar]') as HTMLElement
    const skip = container.querySelector('[data-skip-target]') as HTMLElement
    const panel = screen.getByTestId('panel')
    expect(bar).not.toBeNull()
    expect(skip).not.toBeNull()
    expect(container.querySelectorAll('[data-skip-target]')).toHaveLength(1)
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(bar, skip)).toBe(true)
    expect(follows(skip, h1)).toBe(true)
    expect(follows(h1, panel)).toBe(true)
    expect(container.querySelector('main')).toBeNull() // 루트 레이아웃의 <main> 하나만
  })

  it('값 한 줄은 SIGNUP_BONUS, 패널은 v9 변형 + callbackUrl 그대로, 오류 없음', async () => {
    render(<SignInPage />)
    const panel = await screen.findByTestId('panel')
    expect(panel).toHaveAttribute('data-variant', 'v9')
    expect(panel).toHaveAttribute('data-callback', '/profile')
    expect(panel).toHaveAttribute('data-error', '')
    expect(document.body).toHaveTextContent(`New accounts get ${SIGNUP_BONUS} free credits`)
  })

  it.each([
    ['en', 'Sign-in didn’t finish. Please try again.'],
    ['ko', '로그인을 마치지 못했어요. 다시 시도해 주세요.'],
  ] as const)('%s — ?error= 면 패널에 오류 문구(ko/en 쌍)', async (lang, message) => {
    state.locale = lang
    state.query = 'error=OAuthSignin'
    render(<SignInPage />)
    expect(await screen.findByTestId('panel')).toHaveAttribute('data-error', message)
  })
})

describe('/auth/error', () => {
  it('아는 코드 — 제목 · 설명 · 다시 로그인(callbackUrl 보존) · 홈으로 · 코드', async () => {
    state.query = 'error=AccessDenied&callbackUrl=/pricing'
    const { container } = render(<AuthErrorPage />)
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Access denied' })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Try signing in again' })).toHaveAttribute(
      'href',
      `/auth/signin?callbackUrl=${encodeURIComponent('/pricing')}`
    )
    expect(screen.getByRole('link', { name: 'Back home' })).toHaveAttribute('href', '/')
    expect(screen.getByText('Error code: AccessDenied')).toBeInTheDocument()
    const skip = container.querySelector('[data-skip-target]') as HTMLElement
    expect(skip.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('모르는 코드는 기본 문구, 영문자가 아닌 코드는 찍지 않는다', async () => {
    state.query = 'error=%3Cb%3Ex%3C%2Fb%3E'
    render(<AuthErrorPage />)
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Sign-in failed')
    expect(screen.queryByText(/Error code/)).toBeNull()
  })

  it('ko — 코드별 문구도 한 쌍', async () => {
    state.locale = 'ko'
    state.query = 'error=Configuration'
    render(<AuthErrorPage />)
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      '잠시 문제가 있었어요'
    )
    expect(screen.getByRole('link', { name: '다시 로그인' })).toBeInTheDocument()
  })
})
