/**
 * /api/cron/social-learn — 보안(429/401), 실행 락(겹침 스킵·해제), 결과 전달, 예외 격리,
 * 주간 브리핑(brief) 첨부 — 브리핑이 실패해도 학습 결과는 그대로 간다.
 * 학습 자체는 tests/lib/social/learn.test.ts 가 핀.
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
vi.mock('@/lib/social/learn', () => ({ runWeeklyLearning: vi.fn() }))
vi.mock('@/lib/social/weeklyBrief', () => ({ buildWeeklyBrief: vi.fn() }))

import { GET, POST, maxDuration } from '@/app/api/cron/social-learn/route'
import { rateLimit } from '@/lib/rateLimit'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { runWeeklyLearning } from '@/lib/social/learn'
import { buildWeeklyBrief } from '@/lib/social/weeklyBrief'
import type { WeeklyBrief } from '@/lib/social/weeklyBrief'

const SECRET = 'cron-secret-for-test'

const BRIEF = {
  linesKo: ['이번 주 지표가 붙은 글 12개'],
  postsWithMetrics: 12,
  boost: { ok: true },
} as unknown as WeeklyBrief
const BRIEF_OUT = {
  linesKo: ['이번 주 지표가 붙은 글 12개'],
  postsWithMetrics: 12,
  boostPicked: true,
}

function req(auth?: string, method = 'GET') {
  return new NextRequest('http://localhost:3000/api/cron/social-learn', {
    method,
    headers: auth ? { authorization: auth } : {},
  })
}

describe('/api/cron/social-learn', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, CRON_SECRET: SECRET }
    vi.mocked(cacheSetNx).mockResolvedValue(true)
    vi.mocked(runWeeklyLearning).mockResolvedValue({
      status: 'stored',
      posts: 24,
      usd: 0.14,
      bullets: 5,
    })
    vi.mocked(buildWeeklyBrief).mockResolvedValue(BRIEF)
  })
  afterEach(() => {
    process.env = originalEnv
  })

  it('allows the long call', () => {
    expect(maxDuration).toBe(300)
  })

  it('429 when the IP limit is hit, before any work', async () => {
    vi.mocked(rateLimit).mockResolvedValueOnce({ allowed: false } as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(429)
    expect(runWeeklyLearning).not.toHaveBeenCalled()
  })

  it('401 without the cron secret (and when CRON_SECRET is unset)', async () => {
    expect((await GET(req('Bearer nope'))).status).toBe(401)
    delete process.env.CRON_SECRET
    expect((await GET(req('Bearer undefined'))).status).toBe(401)
    expect(runWeeklyLearning).not.toHaveBeenCalled()
    expect(cacheSetNx).not.toHaveBeenCalled()
  })

  it('runs under the learn lock, returns the result and releases the lock', async () => {
    const res = await POST(req(`Bearer ${SECRET}`, 'POST'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      success: true,
      status: 'stored',
      posts: 24,
      usd: 0.14,
      bullets: 5,
      brief: BRIEF_OUT,
    })
    expect(cacheSetNx).toHaveBeenCalledWith('social:lock:learn', expect.any(String), 290)
    expect(cacheDel).toHaveBeenCalledWith('social:lock:learn')
  })

  it('skips while another run holds the lock', async () => {
    vi.mocked(cacheSetNx).mockResolvedValueOnce(false)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(await res.json()).toEqual({ success: true, skipped: 'locked' })
    expect(runWeeklyLearning).not.toHaveBeenCalled()
    expect(cacheDel).not.toHaveBeenCalled()
  })

  it('proceeds without Redis (lock unknown) and does not delete a lock it never held', async () => {
    vi.mocked(cacheSetNx).mockResolvedValueOnce(null)
    vi.mocked(runWeeklyLearning).mockResolvedValueOnce({ status: 'disabled', posts: 0, usd: 0 })
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(await res.json()).toEqual({
      success: true,
      status: 'disabled',
      posts: 0,
      usd: 0,
      brief: BRIEF_OUT,
    })
    expect(cacheDel).not.toHaveBeenCalled()
  })

  it('still returns the learning result when the weekly brief fails', async () => {
    vi.mocked(buildWeeklyBrief).mockRejectedValueOnce(new Error('redis down'))
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      success: true,
      status: 'stored',
      posts: 24,
      usd: 0.14,
      bullets: 5,
      brief: null,
    })
    expect(cacheDel).toHaveBeenCalledWith('social:lock:learn')
  })

  it('500 on an unexpected error, lock still released', async () => {
    vi.mocked(runWeeklyLearning).mockRejectedValueOnce(new Error('boom'))
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ success: false, error: 'learning_failed' })
    expect(cacheDel).toHaveBeenCalledWith('social:lock:learn')
  })

  it('Monday (UTC) runs normally; the Thursday run asks for the spend governor (requireBoost)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2027-01-11T10:20:00Z')) // Monday
      await GET(req(`Bearer ${SECRET}`))
      expect(vi.mocked(runWeeklyLearning).mock.calls[0][1]).not.toHaveProperty('requireBoost')

      vi.setSystemTime(new Date('2027-01-14T10:20:00Z')) // Thursday
      vi.mocked(runWeeklyLearning).mockResolvedValueOnce({
        status: 'skipped_governor',
        posts: 0,
        usd: 0,
      })
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(vi.mocked(runWeeklyLearning).mock.calls[1][1]).toMatchObject({ requireBoost: true })
      expect(await res.json()).toMatchObject({ success: true, status: 'skipped_governor' })
    } finally {
      vi.useRealTimers()
    }
  })
})
