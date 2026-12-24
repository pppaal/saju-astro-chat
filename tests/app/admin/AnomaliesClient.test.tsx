import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AnomaliesClient from '@/app/admin/anomalies/AnomaliesClient'
import AdminAnomaliesPage from '@/app/admin/anomalies/page'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

const THRESHOLDS = { windowHours: 24, consume: 1000, freeGrant: 500 }

function data(rangeDays: number) {
  return {
    rangeDays,
    topConsumers: [
      {
        userId: 'u13',
        email: 'user13@example.test',
        name: 'Test User 13',
        consumed: 1150,
        serviceRefunded: 6,
      },
      { userId: 'u07', email: 'user07@example.test', name: 'Test User 07', consumed: 40 },
    ],
    topGranted: [
      {
        userId: 'u41',
        email: null,
        name: null,
        granted: 550,
        grantBreakdown: { admin: 550, referral: 0, signup: 5, other: 0, revoked: 0 },
      },
    ],
    topConsumersTotal: 2,
    topGrantedTotal: 1,
    signupOnlyCount: 55,
    cap: 20,
    thresholds: THRESHOLDS,
  }
}

describe('AnomaliesClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('offers a 24h view, shows the alert thresholds and links rows to the user', async () => {
    fetchOnce({ data: data(30) })
    render(<AnomaliesClient />)
    await waitFor(() => expect(screen.getByText('크레딧 과다 소비 TOP')).toBeInTheDocument())

    // 경보는 휴대폰으로 간다 — 켜져 있는지 볼 수 있는 곳으로 이어진다.
    expect(screen.getByText(/자동 경보 기준/)).toHaveTextContent('알림을 켠 휴대폰으로 알려 드려요')
    expect(screen.getByRole('link', { name: '알림이 켜져 있는지 보기' })).toHaveAttribute(
      'href',
      '/admin/push'
    )
    // 30일 보기에선 24h 임계값과 비교할 수 없어 강조하지 않는다
    expect(screen.queryByText('기준 초과')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'user13@example.test' })).toHaveAttribute(
      'href',
      '/admin/users?q=u13'
    )
    // 이메일이 없으면 userId 로 링크
    expect(screen.getByRole('link', { name: 'u41' })).toHaveAttribute('href', '/admin/users?q=u41')
    // 운영자 지급은 따로 표시, 가입 보너스만 받은 인원은 목록에서 빠졌다고 안내
    expect(screen.getByText('운영자 지급 550')).toBeInTheDocument()
    expect(screen.getByText('오류 환급 6')).toBeInTheDocument()
    expect(screen.getByText(/가입 보너스만 받은 55명은 이 목록에 없어요/)).toBeInTheDocument()

    fetchOnce({ data: data(1) })
    fireEvent.click(screen.getByRole('button', { name: '24시간' }))
    await waitFor(() =>
      expect(mockFetch).toHaveBeenLastCalledWith(
        '/api/admin/anomalies?days=1',
        expect.objectContaining({ cache: 'no-store' })
      )
    )
    // 24시간 보기: 1,150 ≥ 1,000, 550 ≥ 500 → 두 행 강조, 40 은 아님
    await waitFor(() => expect(screen.getAllByText('기준 초과')).toHaveLength(2))
    expect(screen.getByText(/최근 24시간/)).toBeInTheDocument()
  })

  it('opened from the phone alert it starts in the 24h view, with the red rows', async () => {
    fetchOnce({ data: data(1) })
    render(await AdminAnomaliesPage({ searchParams: Promise.resolve({ days: '1' }) }))
    await waitFor(() => expect(screen.getAllByText('기준 초과')).toHaveLength(2))
    expect(mockFetch.mock.calls[0][0]).toBe('/api/admin/anomalies?days=1')
  })

  it('opened from the menu it starts with 30 days', async () => {
    fetchOnce({ data: data(30) })
    render(await AdminAnomaliesPage({ searchParams: Promise.resolve({ days: '999' }) }))
    await waitFor(() => expect(screen.getByText('크레딧 과다 소비 TOP')).toBeInTheDocument())
    expect(mockFetch.mock.calls[0][0]).toBe('/api/admin/anomalies?days=30')
  })

  it('says what is empty in each list', async () => {
    fetchOnce({
      data: {
        ...data(30),
        topConsumers: [],
        topGranted: [],
        topConsumersTotal: 0,
        topGrantedTotal: 0,
      },
    })
    render(<AnomaliesClient />)
    expect(await screen.findByText('이 기간에는 크레딧을 쓴 사람이 없어요.')).toBeInTheDocument()
    expect(
      screen.getByText('이 기간에는 가입 보너스 말고 무료 크레딧을 받은 사람이 없어요.')
    ).toBeInTheDocument()
  })

  it('says a failed load is a failed load, and loads again on tap', async () => {
    fetchOnce({ error: { message: 'Internal server error' } }, 500)
    render(<AnomaliesClient />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('크레딧 기록을 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('Internal server error')
    expect(screen.queryByText(/크레딧을 쓴 사람이 없어요/)).not.toBeInTheDocument()

    fetchOnce({ data: data(30) })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('크레딧 과다 소비 TOP')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
