/**
 * /api/cron/social-replies — 보안(429/401), 마감 전달, 게이트 응답 형태, 예외 격리.
 * 파이프라인 자체는 tests/lib/social/replies/runReplies.test.ts 가 핀.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/replies', () => ({ runReplies: vi.fn() }))
vi.mock('@/lib/admin/adminAlert', () => ({ deliverHeldAdminAlerts: vi.fn(async () => ({})) }))

import { GET, POST, maxDuration } from '@/app/api/cron/social-replies/route'
import { rateLimit } from '@/lib/rateLimit'
import { runReplies } from '@/lib/social/replies'
import { deliverHeldAdminAlerts } from '@/lib/admin/adminAlert'

const SECRET = 'cron-secret-for-test'
const REPORT = {
  dayKey: '2026-12-09',
  mode: 'full',
  scanned: 4,
  replied: 2,
  skipped: 1,
  flaggedSensitive: 1,
  llmCalls: 3,
  usd: 0.036,
  stoppedPlatforms: [],
}

function req(auth?: string, method = 'GET') {
  return new NextRequest('http://localhost:3000/api/cron/social-replies', {
    method,
    headers: auth ? { authorization: auth } : {},
  })
}

describe('/api/cron/social-replies', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, CRON_SECRET: SECRET }
    vi.mocked(runReplies).mockResolvedValue(REPORT as never)
  })
  afterEach(() => {
    process.env = originalEnv
  })

  it('allows the long run', () => {
    expect(maxDuration).toBe(300)
  })

  it('429 when the IP limit is hit, before any work', async () => {
    vi.mocked(rateLimit).mockResolvedValueOnce({ allowed: false } as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(429)
    expect(runReplies).not.toHaveBeenCalled()
  })

  it('401 without the cron secret (and when CRON_SECRET is unset)', async () => {
    expect((await GET(req('Bearer nope'))).status).toBe(401)
    delete process.env.CRON_SECRET
    expect((await GET(req('Bearer undefined'))).status).toBe(401)
    expect(runReplies).not.toHaveBeenCalled()
    expect(deliverHeldAdminAlerts).not.toHaveBeenCalled()
  })

  it('delivers admin phone alerts kept at night, also when replies are off', async () => {
    vi.mocked(runReplies).mockResolvedValue({ ...REPORT, skippedRun: 'disabled' } as never)
    await GET(req(`Bearer ${SECRET}`))
    expect(deliverHeldAdminAlerts).toHaveBeenCalledTimes(1)
  })

  it('runs with a 270 s internal deadline and returns the report', async () => {
    const t0 = Date.now()
    const res = await POST(req(`Bearer ${SECRET}`, 'POST'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, report: REPORT })
    const { deadlineMs } = vi.mocked(runReplies).mock.calls[0][0]
    expect(deadlineMs).toBeGreaterThanOrEqual(t0 + 270_000)
    expect(deadlineMs).toBeLessThanOrEqual(Date.now() + 270_000)
  })

  it('gated runs answer 200 with the skip reason', async () => {
    vi.mocked(runReplies).mockResolvedValueOnce({
      ...REPORT,
      mode: 'off',
      skippedRun: 'disabled',
    } as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      success: true,
      skipped: 'disabled',
      dayKey: '2026-12-09',
      mode: 'off',
    })
  })

  it('a gated run that still ran the crisis-only scan reports its counts', async () => {
    vi.mocked(runReplies).mockResolvedValueOnce({
      ...REPORT,
      mode: 'off',
      scanned: 7,
      flaggedSensitive: 1,
      crisisAlerts: 1,
      skippedRun: 'paused',
      crisisOnly: true,
    } as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      success: true,
      skipped: 'paused',
      dayKey: '2026-12-09',
      mode: 'off',
      crisisScan: { scanned: 7, flagged: 1, crisisAlerts: 1 },
    })
  })

  it('500 on an unexpected failure', async () => {
    vi.mocked(runReplies).mockRejectedValueOnce(new Error('boom'))
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ success: false, error: 'replies_failed' })
  })
})
