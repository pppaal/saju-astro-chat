import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import RevenueClient from '@/app/admin/revenue/RevenueClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

// 매출 화면은 신년 리포트 패널(/api/admin/year-report)도 따로 부른다 — 그 호출은 404(패널 숨김)로
// 답하고, 매출 응답 큐는 /api/admin/revenue 호출에만 쓴다. 호출 순서에 기대지 않게.
type Queued = { kind: 'ok'; body: unknown; status: number } | { kind: 'reject'; err: Error }
let revenueQueue: Queued[] = []

function fetchOnce(body: unknown, status = 200) {
  revenueQueue.push({ kind: 'ok', body, status })
}

function rejectOnce(err: Error) {
  revenueQueue.push({ kind: 'reject', err })
}

function revenueCalls() {
  return mockFetch.mock.calls.filter(([url]) => String(url).startsWith('/api/admin/revenue'))
}

function installFetchRouter() {
  mockFetch.mockImplementation(async (url: unknown) => {
    if (String(url).startsWith('/api/admin/year-report')) {
      return { ok: false, status: 404, json: async () => ({}) }
    }
    const next = revenueQueue.shift()
    if (!next) return new Promise(() => {})
    if (next.kind === 'reject') throw next.err
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      json: async () => next.body,
    }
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
    revenueQueue = []
    installFetchRouter()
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
    rejectOnce(new Error('boom'))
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

    await waitFor(() => expect(revenueCalls()).toHaveLength(2))
  })

  it('marks estimated refund amounts and shows the real one for admin refunds', async () => {
    fetchOnce({
      data: {
        ...REVENUE,
        revenue: { ...REVENUE.revenue, refundedUsdCents: 4439, refundedUsdCentsEstimated: 1 },
        refunds: {
          count: 2,
          krw: 57038,
          usdCents: 4439,
          usdEstimatedCount: 1,
          creditsRefunded: 166,
          items: [
            {
              paymentId: 'pi_test_std',
              reason: 'admin_refund',
              reasonLabel: '관리자 환불',
              refundedAt: '2026-12-08T03:00:00.000Z',
              packCredits: 30,
              creditsRevoked: 26,
              krw: 12138,
              usdCents: 999,
              usdEstimated: false,
              listUsdCents: 999,
              actual: {
                originalAmount: 999,
                refundAmount: 999,
                feeWithheld: 0,
                currency: 'usd',
              },
            },
            {
              paymentId: 'pi_test_mega',
              reason: 'self_refund',
              reasonLabel: '고객 셀프 환불',
              refundedAt: '2026-12-07T03:00:00.000Z',
              packCredits: 140,
              creditsRevoked: 140,
              krw: 44900,
              usdCents: 3499,
              usdEstimated: true,
              listUsdCents: 3499,
              actual: null,
            },
          ],
        },
      },
    })
    const { container } = render(<RevenueClient />)
    const q = within(container)
    await q.findByText('$1,188.16')
    expect(q.getByText(/환불 −\$44\.39 \(추정 포함\)/)).toBeInTheDocument()
    const items = container.querySelectorAll('li')
    const admin = Array.from(items).find((li) => li.textContent?.includes('관리자 환불'))
    const self = Array.from(items).find((li) => li.textContent?.includes('고객 셀프 환불'))
    expect(admin?.textContent).toContain('환불 $9.99 /')
    expect(admin?.textContent).not.toContain('(추정)')
    // 기록된 통화로 보인다.
    expect(admin?.textContent).toContain('실제 환불 $9.99 / 결제 $9.99')
    expect(admin?.textContent).not.toContain('통화 미기록')
    expect(self?.textContent).toContain('환불 $34.99 (추정)')
    expect(container.textContent).toContain('1건은 정가 기준 추정')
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
