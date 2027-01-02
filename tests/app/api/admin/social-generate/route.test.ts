/**
 * POST /api/admin/social/generate — 어드민 초안 채움(소셜 데이 기본, force, 실행 락 공유).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: Date.now() + 60000,
    limit: 30,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSetNx: vi.fn(),
  cacheDel: vi.fn(async () => true),
}))
vi.mock('@/lib/social/dayKey', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/dayKey')>()),
  socialDayKey: vi.fn(() => '2026-12-09'),
}))
vi.mock('@/lib/social/draftStore', () => ({ getDrafts: vi.fn() }))
vi.mock('@/lib/social/generateDrafts', () => ({ fillDailyDrafts: vi.fn() }))

import { POST } from '@/app/api/admin/social/generate/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { getDrafts } from '@/lib/social/draftStore'
import { fillDailyDrafts } from '@/lib/social/generateDrafts'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const FILL = { date: '2026-12-09', created: 3, total: 12, missingSlots: [], mode: 'full', usd: 0.6 }
const DRAFT = { id: 'd1', date: '2026-12-09' }

function post(body?: unknown) {
  return new NextRequest(new URL('http://localhost:3000/api/admin/social/generate'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

describe('POST /api/admin/social/generate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true as never)
    vi.mocked(cacheSetNx).mockResolvedValue(true)
    vi.mocked(fillDailyDrafts).mockResolvedValue(FILL as never)
    vi.mocked(getDrafts).mockResolvedValue([DRAFT] as never)
  })

  it('rejects non-admins before any generation', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    const res = await POST(post({}))
    expect(res.status).toBeGreaterThanOrEqual(401)
    expect(res.status).toBeLessThan(404)
    expect(fillDailyDrafts).not.toHaveBeenCalled()
  })

  it('defaults to the ET social day and returns the fill report + drafts', async () => {
    const t0 = Date.now()
    const res = await POST(post({}))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data).toEqual({ date: '2026-12-09', created: true, drafts: [DRAFT], fill: FILL })
    const [date, opts] = vi.mocked(fillDailyDrafts).mock.calls[0]
    expect(date).toBe('2026-12-09')
    expect(opts.force).toBe(false)
    expect(opts.deadlineMs - t0).toBeGreaterThanOrEqual(239_000)
    expect(opts.deadlineMs - t0).toBeLessThanOrEqual(241_000)
    expect(cacheSetNx).toHaveBeenCalledWith(
      'social:lock:drafts-cron:2026-12-09',
      expect.any(String),
      290
    )
    expect(cacheDel).toHaveBeenCalledWith('social:lock:drafts-cron:2026-12-09')
  })

  it('passes an explicit date and force', async () => {
    await POST(post({ date: '2026-12-01', force: true }))
    const [date, opts] = vi.mocked(fillDailyDrafts).mock.calls[0]
    expect(date).toBe('2026-12-01')
    expect(opts.force).toBe(true)
  })

  it('while the drafts cron runs: returns current drafts without generating', async () => {
    vi.mocked(cacheSetNx).mockResolvedValueOnce(false)
    const res = await POST(post({}))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data.skipped).toBe('locked')
    expect(json.data.fill).toBeNull()
    expect(fillDailyDrafts).not.toHaveBeenCalled()
    expect(cacheDel).not.toHaveBeenCalled()
  })

  it('503 when nothing could be generated (e.g. social LLM off)', async () => {
    vi.mocked(getDrafts).mockResolvedValue([] as never)
    vi.mocked(fillDailyDrafts).mockResolvedValue({
      ...FILL,
      created: 0,
      total: 0,
      mode: 'off',
    } as never)
    const res = await POST(post({}))
    expect(res.status).toBe(503)
  })
})
