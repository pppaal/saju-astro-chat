/**
 * /api/cron/social-drafts — 초안 채움 + 비주얼 렌더 크론.
 * 보안(429/401), 실행 락(skip/release), 마감 전달, 비주얼 실패 격리를 검증.
 * 채움/비주얼 로직 자체는 lib 단위 테스트가 핀.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSetNx: vi.fn(),
  cacheDel: vi.fn(async () => true),
}))
vi.mock('@/lib/social/dayKey', () => ({ socialDayKey: vi.fn(() => '2026-12-09') }))
vi.mock('@/lib/social/generateDrafts', () => ({ fillDailyDrafts: vi.fn() }))
vi.mock('@/lib/social/visuals', () => ({ renderDailyVisuals: vi.fn() }))

import { GET, POST } from '@/app/api/cron/social-drafts/route'
import { rateLimit } from '@/lib/rateLimit'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { fillDailyDrafts } from '@/lib/social/generateDrafts'
import { renderDailyVisuals } from '@/lib/social/visuals'

const SECRET = 'cron-secret-for-test'
const LOCK = 'social:lock:drafts-cron:2026-12-09'
const FILL = {
  date: '2026-12-09',
  created: 12,
  total: 12,
  missingSlots: [],
  mode: 'full',
  usd: 2.1,
}
const VISUALS = { carousels: 1, kineticReels: 1, kenBurnsReels: 0, skipped: [], usd: 0.09 }

function req(auth?: string) {
  return new NextRequest('http://localhost:3000/api/cron/social-drafts', {
    method: 'GET',
    headers: auth ? { authorization: auth } : {},
  })
}

describe('/api/cron/social-drafts', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, CRON_SECRET: SECRET }
    vi.mocked(cacheSetNx).mockResolvedValue(true)
    vi.mocked(fillDailyDrafts).mockResolvedValue(FILL as never)
    vi.mocked(renderDailyVisuals).mockResolvedValue(VISUALS as never)
  })
  afterEach(() => {
    process.env = originalEnv
  })

  it('429 when the IP limit is hit, before any work', async () => {
    vi.mocked(rateLimit).mockResolvedValueOnce({ allowed: false } as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(429)
    expect(fillDailyDrafts).not.toHaveBeenCalled()
  })

  it('401 without the cron secret', async () => {
    const res = await GET(req('Bearer nope'))
    expect(res.status).toBe(401)
    expect(cacheSetNx).not.toHaveBeenCalled()
    expect(fillDailyDrafts).not.toHaveBeenCalled()
  })

  it('fills, renders visuals with the right deadlines, reports, and releases the run lock', async () => {
    const t0 = Date.now()
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ success: true, date: '2026-12-09', fill: FILL, visuals: VISUALS })
    expect(cacheSetNx).toHaveBeenCalledWith(LOCK, expect.any(String), 290)
    const [date, opts] = vi.mocked(fillDailyDrafts).mock.calls[0]
    expect(date).toBe('2026-12-09')
    expect(opts.deadlineMs - t0).toBeGreaterThanOrEqual(199_000)
    expect(opts.deadlineMs - t0).toBeLessThanOrEqual(201_000)
    const [vDate, vOpts] = vi.mocked(renderDailyVisuals).mock.calls[0]
    expect(vDate).toBe('2026-12-09')
    expect(vOpts.deadlineMs - opts.deadlineMs).toBe(75_000)
    expect(cacheDel).toHaveBeenCalledWith(LOCK)
  })

  it('skips when another run holds the lock (no fill, no release)', async () => {
    vi.mocked(cacheSetNx).mockResolvedValueOnce(false)
    const res = await POST(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, date: '2026-12-09', skipped: 'locked' })
    expect(fillDailyDrafts).not.toHaveBeenCalled()
    expect(cacheDel).not.toHaveBeenCalled()
  })

  it('proceeds when the lock cannot be confirmed (no Redis) and does not delete it', async () => {
    vi.mocked(cacheSetNx).mockResolvedValueOnce(null)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(fillDailyDrafts).toHaveBeenCalledTimes(1)
    expect(cacheDel).not.toHaveBeenCalled()
  })

  it('a visuals failure does not fail the run', async () => {
    vi.mocked(renderDailyVisuals).mockRejectedValueOnce(new Error('ffmpeg'))
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.fill).toEqual(FILL)
    expect(body.visuals).toBeNull()
    expect(cacheDel).toHaveBeenCalledWith(LOCK)
  })

  it('a fill failure returns 500 and still releases the lock', async () => {
    vi.mocked(fillDailyDrafts).mockRejectedValueOnce(new Error('boom'))
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(500)
    expect(renderDailyVisuals).not.toHaveBeenCalled()
    expect(cacheDel).toHaveBeenCalledWith(LOCK)
  })
})
