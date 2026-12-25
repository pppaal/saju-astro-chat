/**
 * 본명 없는 로그인 사용자 안내 페이지 — EN 화면에 한글이 없어야 한다(캘린더 감사 ui-run-02).
 * 프로필 없이 /calendar 를 연 신규 Google 사용자가 전부 한국어 카드를 봤다.
 */
import React from 'react'
import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/calendar',
  useSearchParams: () => new URLSearchParams(),
}))

import BirthRequiredFallback from '@/app/calendar/birth-required'

const HANGUL = /[가-힣ㄱ-ㆎ]/

describe('BirthRequiredFallback — EN copy', () => {
  for (const reason of ['no-birth', 'login', 'rate-limited'] as const) {
    it(`${reason}: no Hangul in the EN page`, () => {
      const { container } = render(<BirthRequiredFallback reason={reason} locale="en" />)
      expect(container.textContent ?? '').not.toMatch(HANGUL)
    })
  }

  it('no-birth EN points to the profile and labels the preview as a sample', () => {
    const { container, getByRole } = render(<BirthRequiredFallback reason="no-birth" locale="en" />)
    expect(getByRole('link', { name: /add your birth details/i }).getAttribute('href')).toBe(
      '/profile'
    )
    expect(container.textContent).toMatch(/sample/i)
  })

  it('unknown birth time copy says noon, the engine anchor (not 00:00)', () => {
    const en = render(<BirthRequiredFallback reason="no-birth" locale="en" />).container
    expect(en.textContent).toMatch(/noon/i)
  })
})
