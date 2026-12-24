/**
 * 어드민 화면 경합 회귀 — 빠르게 연달아 누르고 응답 순서가 뒤바뀌어도 화면은
 * 마지막 선택의 데이터만 보여준다(useLatestRequest / 세그먼트별 로딩).
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react'
import RevenueClient from '@/app/admin/revenue/RevenueClient'
import UsersClient from '@/app/admin/users/UsersClient'
import AdminOverviewClient from '@/app/admin/AdminOverviewClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function deferred() {
  let resolve!: (body: unknown) => void
  const promise = new Promise<unknown>((r) => (resolve = r))
  return {
    promise: promise.then((body) => ({ ok: true, status: 200, json: async () => body })),
    resolve,
  }
}

function revenue(days: number, windowUsdCents: number) {
  return {
    data: {
      rangeDays: days,
      revenue: {
        windowKrw: 0,
        netKrw: 0,
        refundedKrw: 0,
        todayKrw: 0,
        windowUsdCents,
        netUsdCents: windowUsdCents,
        refundedUsdCents: 0,
        todayUsdCents: 0,
        purchaseCount: days,
        daily: [],
        byPack: [],
      },
      credits: { issuedPaid: 0, issuedFree: 0, consumed: 0, outstanding: 0, expiredLost: 0 },
      refunds: { count: 0, krw: 0, creditsRefunded: 0 },
    },
  }
}

describe('stale admin responses', () => {
  beforeEach(() => {
    cleanup()
    mockFetch.mockReset()
  })

  it('revenue: a slow earlier range response does not overwrite the selected range', async () => {
    const slow30 = deferred()
    const fast7 = deferred()
    mockFetch.mockReturnValueOnce(slow30.promise).mockReturnValueOnce(fast7.promise)
    render(<RevenueClient />)
    fireEvent.click(screen.getByRole('button', { name: '7일' }))
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2))
    // 첫 요청(30일)은 abort 신호를 받았다
    expect((mockFetch.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true)

    await act(async () => fast7.resolve(revenue(7, 53170)))
    await waitFor(() => expect(screen.getAllByText('$531.70').length).toBeGreaterThan(0))
    // 늦게 온 30일 응답은 무시
    await act(async () => slow30.resolve(revenue(30, 259950)))
    expect(screen.queryAllByText('$2,599.50')).toHaveLength(0)
    expect(screen.getAllByText('$531.70').length).toBeGreaterThan(0)
  })

  it('users: a slow detail for user A does not replace user B after B was clicked', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          users: [
            {
              id: 'u117',
              email: 'user117@example.test',
              name: 'Test User 117',
              role: 'user',
              createdAt: '2026-12-01T00:00:00Z',
            },
            {
              id: 'u116',
              email: 'user116@example.test',
              name: 'Test User 116',
              role: 'user',
              createdAt: '2026-12-01T00:00:00Z',
            },
          ],
          capped: false,
        },
      }),
    })
    render(<UsersClient />)
    fireEvent.change(screen.getByPlaceholderText(/이메일/), { target: { value: 'user11' } })
    fireEvent.submit(screen.getByPlaceholderText(/이메일/).closest('form')!)
    await waitFor(() => expect(screen.getByText('Test User 117')).toBeInTheDocument())

    const slowA = deferred()
    const fastB = deferred()
    mockFetch.mockReturnValueOnce(slowA.promise).mockReturnValueOnce(fastB.promise)
    fireEvent.click(screen.getByText('Test User 117'))
    fireEvent.click(screen.getByText('Test User 116'))

    const detail = (id: string, name: string) => ({
      data: {
        user: {
          id,
          email: `${id}@example.test`,
          name,
          role: 'user',
          image: null,
          createdAt: '2026-12-01T00:00:00Z',
          hasPassword: false,
          providers: ['google'],
        },
        credits: { usable: 1, bonusCredits: 1, totalBonusReceived: 1 },
        activity: { tarot: 0, counselor: 0, total: 0, lastActiveAt: null },
        spend: { purchasedCredits: 0, consumedCredits: 0, firstPurchaseAt: null },
        purchases: { paidCount: 0, recent: [] },
        timeline: [],
      },
    })
    await act(async () => fastB.resolve(detail('u116', 'Test User 116')))
    await waitFor(() => expect(screen.getByText('u116@example.test')).toBeInTheDocument())
    await act(async () => slowA.resolve(detail('u117', 'Test User 117')))
    expect(screen.queryByText('u117@example.test')).not.toBeInTheDocument()
    expect(screen.getByText('u116@example.test')).toBeInTheDocument()
  })

  it('overview: one segment finishing does not end the loading state of another', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          generatedAt: '2026-12-09T11:00:00Z',
          users: { total: 1234, today: 3, last7d: 9, last30d: 20, activeToday: 2, paying: 5 },
          readings: { total: 10, today: 1 },
          credits: { outstanding: 0 },
          purchases: { total: 0, today: 0, last7d: 0, last30d: 0 },
          signupsDaily: [],
        },
      }),
    })
    render(<AdminOverviewClient />)
    await waitFor(() => expect(screen.getByText('1,234')).toBeInTheDocument())

    const total = deferred()
    const today = deferred()
    mockFetch.mockReturnValueOnce(total.promise).mockReturnValueOnce(today.promise)
    fireEvent.click(screen.getByText('총 회원'))
    fireEvent.click(screen.getByText('오늘 신규'))
    await act(async () => total.resolve({ data: { count: 1, users: [] } }))
    // 오늘 신규 패널은 아직 자기 요청을 기다리는 중 — 빈 목록 문구가 아니다.
    expect(screen.queryByText('오늘 새로 가입한 사람이 아직 없어요.')).not.toBeInTheDocument()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
    await act(async () =>
      today.resolve({
        data: {
          count: 1,
          users: [
            {
              id: 'u118',
              email: 'user118@example.test',
              name: 'Test User 118',
              createdAt: '2026-12-08T15:30:00Z',
            },
          ],
        },
      })
    )
    await waitFor(() => expect(screen.getByText('user118@example.test')).toBeInTheDocument())
  })
})
