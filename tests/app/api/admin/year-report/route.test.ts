/**
 * GET /api/admin/year-report — ET 날짜별 생성·완성·환불 건수. 어드민만. 판매 플래그와 무관
 * (판매를 닫아도 멈춘 시도 정리·환불 현황은 계속 본다 — salesOpen 으로 상태만 알린다).
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
const settle = vi.fn(async () => 1)
vi.mock('@/lib/destiny/yearReport/service', () => ({ settleStaleYearReports: settle }))
const daily = vi.fn()
vi.mock('@/lib/destiny/yearReport/store', () => ({ dailyCountsEt: daily }))

const { GET } = await import('@/app/api/admin/year-report/route')
const { getServerSession } = await import('@/lib/auth/session')
const { isAdminUser } = await import('@/lib/auth/admin')
const { YEAR_REPORT_PRICE_CREDITS } = await import('@/lib/destiny/yearReport/config')

const req = (q = '') => new NextRequest(`http://localhost/api/admin/year-report${q}`)

describe('GET /api/admin/year-report', () => {
  beforeEach(() => {
    process.env.YEAR_REPORT_2027 = 'on'
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-21T15:00:00Z')) // ET 2027-01-21 10:00
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: 'admin-1' } } as never)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    daily.mockResolvedValue([
      { day: '2027-01-21', created: 4, completed: 3, refunded: 1 },
      { day: '2027-01-19', created: 2, completed: 2, refunded: 0 },
      { day: '2026-12-01', created: 9, completed: 9, refunded: 0 }, // 기간 밖
    ])
    settle.mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.YEAR_REPORT_2027
  })

  it('sales flag off → still served to admins (salesOpen false), stale attempts still settled', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    const res = await GET(req('?days=7'))
    expect(res.status).toBe(200)
    const body = await res.json()
    const data = body.data ?? body
    expect(data.salesOpen).toBe(false)
    expect(settle).toHaveBeenCalledTimes(1)
  })

  it('sales flag off does not open the route to non-admins', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await GET(req('?days=7'))).status).toBe(403)
  })

  it('non-admin → 403', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await GET(req('?days=7'))).status).toBe(403)
  })

  it('admin → per-ET-day counts for the window (zero-filled), totals, stale attempts settled', async () => {
    const res = await GET(req('?days=3'))
    expect(res.status).toBe(200)
    const body = await res.json()
    const data = body.data ?? body
    expect(data.timeZone).toBe('America/New_York')
    expect(data.priceCredits).toBe(YEAR_REPORT_PRICE_CREDITS)
    expect(data.salesOpen).toBe(true)
    expect(data.daily).toEqual([
      { day: '2027-01-21', created: 4, completed: 3, refunded: 1 },
      { day: '2027-01-20', created: 0, completed: 0, refunded: 0 },
      { day: '2027-01-19', created: 2, completed: 2, refunded: 0 },
    ])
    expect(data.totals).toEqual({ created: 6, completed: 5, refunded: 1 })
    expect(data.settledStale).toBe(1)
    expect(settle).toHaveBeenCalledTimes(1)
  })

  it('bad days → 422', async () => {
    expect((await GET(req('?days=abc'))).status).toBe(422)
  })
})
