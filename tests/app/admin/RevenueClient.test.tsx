import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import RevenueClient from '@/app/admin/revenue/RevenueClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

const REVENUE = {
  rangeDays: 30,
  revenue: {
    windowKrw: 1000000,
    netKrw: 950000,
    refundedKrw: 50000,
    todayKrw: 12000,
    windowUsdCents: 118816,
    netUsdCents: 113816,
    refundedUsdCents: 5000,
    todayUsdCents: 999,
    purchaseCount: 33,
    daily: [
      { date: '2026-05-22', krw: 0, usdCents: 0, count: 0 },
      { date: '2026-06-21', krw: 12000, usdCents: 999, count: 2 },
    ],
    byPack: [
      { pack: '40', credits: 40, count: 5, krw: 250000, usdCents: 20000 },
      { pack: '100', credits: 100, count: 3, krw: 450000, usdCents: 36000 },
    ],
  },
  credits: {
    issuedPaid: 5000,
    issuedFree: 1200,
    consumed: 2987,
    consumedGross: 3000,
    serviceRefunded: 13,
    outstanding: 3200,
    outstandingPaid: 2700,
    outstandingFree: 500,
    expiredLost: 100,
  },
  refunds: { count: 2, krw: 50000, creditsRefunded: 80 },
}

describe('RevenueClient', () => {
  beforeEach(() => {
    // Defend against any DOM left mounted by a prior test/file so the
    // container-scoped queries below can't match stale revenue markup.
    cleanup()
    mockFetch.mockReset()
  })

  it('shows loading then renders revenue metrics', async () => {
    fetchOnce({ data: REVENUE })
    const { container } = render(<RevenueClient />)
    const q = within(container)

    expect(q.getByText('불러오는 중…')).toBeInTheDocument()

    // findByText awaits the post-fetch render; the whole tree commits together.
    // 주 숫자는 USD 정가, 원화 정가는 보조 표기
    expect(await q.findByText('$1,188.16')).toBeInTheDocument()
    expect(q.getByText('원화 정가 ₩1,000,000')).toBeInTheDocument()
    expect(q.getByText(/USD 정가, ₩ 는 같은 팩의 원화 정가/)).toBeInTheDocument()
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/admin/revenue?days=30',
      expect.objectContaining({ cache: 'no-store' })
    )
    // Credit economy + by-pack table.
    expect(q.getByText('팩별 판매')).toBeInTheDocument()
    expect(q.getByText('₩450,000')).toBeInTheDocument()
    expect(q.getByText('$360.00')).toBeInTheDocument()
    expect(q.getByText('크레딧 경제 (전체 누적, 소비는 기간 한정)')).toBeInTheDocument()
    // 유료(환불 위험) / 무료 미사용 분리 + 순소비
    expect(q.getByText('유료 미사용 (환불 위험)')).toBeInTheDocument()
    expect(q.getByText('2,700')).toBeInTheDocument()
    expect(q.getByText('무료 미사용')).toBeInTheDocument()
    expect(q.getByText('최근 30일 · 소비 3,000 − 오류 환급 13')).toBeInTheDocument()
    // Refund footnote.
    expect(q.getByText(/환불:/)).toBeInTheDocument()
  })

  it('renders an error banner on failure', async () => {
    fetchOnce({ error: { message: '매출 로드 실패' } }, 500)
    render(<RevenueClient />)

    await waitFor(() => expect(screen.getByText('매출 로드 실패')).toBeInTheDocument())
  })

  it('renders an error banner when fetch rejects', async () => {
    mockFetch.mockRejectedValueOnce(new Error('boom'))
    render(<RevenueClient />)

    await waitFor(() => expect(screen.getByText('boom')).toBeInTheDocument())
  })

  it('re-fetches with a new range when a range button is clicked', async () => {
    fetchOnce({ data: REVENUE })
    render(<RevenueClient />)
    await waitFor(() => expect(screen.getByText('$1,188.16')).toBeInTheDocument())

    fetchOnce({
      data: { ...REVENUE, rangeDays: 7, revenue: { ...REVENUE.revenue, windowUsdCents: 30000 } },
    })
    fireEvent.click(screen.getByRole('button', { name: '7일' }))

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/admin/revenue?days=7',
        expect.objectContaining({ cache: 'no-store' })
      )
    )
    await waitFor(() => expect(screen.getByText('$300.00')).toBeInTheDocument())
  })

  it('re-fetches on refresh button click', async () => {
    fetchOnce({ data: REVENUE })
    render(<RevenueClient />)
    await waitFor(() => expect(screen.getByText('$1,188.16')).toBeInTheDocument())

    fetchOnce({ data: REVENUE })
    fireEvent.click(screen.getByRole('button', { name: '새로고침' }))

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2))
  })

  it('hides daily chart and by-pack table when data is empty', async () => {
    fetchOnce({
      data: {
        ...REVENUE,
        revenue: {
          ...REVENUE.revenue,
          daily: [{ date: '2026-06-21', krw: 0, usdCents: 0, count: 0 }],
          byPack: [],
        },
        refunds: { count: 0, krw: 0, creditsRefunded: 0 },
      },
    })
    render(<RevenueClient />)
    await waitFor(() => expect(screen.getByText('$1,188.16')).toBeInTheDocument())

    expect(screen.queryByText('일별 매출')).not.toBeInTheDocument()
    expect(screen.queryByText('팩별 판매')).not.toBeInTheDocument()
  })
})
