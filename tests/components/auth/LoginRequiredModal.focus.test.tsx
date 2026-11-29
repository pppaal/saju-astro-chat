/**
 * 로그인 모달(LoginRequiredModal, LoginModalProvider) — 키보드 · 보조기기 동작(M1).
 * 예전엔 비로그인 /compatibility 에서 모달이 열려도 포커스가 뒤에 남아 Tab 이 뒤의 폼만 돌았다.
 * 이제: 포커스는 모달 안(닫기), Tab/Shift+Tab 은 모달 안에서 돌고, 뒤의 페이지는 inert, Esc 로 닫히며,
 * 닫히면 연 버튼으로 돌아간다. 401 신호(CREDIT_MODAL_EVENT kind:'guest')로 열려도 같다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'

vi.mock('next-auth/react', () => ({
  getProviders: vi.fn(() => Promise.resolve({ google: { id: 'google' } })),
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/compatibility' }))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
// Google 버튼 + 약관 동의 줄 — 실제 패널의 in-app 감지 · 추적은 이 테스트 밖.
vi.mock('@/components/auth/GoogleLoginPanel', () => ({
  default: () => (
    <div>
      <button type="button">Continue with Google</button>
      <a href="/policy/terms">Terms</a>
    </div>
  ),
}))

import LoginRequiredModal from '@/components/auth/LoginRequiredModal'
import { LoginModalProvider, useLoginModal } from '@/contexts/LoginModalContext'
import { CREDIT_MODAL_EVENT } from '@/lib/api/client'

async function nextFrame() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
  })
}

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  act(() => {
    ;(document.activeElement ?? document.body).dispatchEvent(event)
  })
  return event
}

/** /compatibility 의 폼처럼 모달 뒤에 컨트롤이 있는 페이지. */
function CompatibilityForm({ children }: { children?: ReactNode }) {
  return (
    <div data-testid="page">
      <label>
        Your name
        <input />
      </label>
      <button type="button">Analyze</button>
      {children}
    </div>
  )
}

function OpenButton() {
  const { showLogin } = useLoginModal()
  return (
    <button type="button" onClick={() => showLogin('/compatibility')}>
      Start
    </button>
  )
}

beforeEach(() => {
  document.body.style.overflow = ''
})

describe('LoginRequiredModal — 포커스는 모달 안에', () => {
  it('열리면 닫기 버튼에 포커스, Tab 은 모달 안에서 돌고 뒤의 폼은 inert', async () => {
    render(
      <>
        <CompatibilityForm />
        <LoginRequiredModal isOpen onClose={vi.fn()} />
      </>
    )
    await nextFrame()
    const dialog = screen.getByRole('dialog', { name: 'Sign in required' })
    const close = screen.getByRole('button', { name: 'Close' })
    expect(close).toHaveFocus()
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByTestId('page').closest('[inert]')).not.toBeNull()

    // 마지막 컨트롤(약관 링크)에서 Tab → 닫기, 닫기에서 Shift+Tab → 마지막.
    const last = screen.getByRole('link', { name: 'Terms' })
    act(() => last.focus())
    expect(press('Tab').defaultPrevented).toBe(true)
    expect(close).toHaveFocus()
    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(true)
    expect(last).toHaveFocus()
  })

  it('Esc 로 닫는다(onClose)', async () => {
    const onClose = vi.fn()
    render(<LoginRequiredModal isOpen onClose={onClose} />)
    await nextFrame()
    press('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('LoginModalProvider — 연 자리로 돌아간다', () => {
  it('showLogin 으로 열고 Esc 로 닫으면 연 버튼에 포커스, inert 는 모두 풀린다', async () => {
    render(
      <LoginModalProvider>
        <CompatibilityForm>
          <OpenButton />
        </CompatibilityForm>
      </LoginModalProvider>
    )
    const opener = screen.getByRole('button', { name: 'Start' })
    act(() => opener.focus())
    act(() => opener.click())
    await nextFrame()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()

    press('Escape')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(opener).toHaveFocus()
    expect(document.querySelectorAll('[inert]')).toHaveLength(0)
  })

  it('비로그인 401 신호(kind: guest)로 열려도 포커스가 모달 안으로 간다 — 뒤의 폼에 남지 않는다', async () => {
    render(
      <LoginModalProvider>
        <CompatibilityForm />
      </LoginModalProvider>
    )
    act(() => screen.getByRole('textbox').focus())
    act(() => {
      window.dispatchEvent(new CustomEvent(CREDIT_MODAL_EVENT, { detail: { kind: 'guest' } }))
    })
    await nextFrame()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    expect(screen.getByTestId('page').closest('[inert]')).not.toBeNull()
  })
})
