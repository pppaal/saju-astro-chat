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
  // pause.ts 가 정지 플래그를 mget 으로 읽는다 — 기본은 "플래그 없음".
  cacheGetManyResult: vi.fn(async (keys: string[]) => ({
    hit: true,
    data: keys.map(() => null),
  })),
  cacheSetResult: vi.fn(async () => ({ ok: true })),
}))
vi.mock('@/lib/social/dayKey', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/dayKey')>()),
  socialDayKey: vi.fn(() => '2026-12-09'),
}))
vi.mock('@/lib/social/generateDrafts', () => ({
  fillDailyDrafts: vi.fn(),
  moreDraftRunsToday: vi.fn(() => true),
}))
vi.mock('@/lib/social/visuals', () => ({ renderDailyVisuals: vi.fn() }))

import { GET, POST } from '@/app/api/cron/social-drafts/route'
import { rateLimit } from '@/lib/rateLimit'
import { cacheDel, cacheGetManyResult, cacheSetNx } from '@/lib/cache/redis-cache'
import { fillDailyDrafts, moreDraftRunsToday } from '@/lib/social/generateDrafts'
import { renderDailyVisuals } from '@/lib/social/visuals'
import { logger } from '@/lib/logger'

const SECRET = 'cron-secret-for-test'
const LOCK = 'social:lock:drafts-cron:2026-12-09'
const FILL = {
  date: '2026-12-09',
  created: 12,
  total: 12,
  missingSlots: [],
  mode: 'full',
  usd: 2.1,
  platformDrafts: { instagram: 12, threads: 12 },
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
    // 마지막 실행 전에는 창이 모자란 부스트 슬롯을 다음 실행에 남긴다.
    expect(opts.allowDefer).toBe(true)
    const [vDate, vOpts] = vi.mocked(renderDailyVisuals).mock.calls[0]
    expect(vDate).toBe('2026-12-09')
    expect(vOpts.deadlineMs - opts.deadlineMs).toBe(75_000)
    // 뒤 실행이 남았다 — 일시적 안전 검사 실패는 다음 실행이 다시 본다.
    expect(vOpts.moreRunsToday).toBe(true)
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

  it('a day with zero saved drafts is a 500 (not a silent success), skips visuals, releases the lock', async () => {
    const empty = { ...FILL, created: 0, total: 0, missingSlots: ['tarot:A'], usd: 0 }
    vi.mocked(fillDailyDrafts).mockResolvedValueOnce(empty as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body).toEqual({ success: false, date: '2026-12-09', error: 'no_drafts', fill: empty })
    expect(renderDailyVisuals).not.toHaveBeenCalled()
    expect(cacheDel).toHaveBeenCalledWith(LOCK)
  })

  it.each(['kill_switch', 'budget_zero'])(
    'owner switched social AI off (%s) → 200 skipped, no error log',
    async (budgetReason) => {
      const off = { ...FILL, created: 0, total: 0, mode: 'off', usd: 0, budgetReason }
      vi.mocked(fillDailyDrafts).mockResolvedValueOnce(off as never)
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({
        success: true,
        date: '2026-12-09',
        skipped: 'llm_off',
        fill: off,
      })
      expect(logger.error).not.toHaveBeenCalled()
      expect(renderDailyVisuals).not.toHaveBeenCalled()
      expect(cacheDel).toHaveBeenCalledWith(LOCK)
    }
  )

  it.each(['redis_unavailable', 'no_api_key', 'month_100pct', 'day_3x_pace'])(
    'off for a problem (%s) with zero drafts is still a 500',
    async (budgetReason) => {
      const off = { ...FILL, created: 0, total: 0, mode: 'off', usd: 0, budgetReason }
      vi.mocked(fillDailyDrafts).mockResolvedValueOnce(off as never)
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(500)
      expect(logger.error).toHaveBeenCalled()
    }
  )

  it('a later run that adds nothing but the day already has drafts stays a success', async () => {
    const done = { ...FILL, created: 0, total: 12 }
    vi.mocked(fillDailyDrafts).mockResolvedValueOnce(done as never)
    vi.mocked(renderDailyVisuals).mockResolvedValueOnce(VISUALS as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect((await res.json()).success).toBe(true)
  })

  it('slots still missing and more runs today ⇒ visuals wait (IG picks from the whole day)', async () => {
    const partial = { ...FILL, created: 4, total: 4, missingSlots: ['saju:B', 'astrology:A'] }
    vi.mocked(fillDailyDrafts).mockResolvedValueOnce(partial as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      success: true,
      date: '2026-12-09',
      fill: partial,
      visuals: null,
      visualsDeferred: true,
    })
    expect(renderDailyVisuals).not.toHaveBeenCalled()
    expect(cacheDel).toHaveBeenCalledWith(LOCK)
  })

  it('the last run renders visuals even with slots still missing', async () => {
    vi.mocked(moreDraftRunsToday).mockReturnValueOnce(false)
    const partial = { ...FILL, created: 1, total: 11, missingSlots: ['saju:B'] }
    vi.mocked(fillDailyDrafts).mockResolvedValueOnce(partial as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect((await res.json()).visuals).toEqual(VISUALS)
    expect(renderDailyVisuals).toHaveBeenCalledTimes(1)
    // 마지막 실행 — 다음이 없으니 비주얼은 폴백까지 끝낸다.
    expect(vi.mocked(renderDailyVisuals).mock.calls[0][1].moreRunsToday).toBe(false)
  })

  describe('one platform with no postable drafts (veto starvation)', () => {
    const igStarved = {
      ...FILL,
      created: 3,
      total: 9,
      vetoedSlots: 9,
      platformDrafts: { instagram: 0, threads: 9 },
    }

    it('last run + Instagram at 0 while Threads has some ⇒ platform_starved:ig 500 after visuals', async () => {
      vi.mocked(moreDraftRunsToday).mockReturnValueOnce(false)
      vi.mocked(fillDailyDrafts).mockResolvedValueOnce(igStarved as never)
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(500)
      expect(await res.json()).toEqual({
        success: false,
        date: '2026-12-09',
        error: 'platform_starved:ig',
        fill: igStarved,
        visuals: VISUALS,
      })
      expect(renderDailyVisuals).toHaveBeenCalledTimes(1)
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining('no postable drafts'),
        expect.objectContaining({ error: 'platform_starved:ig', vetoedSlots: 9 })
      )
      expect(cacheDel).toHaveBeenCalledWith(LOCK)
    })

    it('last run + Threads at 0 ⇒ platform_starved:threads', async () => {
      vi.mocked(moreDraftRunsToday).mockReturnValueOnce(false)
      vi.mocked(fillDailyDrafts).mockResolvedValueOnce({
        ...igStarved,
        platformDrafts: { instagram: 9, threads: 0 },
      } as never)
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(500)
      expect((await res.json()).error).toBe('platform_starved:threads')
    })

    it('drafts exist but none can post anywhere ⇒ both platforms named', async () => {
      vi.mocked(moreDraftRunsToday).mockReturnValueOnce(false)
      vi.mocked(fillDailyDrafts).mockResolvedValueOnce({
        ...igStarved,
        platformDrafts: { instagram: 0, threads: 0 },
      } as never)
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(500)
      expect((await res.json()).error).toBe('platform_starved:ig,threads')
    })

    it('an earlier run does not alarm — a later run can still refill the platform', async () => {
      vi.mocked(fillDailyDrafts).mockResolvedValueOnce({ ...igStarved, missingSlots: [] } as never)
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(200)
      expect((await res.json()).success).toBe(true)
      expect(logger.error).not.toHaveBeenCalled()
    })

    it('last run with both platforms fed stays a success', async () => {
      vi.mocked(moreDraftRunsToday).mockReturnValueOnce(false)
      vi.mocked(fillDailyDrafts).mockResolvedValueOnce({
        ...igStarved,
        platformDrafts: { instagram: 1, threads: 9 },
      } as never)
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(200)
      expect(logger.error).not.toHaveBeenCalled()
    })
  })

  it('zero drafts because every boosted slot was deferred to a later run ⇒ warning, not the alarm', async () => {
    const deferred = {
      ...FILL,
      created: 0,
      total: 0,
      missingSlots: ['zodiac:A:s-y2027', 'tarot:A'],
      usd: 0,
      deferred: 9,
    }
    vi.mocked(fillDailyDrafts).mockResolvedValueOnce(deferred as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      success: true,
      date: '2026-12-09',
      skipped: 'deferred',
      fill: deferred,
    })
    expect(logger.error).not.toHaveBeenCalled()
    expect(logger.warn).toHaveBeenCalled()
    expect(renderDailyVisuals).not.toHaveBeenCalled()
  })

  it('zero drafts with deferred slots on the last run is still the 500 alarm', async () => {
    vi.mocked(moreDraftRunsToday).mockReturnValueOnce(false)
    const deferred = {
      ...FILL,
      created: 0,
      total: 0,
      missingSlots: ['tarot:A'],
      usd: 0,
      deferred: 2,
    }
    vi.mocked(fillDailyDrafts).mockResolvedValueOnce(deferred as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(500)
    expect(logger.error).toHaveBeenCalled()
  })

  it('a fill failure returns 500 and still releases the lock', async () => {
    vi.mocked(fillDailyDrafts).mockRejectedValueOnce(new Error('boom'))
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(500)
    expect(renderDailyVisuals).not.toHaveBeenCalled()
    expect(cacheDel).toHaveBeenCalledWith(LOCK)
  })

  describe('pause', () => {
    const flag = (scope: string) =>
      JSON.stringify({
        scope,
        until: null,
        reason: 'owner said stop',
        setBy: 'admin@example.com',
        via: 'agent',
        setAt: '2026-12-09T10:00:00.000Z',
      })
    // PAUSE_SCOPES 순서: all, threads, instagram, replies, drafts
    const withFlags = (byScope: Record<string, string>) =>
      vi.mocked(cacheGetManyResult).mockResolvedValue({
        hit: true,
        data: ['all', 'threads', 'instagram', 'replies', 'drafts'].map((s) => byScope[s] ?? null),
      } as never)

    it('drafts paused ⇒ skipped "paused", no generation, no visuals, lock released', async () => {
      withFlags({ drafts: flag('drafts') })
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(await res.json()).toEqual({ success: true, date: '2026-12-09', skipped: 'paused' })
      expect(fillDailyDrafts).not.toHaveBeenCalled()
      expect(renderDailyVisuals).not.toHaveBeenCalled()
      expect(cacheDel).toHaveBeenCalledWith(LOCK)
    })

    it('"all" (the full stop) does not pause draft generation — the day still gets drafts', async () => {
      // 초안 크론은 하루 한 창(08:35~09:35 UTC)만 돈다. 전체 정지가 그 창에 걸려도 초안은 만든다.
      withFlags({ all: flag('all') })
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.skipped).toBeUndefined()
      expect(fillDailyDrafts).toHaveBeenCalledTimes(1)
    })

    it('a threads-only pause does not stop draft generation', async () => {
      withFlags({ threads: flag('threads') })
      await GET(req(`Bearer ${SECRET}`))
      expect(fillDailyDrafts).toHaveBeenCalledTimes(1)
    })

    it('unreadable pause state ⇒ drafts are not paused (internal, reversible work)', async () => {
      vi.mocked(cacheGetManyResult).mockResolvedValue({ hit: false, data: null } as never)
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(200)
      expect(fillDailyDrafts).toHaveBeenCalledTimes(1)
    })
  })
})
