/**
 * 헤더 대비 · 빵부스러기 클릭(사이트 점검 FX-11).
 *
 * - 크림 바탕 페이지(/free · /faq · /fortune · /tarot/cards …)에선 진한 글자(light) 헤더.
 *   예전엔 흰 ☰ 이 크림 위에 떠 거의 안 보였다.
 * - 맨 위에선 투명 헤더 막대가 밑의 'Home' 링크 클릭을 가로채지 않는다(버튼 · 링크만 받는다).
 * - 스크롤하면 바탕을 깔아 본문 글자와 겹쳐 읽히지 않게 한다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, cleanup, act, screen } from '@testing-library/react'
import React from 'react'
import { headerThemeForPath } from '@/components/ui/headerTheme'

let pathname = '/free'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}))
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(() => ({ data: null, status: 'unauthenticated' })),
  signOut: vi.fn(),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (k: string) => k, locale: 'en', setLocale: vi.fn() }),
}))

import GlobalHeader from '@/components/ui/GlobalHeader'

describe('headerThemeForPath', () => {
  it.each([
    '/free',
    '/faq',
    '/fortune',
    '/fortune/horse',
    '/tarot/cards',
    '/tarot/cards/the-fool',
    '/compatibility/free',
    '/compatibility/zodiac/rat-ox',
    '/policy/privacy',
    '/contact',
    '/profile',
    '/year-report',
  ])('밝은 바탕: %s', (p) => {
    expect(headerThemeForPath(p)).toBe('light')
  })

  it.each([
    '/',
    '/tarot',
    '/tarot/daily',
    '/blog',
    '/pricing',
    '/destiny',
    '/freebies',
    '/year-report/abc',
  ])('어두운 바탕: %s', (p) => {
    expect(headerThemeForPath(p)).toBe('cosmic')
  })

  it('경로가 없으면 cosmic', () => {
    expect(headerThemeForPath(null)).toBe('cosmic')
    expect(headerThemeForPath(undefined)).toBe('cosmic')
  })
})

describe('GlobalHeader 바', () => {
  beforeEach(() => {
    cleanup()
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true })
  })

  it('크림 페이지에선 light 테마 · 맨 위에선 클릭을 밑으로 통과시킨다', () => {
    pathname = '/fortune'
    render(<GlobalHeader />)
    const bar = screen.getByRole('banner')
    expect(bar.getAttribute('data-header-theme')).toBe('light')
    expect(bar.getAttribute('data-scrolled')).toBe('false')
    expect(bar.className).toContain('pointer-events-none')
    expect(bar.className).toContain('[&_button]:pointer-events-auto')
    // 메뉴 버튼은 여전히 눌린다(진한 글자 테마).
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeTruthy()
  })

  it('어두운 페이지에선 cosmic', () => {
    pathname = '/tarot/daily'
    render(<GlobalHeader />)
    expect(screen.getByRole('banner').getAttribute('data-header-theme')).toBe('cosmic')
  })

  it('스크롤하면 바탕을 깔고 막대 전체가 클릭을 받는다', () => {
    pathname = '/free'
    render(<GlobalHeader />)
    const bar = screen.getByRole('banner')
    act(() => {
      ;(window as unknown as { scrollY: number }).scrollY = 120
      window.dispatchEvent(new Event('scroll'))
    })
    expect(bar.getAttribute('data-scrolled')).toBe('true')
    expect(bar.className).not.toContain('pointer-events-none')
    expect(bar.className).toContain('backdrop-blur-md')
  })
})
