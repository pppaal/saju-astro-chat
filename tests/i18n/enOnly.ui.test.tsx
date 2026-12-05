/**
 * 영어 전용(owner decision 20, KO_ENABLED=false 기본값) — 클라이언트 표면.
 *
 * - EN/KO 언어 토글이 어디에도 없다(GlobalHeader · AppShell · 홈 HomeNav). 컴포넌트는 남아 있다.
 * - I18nProvider: 서버가 'ko' 를 넘기거나 locale=ko 쿠키가 있어도 'en', setLocale('ko') 는 no-op,
 *   ko 쿠키는 en 으로 덮어쓴다.
 * 스위치를 켠 경로(토글 렌더 · ko 시드)는 기존 a11y/MainPageClient/provider 테스트(스위치 on)가 지킨다.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import React from 'react'

vi.mock('next-auth/react', () => ({
  useSession: vi.fn(() => ({ data: null, status: 'unauthenticated' })),
  signOut: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/pricing',
}))

import GlobalHeader from '@/components/ui/GlobalHeader'
import { AppShell } from '@/components/ui/AppShell'
import HomeNav from '@/app/(main)/home/HomeNav'
import { I18nProvider, useI18n } from '@/i18n/I18nProvider'

const TOGGLE_NAME = /switch to english|한국어로 전환|^(ko|en)\b/i

function LocaleProbe() {
  const { locale, setLocale } = useI18n()
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <button type="button" onClick={() => setLocale('ko')}>
        to-ko
      </button>
    </div>
  )
}

beforeEach(() => {
  document.cookie = 'locale=; max-age=0; path=/'
})
afterEach(() => {
  cleanup()
  document.cookie = 'locale=; max-age=0; path=/'
})

describe('EN-only — no language toggle', () => {
  it('GlobalHeader renders the menu button but no EN/KO toggle', () => {
    render(
      <I18nProvider initialLocale="en">
        <GlobalHeader />
      </I18nProvider>
    )
    expect(screen.getByRole('button', { name: /open menu/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: TOGGLE_NAME })).toBeNull()
  })

  it('AppShell default header has no EN/KO toggle', () => {
    render(
      <I18nProvider initialLocale="en">
        <AppShell>
          <p>body</p>
        </AppShell>
      </I18nProvider>
    )
    expect(screen.queryByRole('button', { name: TOGGLE_NAME })).toBeNull()
  })

  it('HomeNav without onToggleLocale renders only the Sign in pill', () => {
    render(<HomeNav locale="en" isAuthed={false} onSignIn={() => {}} onMenu={() => {}} />)
    expect(screen.queryByRole('button', { name: TOGGLE_NAME })).toBeNull()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('HomeNav keeps the toggle when a handler is passed (re-enable path)', () => {
    render(
      <HomeNav
        locale="en"
        isAuthed={false}
        onToggleLocale={() => {}}
        onSignIn={() => {}}
        onMenu={() => {}}
      />
    )
    expect(screen.getByRole('button', { name: /^ko\b/i })).toBeInTheDocument()
  })
})

describe('EN-only — I18nProvider never serves ko', () => {
  it('initialLocale="ko" from the server still renders en', () => {
    render(
      <I18nProvider initialLocale="ko">
        <LocaleProbe />
      </I18nProvider>
    )
    expect(screen.getByTestId('locale').textContent).toBe('en')
  })

  it('a locale=ko cookie is ignored and rewritten to en', async () => {
    document.cookie = 'locale=ko; path=/'
    render(
      <I18nProvider>
        <LocaleProbe />
      </I18nProvider>
    )
    expect(screen.getByTestId('locale').textContent).toBe('en')
    await act(async () => {})
    expect(document.cookie).toContain('locale=en')
    expect(document.cookie).not.toContain('locale=ko')
  })

  it('setLocale("ko") is a no-op (no reload, stays en)', async () => {
    const reload = vi.fn()
    const replace = vi.fn()
    const original = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...original, href: 'http://localhost/pricing', reload, replace },
    })
    try {
      render(
        <I18nProvider initialLocale="en">
          <LocaleProbe />
        </I18nProvider>
      )
      await act(async () => {
        screen.getByRole('button', { name: 'to-ko' }).click()
      })
      expect(screen.getByTestId('locale').textContent).toBe('en')
      expect(reload).not.toHaveBeenCalled()
      expect(replace).not.toHaveBeenCalled()
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original })
    }
  })
})
