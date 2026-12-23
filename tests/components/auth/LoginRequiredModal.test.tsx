import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'

const session = vi.hoisted(() => ({ status: 'unauthenticated' }))
vi.mock('next-auth/react', () => ({
  getProviders: vi.fn(async () => ({ google: {} })),
  useSession: () => ({ status: session.status }),
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/destiny-counselor' }))
const i18n = vi.hoisted(() => ({ locale: 'en' as 'en' | 'ko' }))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: i18n.locale }) }))
const inApp = vi.hoisted(() => ({ value: false }))
vi.mock('@/lib/auth/detectInAppBrowser', () => ({ isInAppBrowser: () => inApp.value }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({
  default: ({ callbackUrl }: { callbackUrl?: string }) => (
    <div data-testid="google-panel" data-callback={callbackUrl} />
  ),
}))

import '@/components/auth/LoginRequiredModal' // fetched on demand: read once here, a slow machine cannot fail a test
import { LoginModalProvider, useLoginModal } from '@/contexts/LoginModalContext'
import { CREDIT_MODAL_EVENT } from '@/lib/api/ApiClient'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

function Opener({ cb, ctx }: { cb?: string; ctx?: 'counselor' | 'tarot' | 'compatibility' }) {
  const { showLogin } = useLoginModal()
  return (
    <button type="button" onClick={() => showLogin(cb, ctx)}>
      open
    </button>
  )
}

function renderProvider(props: React.ComponentProps<typeof Opener> = {}) {
  return render(
    <LoginModalProvider>
      <Opener {...props} />
    </LoginModalProvider>
  )
}

beforeEach(() => {
  i18n.locale = 'en'
  inApp.value = false
  // 모달은 복귀 경로를 window.location(경로+쿼리)에서 만든다 — usePathname 목과 맞춘다.
  window.history.pushState({}, '', '/destiny-counselor')
})
afterEach(() => cleanup())

describe('LoginRequiredModal copy by context', () => {
  it('generic (no context): free sign-in + bonus, no saved-question promise', async () => {
    renderProvider()
    fireEvent.click(screen.getByText('open'))
    expect(await screen.findByRole('heading', { name: 'Sign in — it’s free' })).toBeInTheDocument()
    expect(
      screen.getByText(`New accounts get ${SIGNUP_BONUS_CREDITS} free credits.`, { exact: false })
    ).toBeInTheDocument()
    expect(screen.queryByText(/question is saved/i)).toBeNull()
  })

  it('counselor: says the question is saved and is sent after sign-in (bonus for new accounts)', async () => {
    renderProvider({ ctx: 'counselor' })
    fireEvent.click(screen.getByText('open'))
    expect(
      await screen.findByRole('heading', { name: 'Your question is saved' })
    ).toBeInTheDocument()
    expect(screen.getByText(/New here\? Sign up free/)).toBeInTheDocument()
    expect(screen.getByText(/we’ll send your question for you/)).toBeInTheDocument()
    // 복귀 경로 기본값은 현재 페이지.
    expect(screen.getByTestId('google-panel')).toHaveAttribute(
      'data-callback',
      '/destiny-counselor'
    )
  })

  it('in an in-app browser it drops the saved-question promise', async () => {
    inApp.value = true
    renderProvider({ ctx: 'counselor' })
    fireEvent.click(screen.getByText('open'))
    expect(await screen.findByRole('heading', { name: 'Sign in — it’s free' })).toBeInTheDocument()
    expect(screen.queryByText(/question is saved/i)).toBeNull()
  })

  it('ko pair renders', async () => {
    i18n.locale = 'ko'
    renderProvider({ ctx: 'tarot' })
    fireEvent.click(screen.getByText('open'))
    expect(await screen.findByRole('heading', { name: '질문은 저장해 뒀어요' })).toBeInTheDocument()
    expect(screen.getByText(/리딩으로 돌아가요/)).toBeInTheDocument()
  })

  it('a 401 signal opens the modal with the context apiFetch attached', async () => {
    renderProvider()
    act(() => {
      window.dispatchEvent(
        new CustomEvent(CREDIT_MODAL_EVENT, { detail: { kind: 'guest', context: 'compatibility' } })
      )
    })
    expect(
      await screen.findByRole('heading', { name: 'Your question is saved' })
    ).toBeInTheDocument()
    expect(screen.getByText(/both people still filled in/)).toBeInTheDocument()
  })

  it('a 401 signal does not override a prompt that is already open', async () => {
    renderProvider({ cb: '/tarot/x/y?question=q&autostart=1', ctx: 'tarot' })
    fireEvent.click(screen.getByText('open'))
    act(() => {
      window.dispatchEvent(new CustomEvent(CREDIT_MODAL_EVENT, { detail: { kind: 'guest' } }))
    })
    expect(await screen.findByText(/take you right back to your reading/)).toBeInTheDocument()
    expect(screen.getByTestId('google-panel')).toHaveAttribute(
      'data-callback',
      '/tarot/x/y?question=q&autostart=1'
    )
  })
})

/** The page still takes them for signed in, the server does not (401): the session is over. */
describe('LoginRequiredModal after the session ended', () => {
  const signal = (context?: string) =>
    act(() => {
      window.dispatchEvent(
        new CustomEvent(CREDIT_MODAL_EVENT, { detail: { kind: 'guest', context } })
      )
    })

  beforeEach(() => {
    session.status = 'authenticated'
  })
  afterEach(() => {
    session.status = 'unauthenticated'
  })

  it('says so, says what is safe, and offers no sign-up bonus to somebody with an account', async () => {
    renderProvider()
    signal()
    const dialog = await screen.findByRole('dialog', { name: 'You’ve been signed out' })
    expect(dialog).toHaveAccessibleDescription(
      'Please sign in again to go on. Your credits and saved readings stay with your account.'
    )
    expect(dialog).not.toHaveTextContent(/free/)
  })

  it('says that the question is saved, but not in an app that opens another browser', async () => {
    renderProvider()
    signal('counselor')
    expect(await screen.findByRole('dialog')).toHaveTextContent(/Your question is saved\./)
    cleanup()

    inApp.value = true
    renderProvider()
    signal('counselor')
    const dialog = await screen.findByRole('dialog', { name: 'You’ve been signed out' })
    expect(dialog).not.toHaveTextContent(/saved\. Sign in/)
  })
})

describe('LoginRequiredModal as a window', () => {
  it('closes with "Not now", with Escape and with a tap beside it', async () => {
    renderProvider()
    const ways = [
      () => fireEvent.click(screen.getByRole('button', { name: 'Not now' })),
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      () => fireEvent.click(screen.getByRole('dialog')),
    ]
    for (const close of ways) {
      fireEvent.click(screen.getByText('open'))
      await screen.findByRole('dialog')
      close()
      expect(screen.queryByRole('dialog')).toBeNull()
    }
  })
})
