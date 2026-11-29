/**
 * /auth/signin — 페이지에 <h1> 이 하나 있다(M1). 예전엔 Google 패널의 '로그인하고 계속하기' <p> 뿐이라
 * 제목 구조 · 스크린리더 제목 탐색에 이 페이지의 제목이 없었다. 문구는 ko/en 한 쌍(common.json
 * auth.signInTitle) — 메타 title 과 같은 말.
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import en from '@/i18n/locales/en/common.json'
import ko from '@/i18n/locales/ko/common.json'

const locale = vi.hoisted(() => ({ current: 'en' as 'en' | 'ko' }))

vi.mock('next-auth/react', () => ({
  getProviders: vi.fn(() => Promise.resolve({ google: { id: 'google' } })),
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('callbackUrl=/profile'),
}))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({
  default: () => <p>Sign in to continue</p>,
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({
    locale: locale.current,
    // 실제 사전에서 찾는다 — 키가 없으면 fallback(빠뜨린 키를 숨기지 않게 테스트가 따로 본다).
    t: (path: string, fallback?: string) => {
      const dict = (locale.current === 'ko' ? ko : en) as Record<string, unknown>
      const got = path
        .split('.')
        .reduce<unknown>((cur, k) => (cur as Record<string, unknown> | undefined)?.[k], dict)
      return typeof got === 'string' ? got : (fallback ?? path)
    },
  }),
}))

import SignInPage from '@/app/auth/signin/page'

describe('/auth/signin <h1>', () => {
  it('ko/en 사전에 같은 키가 있다', () => {
    expect(en.auth.signInTitle).toBe('Sign in to DestinyPal')
    expect(ko.auth.signInTitle).toBe('DestinyPal 로그인')
  })

  it.each([
    ['en', 'Sign in to DestinyPal'],
    ['ko', 'DestinyPal 로그인'],
  ] as const)('%s — 제목이 하나, 패널보다 앞', async (lang, title) => {
    locale.current = lang
    render(<SignInPage />)
    const h1 = await screen.findByRole('heading', { level: 1 })
    expect(h1).toHaveTextContent(title)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const panel = screen.getByText('Sign in to continue')
    expect(h1.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
