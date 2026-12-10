// tests/lib/social/threadsAccount.test.ts
//
// Threads 계정 스냅샷 — 링크별 클릭·팔로워 파싱(모양이 달라도 읽고, 못 읽으면 null —
// 0 으로 지어내지 않는다), ET 하루 키로 하루 1개 저장, 설정 없음/둘 다 실패/저장 실패,
// 최근 N일 읽기(최신 먼저, 깨진 값 정리). 네트워크·Redis 는 mock.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSet: vi.fn(async () => true),
  cacheGetMany: vi.fn(async (keys: string[]) => keys.map(() => null)),
}))
vi.mock('@/lib/social/threadsToken', () => ({
  getThreadsAccessToken: vi.fn(async () => 'th-token'),
}))

import {
  THREADS_ACCOUNT_KEY,
  THREADS_ACCOUNT_TTL_SECONDS,
  parseThreadsClicks,
  parseThreadsFollowers,
  readThreadsAccountSnapshots,
  snapshotThreadsAccount,
  threadsAccountConfigured,
} from '@/lib/social/threadsAccount'
import { cacheGetMany, cacheSet } from '@/lib/cache/redis-cache'
import { getThreadsAccessToken } from '@/lib/social/threadsToken'

const fetchMock = vi.fn()
vi.stubGlobal('fetch', fetchMock)

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status })
}

// 2026-12-10 22:30 UTC = 17:30 ET → 소셜 하루 2026-12-10
const NOW = new Date('2026-12-10T22:30:00Z')
const ORIGINAL_ENV = process.env

beforeEach(() => {
  vi.clearAllMocks()
  fetchMock.mockReset()
  process.env = { ...ORIGINAL_ENV, THREADS_USER_ID: '1789', THREADS_ACCESS_TOKEN: 'env-token' }
  vi.mocked(cacheSet).mockResolvedValue(true)
  vi.mocked(getThreadsAccessToken).mockResolvedValue('th-token')
})
afterEach(() => {
  process.env = ORIGINAL_ENV
})

describe('parseThreadsClicks', () => {
  it('reads per-link clicks, merges duplicate links, sorts and totals', () => {
    const out = parseThreadsClicks([
      {
        name: 'clicks',
        link_total_values: [
          { link_url: 'https://destinypal.com/free?utm_source=threads', value: 4 },
          { link_url: 'https://destinypal.com/tarot', value: 9 },
          { link_url: 'https://destinypal.com/free?utm_source=threads', value: 3 },
          { link_url: 'javascript:alert(1)', value: 50 },
          { link_url: 'https://x.example', value: -2 },
        ],
      },
    ])
    expect(out).toEqual({
      total: 16,
      byLink: [
        { url: 'https://destinypal.com/tarot', clicks: 9 },
        { url: 'https://destinypal.com/free?utm_source=threads', clicks: 7 },
      ],
    })
  })

  it('prefers total_value, sums values[], and never invents 0 for a missing metric', () => {
    expect(parseThreadsClicks([{ name: 'clicks', total_value: { value: 21 } }])).toEqual({
      total: 21,
      byLink: [],
    })
    expect(parseThreadsClicks([{ name: 'clicks', values: [{ value: 2 }, { value: 5 }] }])).toEqual({
      total: 7,
      byLink: [],
    })
    expect(parseThreadsClicks([{ name: 'views', total_value: { value: 3 } }])).toBeNull()
    expect(parseThreadsClicks([{ name: 'clicks' }])).toBeNull()
    // 링크별 합이 total 보다 크면 합을 쓴다(모양이 섞여도 줄어들지 않게)
    expect(
      parseThreadsClicks([
        {
          name: 'clicks',
          total_value: { value: 1 },
          link_total_values: [{ link_url: 'https://a.example', value: 3 }],
        },
      ])?.total
    ).toBe(3)
  })

  it('keeps at most 10 links and caps link length', () => {
    const out = parseThreadsClicks([
      {
        name: 'clicks',
        link_total_values: Array.from({ length: 12 }, (_, i) => ({
          link_url: `https://a.example/${i}${'x'.repeat(i === 11 ? 300 : 0)}`,
          value: i + 1,
        })),
      },
    ])
    expect(out?.byLink).toHaveLength(10)
    expect(out?.byLink[0].url.length).toBe(200)
    expect(out?.total).toBe(78)
  })
})

describe('parseThreadsFollowers', () => {
  it('reads total_value or the last values[] entry; null when absent', () => {
    expect(parseThreadsFollowers([{ name: 'followers_count', total_value: { value: 312 } }])).toBe(
      312
    )
    expect(
      parseThreadsFollowers([{ name: 'followers_count', values: [{ value: 1 }, { value: 9 }] }])
    ).toBe(9)
    expect(parseThreadsFollowers([{ name: 'clicks', total_value: { value: 2 } }])).toBeNull()
  })
})

