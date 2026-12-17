/**
 * 감사 ui-run-21 — 비로그인 방문자가 캘린더 생년월일 게이트를 열 때마다
 * /api/me/profile·/api/me/circle 를 불러 401 콘솔 오류 4~5개가 찍혔다.
 * 서버가 비로그인으로 판정한 게이트(signedIn={false})는 로그인 전용 API 를 부르지 않는다.
 */
import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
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

import BirthGate from '@/components/birth/BirthGate'

const fetchSpy = vi.fn(async () => new Response('{}', { status: 401 }))
const accountCalls = () =>
  fetchSpy.mock.calls.filter((c) => String((c as unknown[])[0]).startsWith('/api/me/'))

beforeEach(() => {
  fetchSpy.mockClear()
  localStorage.clear()
  vi.stubGlobal('fetch', fetchSpy)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BirthGate account fetches (ui-run-21)', () => {
  it('an anonymous gate never calls /api/me/*', async () => {
    render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    await screen.findByText(/Unknown time/)
    // 저장된 정보 불러오기 목록을 모으는 effect 가 끝날 시간을 준다.
    await new Promise((r) => setTimeout(r, 20))
    expect(accountCalls()).toEqual([])
  })

  it('a gate with unknown session still loads saved profile/circle (unchanged)', async () => {
    render(<BirthGate base="/integrated-report" locale="en" />)
    await screen.findByText(/Unknown time/)
    await waitFor(() => expect(accountCalls().length).toBeGreaterThanOrEqual(2))
    const urls = accountCalls().map((c) => String((c as unknown[])[0]))
    expect(urls).toContain('/api/me/profile')
    expect(urls.some((u) => u.startsWith('/api/me/circle'))).toBe(true)
  })
})
