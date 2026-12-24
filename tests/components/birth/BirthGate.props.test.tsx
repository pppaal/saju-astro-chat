/**
 * BirthGate — 생일이 필요한 예전 모양의 페이지: 화면을 덮는 대화창, 'Enter birth info' · 'See my reading',
 * 이름이 맨 위, 'e.g. Seoul', 성별 설명 없음, 취소 → 홈('/'). 처음 온 /calendar 는 사이트의 종이 폼을 쓴다
 * (tests/app/calendar/coldGate.test.tsx).
 */
import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
vi.mock('@/hooks/calendar/useCitySearch', () => ({
  useCitySearch: () => ({
    suggestions: [],
    selectedCity: null,
    openSug: false,
    isUserTyping: false,
    cityErr: null,
    setOpenSug: vi.fn(),
    setSelectedCity: vi.fn(),
    handleCityInputChange: vi.fn(),
    handleCitySelect: vi.fn(),
  }),
}))
vi.mock('@/lib/cities/formatter', () => ({
  formatCityForDropdown: (name: string, country: string) => `${name}, ${country}`,
}))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))

import BirthGate from '@/components/birth/BirthGate'

const vi404 = vi.fn(async () => new Response('{}', { status: 401 }))

beforeEach(() => {
  nav.replace.mockClear()
  nav.push.mockClear()
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi404)
  window.history.replaceState({}, '', '/calendar')
})

/** 문서 순서상 a 가 b 보다 앞인가. */
const before = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('BirthGate', () => {
  it('keeps the old modal dialog, copy, field order and cancel target', async () => {
    render(<BirthGate base="/destiny" locale="en" signedIn={false} />)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Enter your birth info to see your reading' })
    ).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Enter birth info' })).toBeTruthy()
    expect(screen.getByText(/Saved once, reused across every service/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'See my reading' })).toBeTruthy()
    // 이름이 맨 위(라벨 'Name', 예시 글 'Name (optional)').
    const name = screen.getByLabelText('Name') as HTMLInputElement
    expect(name.placeholder).toBe('Name (optional)')
    expect(before(name, screen.getByLabelText('Year'))).toBe(true)
    expect((screen.getByLabelText('Birth city (optional)') as HTMLInputElement).placeholder).toBe(
      'e.g. Seoul'
    )
    expect(screen.queryByText(/Why we ask/)).toBeNull()
    expect(screen.getByLabelText('Gender').getAttribute('aria-describedby')).toBeNull()
    // 하단 카드를 비키게 하는 건 대화창 자신(aria-modal) — 페이지 안 카드 표시는 없다.
    expect(document.querySelector('[data-bottom-cards-aside]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(nav.push).toHaveBeenCalledWith('/')
  })
})
