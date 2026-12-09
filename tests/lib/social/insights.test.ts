// tests/lib/social/insights.test.ts
//
// IG 성과 수집 — 지표 매핑(comments→replies, shares→reposts), insights 권한
// 없을 때 기본 필드(like_count/comments_count) 폴백, 요약 집계의 IG 포함
// (IG 는 publishedUrl 없이 externalId 만 남는다) 계약. 저장은 mutateDrafts 안에서
// metrics 만 병합 — 수집 중 동시에 기록된 발행(externalId)을 잃지 않는다.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  fetchIgInsights,
  mergeFetchedMetrics,
  refreshMetricsForDate,
  summarizeDrafts,
} from '@/lib/social/insights'
import { getDrafts, mutateDrafts, saveDrafts } from '@/lib/social/draftStore'
import type { SocialPostDraft } from '@/lib/social/types'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: vi.fn(),
  mutateDrafts: vi.fn(),
  saveDrafts: vi.fn(),
}))

vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'ig-token') }))
vi.mock('@/lib/social/threadsToken', () => ({
  getThreadsAccessToken: vi.fn(async () => 'th-token'),
}))

const fetchMock = vi.fn()
vi.stubGlobal('fetch', fetchMock)

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status })
}

beforeEach(() => {
  fetchMock.mockReset()
})

describe('fetchIgInsights', () => {
  it('IG 지표를 Threads 형태로 매핑한다 (comments→replies, shares→reposts)', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        data: [
          { name: 'views', total_value: { value: 120 } },
          { name: 'likes', values: [{ value: 7 }] },
          { name: 'comments', total_value: { value: 3 } },
          { name: 'shares', total_value: { value: 2 } },
        ],
      })
    )
    const result = await fetchIgInsights('media-1')
    expect(result).toMatchObject({
      metrics: { views: 120, likes: 7, replies: 3, reposts: 2, quotes: 0 },
    })
  })

  it('insights 권한이 없으면 like_count/comments_count 기본 필드로 폴백한다', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(403, { error: { message: 'permission denied' } }))
      .mockResolvedValueOnce(jsonResponse(200, { like_count: 4, comments_count: 1 }))
    const result = await fetchIgInsights('media-2')
    expect(result).toMatchObject({
      metrics: { views: 0, likes: 4, replies: 1, reposts: 0, quotes: 0 },
    })
  })

  it('둘 다 실패하면 에러 메시지를 돌려준다', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(403, { error: { message: 'permission denied' } }))
      .mockResolvedValueOnce(jsonResponse(400, { error: { message: 'bad id' } }))
    expect(await fetchIgInsights('media-3')).toEqual({ error: 'permission denied' })
  })
})

describe('summarizeDrafts — IG 포함', () => {
  it('publishedUrl 없이 externalId 만 있는 IG 발행도 집계한다', () => {
    const draft: SocialPostDraft = {
      id: 'd1',
      date: '2026-07-09',
      locale: 'ko',
      category: 'zodiac',
      cardName: '띠운세',
      cardImage: '/api/social/card?v=zodiac',
      isReversed: false,
      hook: '오늘 말띠',
      variants: [
        {
          platform: 'instagram',
          caption: 'c',
          hashtags: [],
          externalId: 'ig-1',
          metrics: { views: 50, likes: 5, replies: 1, reposts: 0, quotes: 0, fetchedAt: 'x' },
        },
      ],
      status: 'published',
      createdAt: 'x',
      updatedAt: 'x',
    }
    const summary = summarizeDrafts([{ date: '2026-07-09', drafts: [draft] }])
    expect(summary.publishedPosts).toBe(1)
    expect(summary.totalViews).toBe(50)
    expect(summary.byCategory.zodiac).toMatchObject({ posts: 1, views: 50, likes: 5 })
  })
})

// ── merge-only 저장 ──────────────────────────────────────────────────────────

function publishedDraft(): SocialPostDraft {
  return {
    id: 'd1',
    date: '2026-12-09',
    locale: 'en',
    category: 'tarot',
    cardName: 'The Star',
    cardImage: '/cards/star.png',
    isReversed: false,
    hook: 'h',
    variants: [
      {
        platform: 'threads',
        caption: 'th',
        hashtags: [],
        externalId: 'th-1',
        publishedAt: '2026-12-09T13:05:00Z',
      },
      { platform: 'instagram', caption: 'ig', hashtags: [] },
    ],
    status: 'approved',
    createdAt: 'x',
    updatedAt: 'x',
  }
}

