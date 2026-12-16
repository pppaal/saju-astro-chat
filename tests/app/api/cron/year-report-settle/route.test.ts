/**
 * /api/cron/year-report-settle — 멈춘 신년 리포트 시도 정리 크론(배선만; 정리·환불 규칙은
 * route.test(year-report) 의 settle 시나리오가 핀).
 *
 * @vitest-environment node
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
const settle = vi.fn(async () => 2)
vi.mock('@/lib/destiny/yearReport/service', () => ({ settleStaleYearReports: settle }))

const { GET, POST } = await import('@/app/api/cron/year-report-settle/route')

const SECRET = 'cron-secret-for-test'
const req = (auth?: string, method = 'GET') =>
  new NextRequest('http://localhost:3000/api/cron/year-report-settle', {
    method,
    headers: auth ? { authorization: auth } : {},
  })

describe('cron/year-report-settle', () => {
  const saved = { secret: process.env.CRON_SECRET, flag: process.env.YEAR_REPORT_2027 }
  beforeEach(() => {
    process.env.CRON_SECRET = SECRET
    settle.mockClear()
  })
  afterEach(() => {
    if (saved.secret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = saved.secret
    if (saved.flag === undefined) delete process.env.YEAR_REPORT_2027
    else process.env.YEAR_REPORT_2027 = saved.flag
  })

  it('missing / wrong secret → 401, nothing settled', async () => {
    expect((await GET(req())).status).toBe(401)
    expect((await GET(req('Bearer nope'))).status).toBe(401)
    expect(settle).not.toHaveBeenCalled()
  })

  it('no CRON_SECRET configured → 401 (fail closed)', async () => {
    delete process.env.CRON_SECRET
    expect((await GET(req(`Bearer ${SECRET}`))).status).toBe(401)
    expect(settle).not.toHaveBeenCalled()
  })

  it('settles every user (no userId scope) even with the sales flag off', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, settled: 2 })
    expect(settle).toHaveBeenCalledTimes(1)
    const [now, opts] = settle.mock.calls[0] as unknown as [
      Date,
      { userId?: string; limit: number },
    ]
    expect(now).toBeInstanceOf(Date)
    expect(opts.userId).toBeUndefined()
    expect(opts.limit).toBeGreaterThan(0)
    expect((await POST(req(`Bearer ${SECRET}`, 'POST'))).status).toBe(200)
  })
})
