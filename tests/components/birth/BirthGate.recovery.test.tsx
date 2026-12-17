/**
 * BirthGate 가 오류 화면에 가두지 않는다(사이트 점검 FX-15).
 *
 * 예전: 저장된 생일 → 같은 주소로 자동 이동 → 서버 실패 → 오류 → 다시 들어와도 또 자동 이동.
 * 이제: 최근에 그 주소가 실패했으면(오류 화면이 적어 둔다) 자동 이동 대신 채워진 폼 + 안내.
 */
import React from 'react'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const replace = vi.fn()
const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({
  default: (props: { notice?: string; onSaved: (info: Record<string, unknown>) => void }) => (
    <div data-testid="birth-form">
      {props.notice && <p data-testid="notice">{props.notice}</p>}
      <button
        type="button"
        onClick={() =>
          props.onSaved({
            birthDate: '1990-05-15',
            birthTime: '14:30',
            birthTimeUnknown: false,
            gender: 'female',
            latitude: 40.7128,
            longitude: -74.006,
            timeZone: 'America/New_York',
            savedAt: 'x',
          })
        }
      >
        submit
      </button>
    </div>
  ),
}))

import BirthGate from '@/components/birth/BirthGate'
import {
  birthRouteFailedRecently,
  markBirthRouteFailed,
} from '@/components/birth/birthRouteFailure'
import { buildReportBirthQuery, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'

const NY: StoredBirthInfo = {
  birthDate: '1990-05-15',
  birthTime: '14:30',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 40.7128,
  longitude: -74.006,
  timeZone: 'America/New_York',
  savedAt: '2026-12-01T00:00:00.000Z',
}
const Q = buildReportBirthQuery(NY, 'en')

beforeEach(() => {
  replace.mockClear()
  push.mockClear()
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(NY))
  window.history.replaceState({}, '', '/calendar')
})

describe('BirthGate — 자동 이동과 오류 함정', () => {
  it('평소엔 저장된 생일로 바로 이동(예전 동작)', async () => {
    render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/calendar?${Q}`))
    expect(screen.queryByTestId('birth-form')).toBeNull()
  })

  it('그 주소가 최근에 실패했으면 이동하지 않고 폼 + 솔직한 안내', async () => {
    markBirthRouteFailed('/calendar', `?${Q}&name=x`)
    render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    expect(await screen.findByTestId('birth-form')).toBeTruthy()
    expect(screen.getByTestId('notice').textContent).toMatch(/problem on our side/)
    expect(replace).not.toHaveBeenCalled()
  })

  it('다른 페이지의 실패는 상관없다', async () => {
    markBirthRouteFailed('/destiny', `?${Q}`)
    render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))
  })

  it('이미 그 주소인데 게이트가 떴으면(주소를 못 읽음) 같은 곳으로 또 보내지 않는다', async () => {
    window.history.replaceState({}, '', `/calendar?${Q}`)
    render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    expect(await screen.findByTestId('birth-form')).toBeTruthy()
    expect(screen.getByTestId('notice').textContent).toMatch(/couldn’t read the birth details/)
    expect(replace).not.toHaveBeenCalled()
  })

  it('폼에서 다시 보내면 실패 기록을 지우고 연다', async () => {
    markBirthRouteFailed('/calendar', `?${Q}`)
    render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    fireEvent.click(await screen.findByText('submit'))
    expect(replace).toHaveBeenCalledWith(`/calendar?${Q}`)
    expect(birthRouteFailedRecently('/calendar', Q)).toBe(false)
  })

  it('저장된 생일이 없으면 빈 폼(안내 없음)', async () => {
    localStorage.clear()
    render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    expect(await screen.findByTestId('birth-form')).toBeTruthy()
    expect(screen.queryByTestId('notice')).toBeNull()
  })
})

describe('BirthGate — 이동한 주소도 서버가 못 읽을 때(실사이트 점검 R1b)', () => {
  it('저장본으로 옮겨 갔는데 게이트가 다시 오면 "불러오는 중"에 멈추지 않고 폼 + 링크 안내', async () => {
    const { rerender } = render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/calendar?${Q}`))
    expect(screen.getByText('Loading…')).toBeTruthy()

    // 라우터가 새 주소로 옮겼고, 서버는 같은 자리에 같은 게이트를 다시 보냈다(상태가 이어진다).
    act(() => window.history.replaceState({}, '', `/calendar?${Q}`))
    rerender(<BirthGate base="/calendar" locale="en" signedIn={false} />)

    expect(await screen.findByTestId('birth-form')).toBeTruthy()
    expect(screen.getByTestId('notice').textContent).toMatch(/couldn’t read the birth details/)
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it('주소가 그대로인 다시 그리기는 두 번 보내지 않는다', async () => {
    const { rerender } = render(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))
    rerender(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    rerender(<BirthGate base="/calendar" locale="en" signedIn={false} />)
    expect(replace).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('birth-form')).toBeNull()
  })
})
