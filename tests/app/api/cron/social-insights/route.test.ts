/**
 * /api/cron/social-insights — 보안(429/401), 설정 없음 스킵, 최근 7일 갱신에 IG 지표 메모를
 * 한 실행 동안 공유, Threads 계정 스냅샷(설정됐을 때만, 실패해도 200), 응답 필드.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/draftStore', () => ({ listDraftDates: vi.fn() }))
vi.mock('@/lib/social/insights', () => ({
  insightsConfigured: vi.fn(() => true),
  newIgFetchMemo: vi.fn(() => ({ coreOnly: new Set(), tapsUnsupported: false })),
  refreshMetricsForDate: vi.fn(),
}))
vi.mock('@/lib/social/threadsAccount', () => ({
  threadsAccountConfigured: vi.fn(() => true),
  snapshotThreadsAccount: vi.fn(),
}))

vi.mock('@/lib/social/reach/numbers', () => ({ snapshotReach: vi.fn(async () => 7) }))

import { GET, POST } from '@/app/api/cron/social-insights/route'
import { rateLimit } from '@/lib/rateLimit'
import { listDraftDates } from '@/lib/social/draftStore'
import { insightsConfigured, refreshMetricsForDate } from '@/lib/social/insights'
import { snapshotReach } from '@/lib/social/reach/numbers'
import { snapshotThreadsAccount, threadsAccountConfigured } from '@/lib/social/threadsAccount'

const SECRET = 'cron-secret-for-test'

function req(auth?: string, method = 'GET') {
  return new NextRequest('http://localhost:3000/api/cron/social-insights', {
    method,
    headers: auth ? { authorization: auth } : {},
  })
}

describe('/api/cron/social-insights', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, CRON_SECRET: SECRET }
    vi.mocked(insightsConfigured).mockReturnValue(true)
    vi.mocked(threadsAccountConfigured).mockReturnValue(true)
    vi.mocked(listDraftDates).mockResolvedValue([
      '2026-12-10',
      '2026-12-09',
      '2026-12-08',
      '2026-12-07',
      '2026-12-06',
      '2026-12-05',
      '2026-12-04',
      '2026-12-03',
      '2026-12-02',
    ])
    vi.mocked(refreshMetricsForDate).mockResolvedValue({
      drafts: [],
      updated: 2,
      firstError: null,
    })
    vi.mocked(snapshotThreadsAccount).mockResolvedValue({ status: 'stored' } as never)
  })
  afterEach(() => {
    process.env = originalEnv
  })

  it('429 when the IP limit is hit, before any work', async () => {
    vi.mocked(rateLimit).mockResolvedValueOnce({ allowed: false } as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(429)
    expect(refreshMetricsForDate).not.toHaveBeenCalled()
  })

  it('401 without the cron secret', async () => {
    expect((await GET(req('Bearer nope'))).status).toBe(401)
    expect(refreshMetricsForDate).not.toHaveBeenCalled()
    expect(snapshotThreadsAccount).not.toHaveBeenCalled()
  })

  it('skips when no platform token is configured', async () => {
    vi.mocked(insightsConfigured).mockReturnValueOnce(false)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(await res.json()).toEqual({ success: true, skipped: 'not_configured' })
    expect(snapshotThreadsAccount).not.toHaveBeenCalled()
  })

  it('refreshes the 7 most recent dates with one shared IG memo, then snapshots the account', async () => {
    vi.mocked(refreshMetricsForDate).mockResolvedValueOnce({
      drafts: [],
      updated: 1,
      firstError: 'permission denied',
    })
    const res = await POST(req(`Bearer ${SECRET}`, 'POST'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      success: true,
      dates: 7,
      updated: 13,
      firstError: 'permission denied',
      threadsAccount: 'stored',
      reachDays: 7,
    })
    // the reach comes last: it adds up what was just read
    expect(vi.mocked(snapshotReach).mock.invocationCallOrder[0]).toBeGreaterThan(
      vi.mocked(snapshotThreadsAccount).mock.invocationCallOrder[0]
    )
    expect(refreshMetricsForDate).toHaveBeenCalledTimes(7)
    const memos = vi.mocked(refreshMetricsForDate).mock.calls.map((c) => c[1]?.igMemo)
    expect(memos[0]).toBeDefined()
    expect(new Set(memos).size).toBe(1)
    expect(snapshotThreadsAccount).toHaveBeenCalledTimes(1)
  })

  it('no Threads user id → no account call; a throwing snapshot is reported, still 200', async () => {
    vi.mocked(threadsAccountConfigured).mockReturnValueOnce(false)
    const a = await GET(req(`Bearer ${SECRET}`))
    expect((await a.json()).threadsAccount).toBe('not_configured')
    expect(snapshotThreadsAccount).not.toHaveBeenCalled()

    vi.mocked(snapshotThreadsAccount).mockRejectedValueOnce(new Error('boom'))
    const b = await GET(req(`Bearer ${SECRET}`))
    expect(b.status).toBe(200)
    expect((await b.json()).threadsAccount).toBe('error')
  })
})