describe('snapshotThreadsAccount', () => {
  it('asks clicks for the last 24 h and followers, stores one snapshot per ET day', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('metric=clicks')
        ? jsonResponse(200, {
            data: [
              {
                name: 'clicks',
                link_total_values: [{ link_url: 'https://destinypal.com/free', value: 6 }],
              },
            ],
          })
        : jsonResponse(200, { data: [{ name: 'followers_count', total_value: { value: 410 } }] })
    )
    const res = await snapshotThreadsAccount(NOW)
    expect(res.status).toBe('stored')
    const urls = fetchMock.mock.calls.map((c) => String(c[0]))
    const until = Math.floor(NOW.getTime() / 1000)
    expect(urls[0]).toContain(
      `https://graph.threads.net/v1.0/1789/threads_insights?metric=clicks&since=${until - 86400}&until=${until}`
    )
    expect(urls[1]).toContain('/1789/threads_insights?metric=followers_count&access_token=th-token')
    expect(cacheSet).toHaveBeenCalledWith(
      THREADS_ACCOUNT_KEY('2026-12-10'),
      {
        date: '2026-12-10',
        fetchedAt: NOW.toISOString(),
        followers: 410,
        clicks: 6,
        clicksByLink: [{ url: 'https://destinypal.com/free', clicks: 6 }],
      },
      THREADS_ACCOUNT_TTL_SECONDS
    )
  })

  it('stores what it could read when one metric fails', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('metric=clicks')
        ? jsonResponse(400, { error: { message: 'Invalid metric clicks' } })
        : jsonResponse(200, { data: [{ name: 'followers_count', total_value: { value: 7 } }] })
    )
    const res = await snapshotThreadsAccount(NOW)
    expect(res.status).toBe('stored')
    if (res.status !== 'stored') return
    expect(res.snapshot).toMatchObject({ followers: 7, clicks: null, clicksByLink: [] })
    expect(res.errors).toEqual(['clicks: Invalid metric clicks'])
  })

  it('both fail ⇒ no_data and nothing stored', async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse(403, { error: { message: 'permission' } })
    )
    const res = await snapshotThreadsAccount(NOW)
    expect(res.status).toBe('no_data')
    expect(cacheSet).not.toHaveBeenCalled()
  })

  it('network error counts as a failure, not a crash', async () => {
    fetchMock.mockRejectedValue(new Error('socket hang up'))
    expect((await snapshotThreadsAccount(NOW)).status).toBe('no_data')
  })

  it('Redis write failure ⇒ store_failed', async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse(200, { data: [{ name: 'followers_count', total_value: { value: 1 } }] })
    )
    vi.mocked(cacheSet).mockResolvedValueOnce(false)
    expect((await snapshotThreadsAccount(NOW)).status).toBe('store_failed')
  })

  it('not configured without a user id or token — no network call', async () => {
    delete process.env.THREADS_USER_ID
    expect(threadsAccountConfigured()).toBe(false)
    expect((await snapshotThreadsAccount(NOW)).status).toBe('not_configured')
    process.env.THREADS_USER_ID = '1789'
    vi.mocked(getThreadsAccessToken).mockResolvedValueOnce(null as never)
    expect((await snapshotThreadsAccount(NOW)).status).toBe('not_configured')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(threadsAccountConfigured()).toBe(true)
  })
})

describe('readThreadsAccountSnapshots', () => {
  it('reads the last N ET days newest first and drops missing or junk values', async () => {
    vi.mocked(cacheGetMany).mockImplementationOnce(async (keys: string[]) => {
      expect(keys[0]).toBe(THREADS_ACCOUNT_KEY('2026-12-10'))
      expect(keys[2]).toBe(THREADS_ACCOUNT_KEY('2026-12-08'))
      return [
        {
          date: '2026-12-10',
          fetchedAt: 'x',
          followers: 400,
          clicks: 5,
          clicksByLink: [
            { url: 'https://destinypal.com/free', clicks: 5 },
            { url: 'ftp://bad', clicks: 1 },
          ],
        },
        null,
        JSON.stringify({ date: '2026-12-08', followers: -3, clicks: 'x' }),
      ] as never
    })
    const out = await readThreadsAccountSnapshots(3, NOW)
    expect(out).toEqual([
      {
        date: '2026-12-10',
        fetchedAt: 'x',
        followers: 400,
        clicks: 5,
        clicksByLink: [{ url: 'https://destinypal.com/free', clicks: 5 }],
      },
      { date: '2026-12-08', fetchedAt: '', followers: null, clicks: null, clicksByLink: [] },
    ])
  })

  it('returns [] when Redis throws', async () => {
    vi.mocked(cacheGetMany).mockRejectedValueOnce(new Error('down'))
    expect(await readThreadsAccountSnapshots(7, NOW)).toEqual([])
  })
})
