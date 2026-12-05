/**
 * 로그인 시트 v9(S2, 브리프 §3.3 · 시안 SignIn9) — 진짜 GoogleLoginPanel(v9 변형)과 함께 그린다.
 *  - 맥락 제목: 호출부가 준 context(+ 궁합 상대 이름) 우선, 없으면 경로의 퍼널 표면으로.
 *  - 값 한 줄 · 판독 띠의 수는 SIGNUP_BONUS(creditService) — 'FREE!' 없음.
 *  - 약관 동의 전 Google 버튼은 aria-disabled + 이유 줄, 누르면 동의 상자로 포커스. 동의하면 풀린다.
 *  - V9Scope 포털(document.body) 안 — 뒤 페이지의 data-surface 를 바꾸지 않는다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import React from 'react'

const nav = vi.hoisted(() => ({ pathname: '/destiny-counselor' }))
const mockSignIn = vi.hoisted(() => vi.fn())
vi.mock('next-auth/react', () => ({
  getProviders: vi.fn(() => Promise.resolve({ google: { id: 'google' } })),
  useSession: () => ({ status: 'unauthenticated', data: null }),
  signIn: (...a: unknown[]) => mockSignIn(...a),
}))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))
vi.mock('next/link', () => ({
  default: ({ children, ...rest }: { children: React.ReactNode }) => (
    <a {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}>{children}</a>
  ),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en', t: (_k: string, fallback?: string) => fallback ?? _k }),
}))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))

import LoginRequiredModal from '@/components/auth/LoginRequiredModal'
import { LoginModalProvider, useLoginModal } from '@/contexts/LoginModalContext'
import { SIGNUP_BONUS } from '@/lib/credits/creditService'

async function settle() {
  for (let i = 0; i < 2; i++) {
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
    })
  }
}

beforeEach(() => {
  nav.pathname = '/destiny-counselor'
  mockSignIn.mockReset()
  window.sessionStorage.clear()
})
afterEach(() => cleanup())

describe('맥락 제목', () => {
  it.each([
    ['/destiny-counselor', 'Sign in to send your question.'],
    ['/compatibility/counselor', 'Sign in to ask about the two of you.'],
    ['/tarot/love/three-card', 'Sign in to read your cards.'],
    ['/pricing', 'Sign in to buy credits.'],
    ['/profile', 'Sign in to keep going.'],
  ])('경로 %s → %s', async (pathname, title) => {
    nav.pathname = pathname
    render(<LoginRequiredModal isOpen onClose={vi.fn()} />)
    await settle()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(title)
    expect(screen.getByRole('dialog')).toHaveAccessibleName(`Sign in required ${title}`)
  })

  it('호출부가 준 맥락 · 상대 이름이 경로보다 앞선다(showLogin 두 번째 인자)', async () => {
    function Opener() {
      const { showLogin } = useLoginModal()
      return (
        <button
          type="button"
          onClick={() =>
            showLogin('/compatibility/counselor', { context: 'compat', partnerName: 'Alex' })
          }
        >
          open
        </button>
      )
    }
    render(
      <LoginModalProvider>
        <Opener />
      </LoginModalProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'open' }))
    await settle()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'Sign in to ask about you and Alex.'
    )
  })
})

describe('값 한 줄 · 판독 띠', () => {
  it('수는 SIGNUP_BONUS, 카드 불필요 · 해지 없음 — FREE! 없음', async () => {
    render(<LoginRequiredModal isOpen onClose={vi.fn()} />)
    await settle()
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent(
      `New accounts get ${SIGNUP_BONUS} free credits — about ${SIGNUP_BONUS} questions. No card needed, nothing to cancel.`
    )
    // 값 한 줄이 대화상자 설명(aria-describedby).
    expect(dialog).toHaveAccessibleDescription(/No card needed, nothing to cancel\./)
    const readout = screen.getByLabelText('What a new account gets')
    expect(within(readout).getByText('Free')).toBeInTheDocument()
    expect(readout).toHaveTextContent(String(SIGNUP_BONUS))
    expect(readout).toHaveTextContent('not needed')
    expect(readout).toHaveTextContent('chart + chats')
    expect(dialog.textContent).not.toMatch(/FREE!|it's FREE/i)
  })

  it('포털은 V9Scope(document.body) — 페이지 배경 표지(data-surface)를 만들지 않는다', async () => {
    render(<LoginRequiredModal isOpen onClose={vi.fn()} />)
    await settle()
    const dialog = screen.getByTestId('signin-sheet')
    expect(dialog.closest('[data-v9-scope]')?.parentElement).toBe(document.body)
    expect(document.querySelector('[data-surface]')).toBeNull()
  })
})

describe('약관 동의 → Google', () => {
  it('동의 전: aria-disabled + 이유 줄, 누르면 동의 상자로 포커스 · OAuth 없음', async () => {
    render(<LoginRequiredModal isOpen onClose={vi.fn()} />)
    await settle()
    const google = screen.getByRole('button', { name: 'Continue with Google' })
    // jsdom 의 이름 계산은 링크 뒤에 빈칸을 하나 끼운다('Policy .') — 문장 앞부분으로 찾는다.
    const box = screen.getByRole('checkbox', {
      name: /^I agree to the Terms and the Privacy Policy/,
    })
    expect(google).toHaveAttribute('aria-disabled', 'true')
    expect(google).toHaveAccessibleDescription('Tick the box above to continue.')
    fireEvent.click(google)
    expect(box).toHaveFocus()
    expect(mockSignIn).not.toHaveBeenCalled()
  })

  it('동의 후: 버튼이 풀리고 signIn(google, 돌아올 곳) — 표식(표면)을 먼저 남긴다', async () => {
    render(<LoginRequiredModal isOpen onClose={vi.fn()} callbackUrl="/destiny-counselor?q=x" />)
    await settle()
    const google = screen.getByRole('button', { name: 'Continue with Google' })
    fireEvent.click(screen.getByRole('checkbox'))
    await waitFor(() => expect(google).not.toHaveAttribute('aria-disabled'))
    fireEvent.click(google)
    expect(mockSignIn).toHaveBeenCalledWith('google', { callbackUrl: '/destiny-counselor?q=x' })
    const marker = JSON.parse(window.sessionStorage.getItem('dp_funnel_signin') ?? '{}')
    expect(marker.surface).toBe('counselor')
  })

  it("약관 · 개인정보 링크는 새 탭으로 — 이름 'Terms' · 'Privacy Policy'", async () => {
    render(<LoginRequiredModal isOpen onClose={vi.fn()} />)
    await settle()
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/policy/terms')
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      '/policy/privacy'
    )
  })
})
