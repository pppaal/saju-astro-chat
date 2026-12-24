import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import RevenueClient from '@/app/admin/revenue/RevenueClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

// 매출 화면은 신년 리포트 패널(/api/admin/year-report)도 따로 부른다 — 따로 정하지 않으면 '판매 닫힘·
// 0건'(패널 숨김)으로 답하고, 매출 응답 큐는 /api/admin/revenue 호출에만 쓴다. 호출 순서에 기대지 않게.
type Queued = { kind: 'ok'; body: unknown; status: number } | { kind: 'reject'; err: Error }
let revenueQueue: Queued[] = []

const NO_REPORTS = {
  year: 2027,
  priceCredits: 25,
  timeZone: 'America/New_York',
  rangeDays: 30,
  salesOpen: false,
  settledStale: 0,
  totals: { created: 0, completed: 0, refunded: 0 },
  daily: [{ day: '2026-12-22', created: 0, completed: 0, refunded: 0 }],
}
let yearReport: { body: unknown; status: number } = { body: { data: NO_REPORTS }, status: 200 }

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
      const { body, status } = yearReport
      return { ok: status < 300, status, json: async () => body }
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
    yearReport = { body: { data: NO_REPORTS }, status: 200 }
    installFetchRouter()
  })

  it('shows loading then renders revenue metrics', async () => {
    fetchOnce({ data: REVENUE })
    const { container } = render(<RevenueClient />)
    const q = within(container)

    expect(q.getByText('불러오는 중…')).toBeInTheDocument()

    // findByText awaits the post-fetch render; the whole tree commits together.
    expect(await q.findByText('$1,188.16')).toBeInTheDocument()
    expect(q.getByText(/가격표 가격으로 셈한 추정/)).toBeInTheDocument()
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/admin/revenue?days=30',
      expect.objectContaining({ cache: 'no-store' })
    )
    // Credit economy + by-pack table.
    expect(q.getByText('팩별 판매')).toBeInTheDocument()
    expect(q.getByText('$360.00')).toBeInTheDocument()
    expect(q.getByText('크레딧 흐름 (쓴 것만 이 기간, 나머지는 지금까지 모두)')).toBeInTheDocument()
    // 유료(환불 위험) / 무료 미사용 분리 + 순소비
    expect(q.getByText('유료 미사용 (환불 위험)')).toBeInTheDocument()
    expect(q.getByText('2,700')).toBeInTheDocument()
    expect(q.getByText('무료 미사용')).toBeInTheDocument()
    expect(q.getByText('최근 30일 · 소비 3,000 − 오류 환급 13')).toBeInTheDocument()
    // Refund footnote.
    expect(q.getByText(/환불:/)).toBeInTheDocument()
  })

  it('shows dollars only, on screen and in the downloaded files', async () => {
    const files: Blob[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    Object.assign(URL, {
      createObjectURL: (b: Blob) => {
        files.push(b)
        return 'blob:test'
      },
      revokeObjectURL: () => {},
    })
    fetchOnce({ data: REVENUE })
    const { container } = render(<RevenueClient />)
    await within(container).findByText('$1,188.16')
    expect(container.textContent).not.toMatch(/₩|원화|KRW/)
    for (const el of container.querySelectorAll('[title]')) {
      expect(el.getAttribute('title')).not.toMatch(/₩|원화/)
    }

    for (const b of screen.getAllByRole('button', { name: 'CSV 내보내기' })) fireEvent.click(b)
    expect(click).toHaveBeenCalledTimes(2)
    const read = (b: Blob) =>
      new Promise<string>((done) => {
        const r = new FileReader()
        r.onload = () => done(String(r.result))
        r.readAsText(b)
      })
    const [daily, byPack] = await Promise.all(files.map(read))
    expect(daily).toContain('날짜,매출(달러),구매 건수')
    expect(daily).toContain('2026-06-21,9.99,2')
    expect(byPack).toContain('팩,크레딧,판매 수,매출(달러)')
    expect(byPack).toContain('100,100,3,360.00')
    click.mockRestore()
  })

  it('says a failed load is a failed load, and loads again on tap', async () => {
    fetchOnce({ error: { message: 'Internal server error' } }, 500)
    render(<RevenueClient />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('매출을 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('Internal server error')
    expect(screen.queryByText(/매출이 아직 없어요/)).not.toBeInTheDocument()

    fetchOnce({ data: REVENUE })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('$1,188.16')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says it in plain Korean when nothing answers', async () => {
    rejectOnce(new Error('boom'))
    render(<RevenueClient />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('인터넷 연결이 끊겼거나 서버가 답하지 않았어요.')
    expect(alert).not.toHaveTextContent('boom')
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
              usdCents: 940,
              usdEstimated: false,
              listUsdCents: 999,
              actual: { originalAmount: 999, refundAmount: 940, feeWithheld: 59 },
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
    expect(admin?.textContent).toContain('환불 $9.40 ·')
    // 달러 금액이 확실하면 Stripe 숫자를 한 번 더 늘어놓지 않는다.
    expect(admin?.textContent).not.toContain('940')
    expect(admin?.textContent).not.toContain('(추정)')
    expect(admin?.textContent).toContain('정가 $9.99')
    expect(self?.textContent).toContain('환불 $34.99 (추정)')
    expect(container.textContent).toContain('1건은 정가 기준 추정')
  })

  it('shows the number that Stripe kept when the refund is not in dollars for sure', async () => {
    fetchOnce({
      data: {
        ...REVENUE,
        refunds: {
          count: 1,
          usdCents: 499,
          usdEstimatedCount: 1,
          creditsRefunded: 12,
          items: [
            {
              paymentId: 'pi_test_mini',
              reason: 'admin_refund',
              reasonLabel: '관리자 환불',
              refundedAt: '2026-12-08T03:00:00.000Z',
              packCredits: 12,
              creditsRevoked: 12,
              usdCents: 475,
              usdEstimated: true,
              listUsdCents: 499,
              actual: { originalAmount: 5900, refundAmount: 5610, feeWithheld: 290 },
            },
          ],
        },
      },
    })
    const { container } = render(<RevenueClient />)
    await within(container).findByText('$1,188.16')
    const li = container.querySelector('li')
    expect(li?.textContent).toContain('환불 $4.75 (추정)')
    expect(li?.textContent).toContain('Stripe에 남은 숫자: 결제 5,900, 환불 5,610')
  })

  it('says that nothing was sold yet instead of an empty chart', async () => {
    fetchOnce({
      data: {
        ...REVENUE,
        revenue: {
          ...REVENUE.revenue,
          windowUsdCents: 0,
          netUsdCents: 0,
          refundedUsdCents: 0,
          purchaseCount: 0,
          daily: [{ date: '2026-06-21', krw: 0, usdCents: 0, count: 0 }],
          byPack: [],
        },
        refunds: { count: 0, krw: 0, creditsRefunded: 0 },
      },
    })
    render(<RevenueClient />)
    expect(await screen.findByText('최근 30일 동안 매출이 아직 없어요.')).toBeInTheDocument()
    expect(screen.queryByText(/일별 매출/)).not.toBeInTheDocument()
    expect(screen.queryByText('팩별 판매')).not.toBeInTheDocument()
    // 크레딧 숫자는 그대로 보인다.
    expect(screen.getByText('유료 미사용 (환불 위험)')).toBeInTheDocument()
  })

  it('shows the year report counts, and says so when they cannot be read', async () => {
    yearReport = { body: { error: { message: 'year report stats failed' } }, status: 500 }
    fetchOnce({ data: REVENUE })
    render(<RevenueClient />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('신년 리포트 숫자를 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('year report stats failed')
    // 매출 숫자는 그대로 있다.
    expect(screen.getByText('$1,188.16')).toBeInTheDocument()

    yearReport = {
      body: {
        data: {
          ...NO_REPORTS,
          salesOpen: true,
          totals: { created: 7, completed: 5, refunded: 2 },
          daily: [{ day: '2026-12-22', created: 7, completed: 5, refunded: 2 }],
        },
      },
      status: 200,
    }
    fireEvent.click(within(alert).getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText(/시작 7 · 완성 5 · 환불 2/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says that no year report was made yet while it is on sale', async () => {
    yearReport = { body: { data: { ...NO_REPORTS, salesOpen: true } }, status: 200 }
    fetchOnce({ data: REVENUE })
    render(<RevenueClient />)
    expect(
      await screen.findByText('최근 30일 동안 만든 신년 리포트가 아직 없어요.')
    ).toBeInTheDocument()
    expect(screen.getByText(/지금 25크레딧에 팔고 있어요/)).toBeInTheDocument()
  })
})
