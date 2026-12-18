/**
 * /2027 퍼널 이벤트(성장 계획 #3) — 생일 폼 보임(year.form_view, 한 화면에 한 번), '열기' 누름
 * (year.unlock_click).
 * 이름만 보낸다(출생 정보 없음). 구매 흐름은 그대로 — 비로그인이면 로그인 창, API 호출 없음.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const h = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  showLogin: vi.fn(),
  trackFunnel: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated' }) }))
vi.mock('@/contexts/LoginModalContext', () => ({
  useLoginModal: () => ({ showLogin: h.showLogin }),
}))
vi.mock('@/lib/api/ApiClient', () => ({ apiFetch: h.apiFetch }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => h.trackFunnel(e) }))
vi.mock('@/app/(main)/birthInfoStorage', () => ({
  getStoredBirthInfo: () => null,
  buildReportBirthQuery: (info: { birthDate: string }, lang: string) =>
    `lang=${lang}&date=${info.birthDate}`,
}))
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({
  default: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? (
      <div role="dialog">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    ) : null,
}))

import UnlockYearReport from '@/app/2027/UnlockYearReport'
import YearLanding from '@/app/2027/YearLanding'
import { resetFunnelOnceForTests } from '@/lib/metrics/funnelOnce'

beforeEach(() => {
  resetFunnelOnceForTests()
  h.apiFetch.mockReset()
  h.showLogin.mockReset()
  h.trackFunnel.mockReset()
})

describe('/2027 funnel events', () => {
  it("unlock click → 'year.unlock_click' (name only); the purchase path itself is unchanged", () => {
    render(
      <UnlockYearReport
        lang="en"
        price={25}
        year={2027}
        inside={['Every stretch']}
        birth={{
          birthDate: '1992-03-14',
          birthTime: '08:30',
          birthTimeUnknown: false,
          gender: 'female',
          latitude: 30.2672,
          longitude: -97.7431,
          timezone: 'America/Chicago',
          birthCityUnknown: false,
        }}
        viewerTz="America/Chicago"
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Unlock for 25 credits' }))
    expect(h.trackFunnel).toHaveBeenCalledTimes(1)
    expect(h.trackFunnel.mock.calls[0]).toEqual(['year.unlock_click'])
    // 비로그인 → 로그인 창(예전 그대로), 구매 API 는 부르지 않는다. 맥락 'year_report'(성장 계획 #1) —
    // 모달 글이 이 리포트의 가격 · 덮는 팩 · '무료 미리보기는 그대로'.
    expect(h.showLogin).toHaveBeenCalledTimes(1)
    expect(h.showLogin.mock.calls[0][1]).toBe('year_report')
    expect(h.apiFetch).not.toHaveBeenCalled()
  })

  it("opening the birth form → 'year.form_view' once per view (name only; cancel + reopen is the same view)", () => {
    render(<YearLanding lang="en" year={2027} price={25} signedIn={false} />)
    expect(h.trackFunnel).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'See my free preview' }))
    expect(h.trackFunnel.mock.calls).toEqual([['year.form_view']])
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'See my free preview' }))
    expect(h.trackFunnel.mock.calls).toEqual([['year.form_view']])
  })
})
