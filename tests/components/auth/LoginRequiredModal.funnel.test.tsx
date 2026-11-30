/**
 * 로그인 모달 — 퍼널 계측(S0c).
 *  - 열릴 때마다 signin.shown {surface} 한 번(경로에서 정한 표면만),
 *  - 구글 버튼이 OAuth 로 떠나기 직전 표식(표면 · 시각)을 남기고(GoogleLoginPanel.onSignInStart),
 *  - 인증된 채 돌아오면 LoginModalProvider 가 signin.completed 한 번.
 * 메뉴 · /auth/signin 로그인(표식 없음)은 세지 않는다. 인앱 브라우저 점프는 OAuth 가 아니라 표식 없음.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'

const session = vi.hoisted(() => ({ status: 'unauthenticated' as string }))
const mockSignIn = vi.hoisted(() => vi.fn())
vi.mock('next-auth/react', () => ({
  getProviders: vi.fn(() => Promise.resolve({ google: { id: 'google' } })),
  useSession: () => ({ status: session.status, data: null }),
  signIn: (...a: unknown[]) => mockSignIn(...a),
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/compatibility/counselor' }))
vi.mock('next/link', () => ({
  default: ({ children, ...rest }: { children: React.ReactNode }) => (
    <a {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}>{children}</a>
  ),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en', t: (_k: string, fallback?: string) => fallback ?? _k }),
}))
const mockTrackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({
  trackFunnel: (...a: unknown[]) => mockTrackFunnel(...a),
}))

import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import { LoginModalProvider, useLoginModal } from '@/contexts/LoginModalContext'

const calls = (event: string) => mockTrackFunnel.mock.calls.filter((c) => c[0] === event)

function OpenButton() {
  const { showLogin } = useLoginModal()
  return (
    <button type="button" onClick={() => showLogin()}>
      open sign-in
    </button>
  )
}

beforeEach(() => {
  session.status = 'unauthenticated'
  mockTrackFunnel.mockReset()
  mockSignIn.mockReset()
  window.sessionStorage.clear()
})

afterEach(() => cleanup())

describe('로그인 모달 — signin.shown', () => {
  it('열릴 때 signin.shown {surface} 한 번, 닫았다 다시 열면 또 한 번', async () => {
    render(
      <LoginModalProvider>
        <OpenButton />
      </LoginModalProvider>
    )
    expect(calls('signin.shown')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'open sign-in' }))
    await screen.findByRole('dialog')
    expect(calls('signin.shown')).toEqual([['signin.shown', { surface: 'compat' }]])

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'open sign-in' }))
    await screen.findByRole('dialog')
    expect(calls('signin.shown')).toHaveLength(2)
  })

  it('모달의 구글 버튼(동의 후)은 OAuth 직전에 표식을 남긴다 — 표면 · 시각만', async () => {
    render(
      <LoginModalProvider>
        <OpenButton />
      </LoginModalProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'open sign-in' }))
    await screen.findByRole('dialog')
    const google = await screen.findByRole('button', { name: /Continue with Google/ })
    await waitFor(() => expect(google).not.toBeDisabled())
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(google)
    expect(mockSignIn).toHaveBeenCalledTimes(1)
    const marker = JSON.parse(window.sessionStorage.getItem('dp_funnel_signin') ?? '{}')
    expect(marker.surface).toBe('compat')
    expect(Object.keys(marker).sort()).toEqual(['surface', 'ts'])
  })
})

describe('LoginModalProvider — signin.completed', () => {
  it('표식이 있는 탭이 인증된 채 돌아오면 한 번 세고 표식을 지운다', () => {
    window.sessionStorage.setItem(
      'dp_funnel_signin',
      JSON.stringify({ surface: 'counselor', ts: Date.now() - 30_000 })
    )
    session.status = 'authenticated'
    const { rerender } = render(<LoginModalProvider>{null}</LoginModalProvider>)
    expect(calls('signin.completed')).toEqual([['signin.completed', { surface: 'counselor' }]])
    expect(window.sessionStorage.getItem('dp_funnel_signin')).toBeNull()
    rerender(<LoginModalProvider>{null}</LoginModalProvider>)
    expect(calls('signin.completed')).toHaveLength(1)
  })

  it('표식 없는 로그인(메뉴 · /auth/signin) 은 세지 않는다', () => {
    session.status = 'authenticated'
    render(<LoginModalProvider>{null}</LoginModalProvider>)
    expect(calls('signin.completed')).toHaveLength(0)
  })

  it('아직 인증 전이면 표식을 남겨 둔다', () => {
    window.sessionStorage.setItem(
      'dp_funnel_signin',
      JSON.stringify({ surface: 'tarot', ts: Date.now() })
    )
    session.status = 'loading'
    render(<LoginModalProvider>{null}</LoginModalProvider>)
    expect(calls('signin.completed')).toHaveLength(0)
    expect(window.sessionStorage.getItem('dp_funnel_signin')).not.toBeNull()
  })
})

describe('GoogleLoginPanel — onSignInStart', () => {
  it('동의 전 클릭은 OAuth 도 표식도 없다', () => {
    const onSignInStart = vi.fn()
    render(<GoogleLoginPanel locale="en" onSignInStart={onSignInStart} />)
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }))
    expect(onSignInStart).not.toHaveBeenCalled()
    expect(mockSignIn).not.toHaveBeenCalled()
  })

  it('동의 후 클릭은 onSignInStart 다음 signIn', () => {
    const order: string[] = []
    const onSignInStart = vi.fn(() => order.push('start'))
    mockSignIn.mockImplementation(() => {
      order.push('signIn')
      return Promise.resolve()
    })
    render(<GoogleLoginPanel locale="en" callbackUrl="/tarot" onSignInStart={onSignInStart} />)
    act(() => {
      fireEvent.click(screen.getByRole('checkbox'))
    })
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }))
    expect(order).toEqual(['start', 'signIn'])
    expect(mockSignIn).toHaveBeenCalledWith('google', { callbackUrl: '/tarot' })
  })
})
