/**
 * Accessibility Tests for GlobalHeader Component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { axe } from './axe-helper'
import React from 'react'

// 로케일 스위치를 켠 상태(KO_ENABLED=true)로 돈다 — 한국어 재활성화 경로 회귀 테스트(owner decision 20).
// 영어 전용(기본값) 동작은 tests/i18n/enOnly.*.test.ts 가 지킨다.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})

// Mock next-auth
vi.mock('next-auth/react', () => {
  return {
    useSession: vi.fn(() => ({
      data: null,
      status: 'unauthenticated',
    })),
    signOut: vi.fn(),
  }
})

// Mock next/navigation
vi.mock('next/navigation', () => {
  return {
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
    }),
    usePathname: () => '/test',
  }
})

// Mock I18n
vi.mock('@/i18n/I18nProvider', () => {
  return {
    useI18n: () => ({
      t: (key: string) => key,
      locale: 'ko',
    }),
  }
})

// Import after mocks
import GlobalHeader from '@/components/ui/GlobalHeader'
import { useSession } from 'next-auth/react'

describe('Accessibility: GlobalHeader', () => {
  beforeEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  describe('Unauthenticated state', () => {
    it('should have no accessibility violations', async () => {
      const { container } = render(<GlobalHeader />)

      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })

    it('should have proper banner role', () => {
      const { getByRole } = render(<GlobalHeader />)
      expect(getByRole('banner')).toBeInTheDocument()
    })

    it('should have accessible locale toggle button', () => {
      const { getByRole } = render(<GlobalHeader />)
      // Locale toggle is rendered in the header nav with an explicit aria-label
      const localeToggle = getByRole('button', { name: /switch to english/i })
      expect(localeToggle).toBeInTheDocument()
    })

    it('locale toggle name contains the visible label, and the description carries its lang (WCAG 2.5.3 / 3.1.2)', () => {
      const { getByRole } = render(<GlobalHeader />)
      const toggle = getByRole('button', { name: /switch to english/i })
      const visible = toggle.textContent?.trim().split(/\s+/)[0] ?? ''
      expect(['EN', 'KO']).toContain(visible)
      // aria-label 이 보이는 글자를 덮지 않는다 — 이름은 내용에서 온다.
      expect(toggle.hasAttribute('aria-label')).toBe(false)
      const desc = toggle.querySelector('[lang]')
      expect(desc?.textContent?.trim()).toMatch(/switch to english|한국어로 전환/i)
      expect(desc?.getAttribute('lang')).toBe(visible === 'EN' ? 'en' : 'ko')
    })
  })

  describe('Authenticated state', () => {
    beforeEach(() => {
      vi.mocked(useSession).mockReturnValue({
        data: {
          user: { name: 'Test User', email: 'test@example.com' },
          expires: '2099-01-01',
        },
        status: 'authenticated',
        update: vi.fn(),
      })
    })

    it('should have no accessibility violations when logged in', async () => {
      const { container } = render(<GlobalHeader />)

      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })

    it('should have accessible hamburger menu button', () => {
      const { getByRole } = render(<GlobalHeader />)

      // Account / user menu now lives inside the hamburger drawer.
      // The drawer toggle is the entry point we expose at header level.
      const hamburgerButton = getByRole('button', { name: /메뉴 열기|open menu/i })
      expect(hamburgerButton).toBeInTheDocument()
    })
  })

  describe('Keyboard navigation', () => {
    beforeEach(() => {
      vi.mocked(useSession).mockReturnValue({
        data: {
          user: { name: 'Test User', email: 'test@example.com' },
          expires: '2099-01-01',
        },
        status: 'authenticated',
        update: vi.fn(),
      })
    })

    it('should have focusable buttons', () => {
      const { getAllByRole } = render(<GlobalHeader />)
      const buttons = getAllByRole('button')

      buttons.forEach((button) => {
        expect(button).not.toHaveAttribute('tabindex', '-1')
      })
    })
  })
})
