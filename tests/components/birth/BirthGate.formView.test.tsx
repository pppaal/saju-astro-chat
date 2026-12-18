/**
 * BirthGate formViewEvent(성장 계획 #3) — 폼이 실제로 보일 때만 한 번(이름만). 저장된 생일로 바로
 * 넘어가면(폼을 안 봄) 세지 않는다. 다른 페이지(이벤트 없음)는 아무것도 보내지 않는다.
 */
import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const replace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({
  default: () => <div data-testid="birth-form" />,
}))
const trackFunnel = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))

import BirthGate from '@/components/birth/BirthGate'
import { resetFunnelOnceForTests } from '@/lib/metrics/funnelOnce'

const STORED = {
  birthDate: '1992-03-14',
  birthTime: '08:30',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 30.2672,
  longitude: -97.7431,
  timeZone: 'America/Chicago',
  savedAt: '2026-12-01T00:00:00.000Z',
}

beforeEach(() => {
  replace.mockClear()
  trackFunnel.mockReset()
  resetFunnelOnceForTests()
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState({}, '', '/calendar')
})

describe('BirthGate formViewEvent', () => {
  it('no saved birth → the form shows → the event is sent once (name only)', async () => {
    const { rerender } = render(
      <BirthGate base="/calendar" locale="en" signedIn={false} formViewEvent="calendar.form_view" />
    )
    expect(await screen.findByTestId('birth-form')).toBeTruthy()
    rerender(
      <BirthGate base="/calendar" locale="en" signedIn={false} formViewEvent="calendar.form_view" />
    )
    expect(trackFunnel.mock.calls).toEqual([['calendar.form_view']])
  })

  it('a saved birth goes straight to the result → no form view counted', async () => {
    localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(STORED))
    render(
      <BirthGate base="/calendar" locale="en" signedIn={false} formViewEvent="calendar.form_view" />
    )
    await waitFor(() => expect(replace).toHaveBeenCalled())
    expect(screen.queryByTestId('birth-form')).toBeNull()
    expect(trackFunnel).not.toHaveBeenCalled()
  })

  it('pages that pass no event send nothing', async () => {
    render(<BirthGate base="/destiny" locale="en" signedIn={false} />)
    expect(await screen.findByTestId('birth-form')).toBeTruthy()
    expect(trackFunnel).not.toHaveBeenCalled()
  })
})