describe('refreshMetricsForDate — merge-only write under mutateDrafts', () => {
  let store: SocialPostDraft[]

  beforeEach(() => {
    store = [publishedDraft()]
    vi.mocked(getDrafts).mockImplementation(async () => structuredClone(store))
    vi.mocked(mutateDrafts).mockImplementation(async (_date, mutator) => {
      const next = mutator(structuredClone(store))
      if (next === null) return null
      store = next
      return next
    })
  })

  it('keeps an externalId that was published while metrics were being fetched', async () => {
    fetchMock.mockImplementationOnce(async () => {
      // 수집 도중 발행 크론이 IG variant 에 발행 기록을 남긴다.
      store = store.map((d) => ({
        ...d,
        variants: d.variants.map((v) =>
          v.platform === 'instagram'
            ? {
                ...v,
                externalId: 'ig-9',
                publishedAt: '2026-12-09T15:05:00Z',
                mediaKind: 'carousel' as const,
              }
            : v
        ),
      }))
      return jsonResponse(200, {
        data: [
          { name: 'views', total_value: { value: 321 } },
          { name: 'likes', total_value: { value: 12 } },
        ],
      })
    })

    const res = await refreshMetricsForDate('2026-12-09')
    expect(res.updated).toBe(1)
    expect(res.firstError).toBeNull()
    expect(saveDrafts).not.toHaveBeenCalled() // 통째 저장 경로는 쓰지 않는다
    expect(mutateDrafts).toHaveBeenCalledTimes(1)

    const [d] = store
    const th = d.variants.find((v) => v.platform === 'threads')!
    const ig = d.variants.find((v) => v.platform === 'instagram')!
    expect(th.metrics).toMatchObject({ views: 321, likes: 12 })
    expect(th.externalId).toBe('th-1')
    expect(ig).toMatchObject({ externalId: 'ig-9', mediaKind: 'carousel' })
    expect(ig.metrics).toBeUndefined()
    expect(d.status).toBe('approved')
    expect(res.drafts).toEqual(store)
  })

  it('reports a save failure when the drafts lock never runs the mutator', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { data: [{ name: 'views', total_value: { value: 5 } }] })
    )
    vi.mocked(mutateDrafts).mockResolvedValueOnce(null)
    const res = await refreshMetricsForDate('2026-12-09')
    expect(res.updated).toBe(0)
    expect(res.firstError).toBe('metrics_save_failed')
  })

  it('no published variants ⇒ no fetch, no write', async () => {
    store = [
      { ...publishedDraft(), variants: [{ platform: 'threads', caption: 'c', hashtags: [] }] },
    ]
    const res = await refreshMetricsForDate('2026-12-09')
    expect(res.updated).toBe(0)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mutateDrafts).not.toHaveBeenCalled()
  })
})

describe('mergeFetchedMetrics', () => {
  it('only touches the matching platform + media id and never older-overwrites newer', () => {
    const fresh = [publishedDraft()]
    fresh[0].variants[0].metrics = {
      views: 9,
      likes: 9,
      replies: 9,
      reposts: 9,
      quotes: 0,
      fetchedAt: '2026-12-09T23:00:00Z',
    }
    const older = {
      views: 1,
      likes: 1,
      replies: 1,
      reposts: 1,
      quotes: 0,
      fetchedAt: '2026-12-09T22:00:00Z',
    }
    expect(
      mergeFetchedMetrics(fresh, [
        { draftId: 'd1', platform: 'threads', mediaId: 'th-1', metrics: older },
      ])
    ).toBeNull()
    expect(
      mergeFetchedMetrics(fresh, [
        { draftId: 'd1', platform: 'instagram', mediaId: 'th-1', metrics: older },
      ])
    ).toBeNull()
    expect(
      mergeFetchedMetrics(fresh, [
        { draftId: 'other', platform: 'threads', mediaId: 'th-1', metrics: older },
      ])
    ).toBeNull()
  })
})
