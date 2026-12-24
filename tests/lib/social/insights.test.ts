// tests/lib/social/insights.test.ts
//
// IG 성과 수집 — 지표 매핑(comments→replies, shares→reposts), insights 권한
// 없을 때 기본 필드(like_count/comments_count) 폴백, 요약 집계의 IG 포함
// (IG 는 publishedUrl 없이 externalId 만 남는다) 계약. 저장은 mutateDrafts 안에서
// metrics 만 병합 — 수집 중 동시에 기록된 발행(externalId)을 잃지 않는다.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  carryIgExtras,
  fetchIgInsights,
  IG_CORE_METRICS,
  IG_METRICS_BY_KIND,
  igMediaKindOf,
  mergeFetchedMetrics,
  newIgFetchMemo,
  parseProfileLinkTaps,
  refreshMetricsForDate,
  summarizeDrafts,
} from '@/lib/social/insights'
import { getDraftsOrNull, mutateDrafts, saveDrafts } from '@/lib/social/draftStore'
import type { SocialPostDraft } from '@/lib/social/types'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/draftStore', () => ({
  getDraftsOrNull: vi.fn(),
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
      .mockResolvedValueOnce(jsonResponse(403, { error: { message: 'permission denied' } }))
      .mockResolvedValueOnce(jsonResponse(200, { like_count: 4, comments_count: 1 }))
    const result = await fetchIgInsights('media-2')
    expect(result).toMatchObject({
      metrics: { views: 0, likes: 4, replies: 1, reposts: 0, quotes: 0, metricSet: 'basic' },
    })
    expect(String(fetchMock.mock.calls[2][0])).toContain('fields=like_count,comments_count')
  })

  it('셋 다 실패하면 첫 에러 메시지를 돌려준다', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(403, { error: { message: 'permission denied' } }))
      .mockResolvedValueOnce(jsonResponse(403, { error: { message: 'core denied' } }))
      .mockResolvedValueOnce(jsonResponse(400, { error: { message: 'bad id' } }))
    expect(await fetchIgInsights('media-3')).toEqual({ error: 'permission denied' })
  })

  it('종류별 전체 지표(도달·저장)를 한 요청으로 묻고 v21.0 을 쓴다', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        data: [
          { name: 'views', total_value: { value: 900 } },
          { name: 'reach', total_value: { value: 700 } },
          { name: 'likes', total_value: { value: 30 } },
          { name: 'comments', total_value: { value: 4 } },
          { name: 'shares', total_value: { value: 14 } },
          { name: 'saved', total_value: { value: 21 } },
        ],
      })
    )
    const result = await fetchIgInsights('reel-1', 'reel')
    expect(result).toMatchObject({
      metrics: { views: 900, reach: 700, likes: 30, replies: 4, reposts: 14, saves: 21 },
    })
    expect('metrics' in result && result.metrics.metricSet).toBe('full')
    expect('metrics' in result && result.metrics.profileLinkTaps).toBeUndefined()
    // 릴스는 profile_activity 를 묻지 않는다 — 요청 1번.
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toContain('https://graph.instagram.com/v21.0/reel-1/insights?metric=')
    expect(url).toContain(`metric=${IG_METRICS_BY_KIND.reel.join(',')}`)
  })

  it('피드(이미지·캐러셀)는 프로필 링크 탭을 breakdown 요청으로 따로 묻는다', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: [
            { name: 'views', total_value: { value: 400 } },
            { name: 'reach', total_value: { value: 300 } },
          ],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: [
            {
              name: 'profile_activity',
              total_value: {
                value: 9,
                breakdowns: [
                  {
                    dimension_keys: ['action_type'],
                    results: [
                      { dimension_values: ['BIO_LINK_CLICKED'], value: 6 },
                      { dimension_values: ['CALL'], value: 3 },
                    ],
                  },
                ],
              },
            },
          ],
        })
      )
    const result = await fetchIgInsights('car-1', 'carousel')
    expect(result).toMatchObject({ metrics: { views: 400, reach: 300, profileLinkTaps: 6 } })
    const tapsUrl = String(fetchMock.mock.calls[1][0])
    expect(tapsUrl).toContain('metric=profile_activity&breakdown=action_type')
  })

  it('전체가 거절되면 core 4개로 다시 묻고, 그 종류는 이번 실행 동안 core 부터 묻는다', async () => {
    const memo = newIgFetchMemo()
    memo.tapsUnsupported = true // 이 테스트에서는 탭 요청을 빼고 본다
    fetchMock
      .mockResolvedValueOnce(jsonResponse(400, { error: { message: 'metric saved unsupported' } }))
      .mockResolvedValueOnce(
        jsonResponse(200, { data: [{ name: 'views', total_value: { value: 50 } }] })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, { data: [{ name: 'views', total_value: { value: 60 } }] })
      )
    const a = await fetchIgInsights('img-1', 'image', memo)
    expect(a).toMatchObject({ metrics: { views: 50, metricSet: 'core' } })
    expect('metrics' in a && a.metrics.reach).toBeUndefined()
    expect(memo.coreOnly.has('image')).toBe(true)
    expect(String(fetchMock.mock.calls[1][0])).toContain(`metric=${IG_CORE_METRICS.join(',')}&`)

    const b = await fetchIgInsights('img-2', 'image', memo)
    expect(b).toMatchObject({ metrics: { views: 60, metricSet: 'core' } })
    expect(fetchMock).toHaveBeenCalledTimes(3) // 두 번째 게시물은 core 한 번만
    expect(String(fetchMock.mock.calls[2][0])).toContain(`metric=${IG_CORE_METRICS.join(',')}&`)
  })

  it('프로필 링크 탭 요청이 거절되면 나머지 지표는 남기고 이번 실행은 다시 묻지 않는다', async () => {
    const memo = newIgFetchMemo()
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, { data: [{ name: 'reach', total_value: { value: 120 } }] })
      )
      .mockResolvedValueOnce(jsonResponse(400, { error: { message: 'profile_activity bad' } }))
      .mockResolvedValueOnce(
        jsonResponse(200, { data: [{ name: 'reach', total_value: { value: 80 } }] })
      )
    const a = await fetchIgInsights('img-1', 'image', memo)
    expect(a).toMatchObject({ metrics: { reach: 120, metricSet: 'full' } })
    expect('metrics' in a && a.metrics.profileLinkTaps).toBeUndefined()
    expect(memo.tapsUnsupported).toBe(true)
    const b = await fetchIgInsights('img-2', 'image', memo)
    expect(b).toMatchObject({ metrics: { reach: 80 } })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('프로필 링크 탭 요청이 네트워크 오류로 끊겨도 이미 받은 지표는 남기고, 다음 게시물은 다시 묻는다', async () => {
    const memo = newIgFetchMemo()
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: [
            { name: 'views', total_value: { value: 500 } },
            { name: 'reach', total_value: { value: 320 } },
            { name: 'saved', total_value: { value: 6 } },
          ],
        })
      )
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(
        jsonResponse(200, { data: [{ name: 'reach', total_value: { value: 90 } }] })
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: [
            {
              name: 'profile_activity',
              total_value: {
                value: 2,
                breakdowns: [
                  {
                    dimension_keys: ['action_type'],
                    results: [{ dimension_values: ['BIO_LINK_CLICKED'], value: 2 }],
                  },
                ],
              },
            },
          ],
        })
      )
    const a = await fetchIgInsights('img-1', 'image', memo)
    expect(a).toMatchObject({ metrics: { views: 500, reach: 320, saves: 6, metricSet: 'full' } })
    expect('metrics' in a && a.metrics.profileLinkTaps).toBeUndefined()
    expect(memo.tapsUnsupported).toBe(false)
    const b = await fetchIgInsights('img-2', 'image', memo)
    expect(b).toMatchObject({ metrics: { reach: 90, profileLinkTaps: 2 } })
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it.each([
    ['429', 429, { error: { message: 'too many' } }],
    ['5xx', 503, { error: { message: 'unavailable' } }],
    ['Graph 요청 한도(코드 4)', 400, { error: { message: 'limit', code: 4 } }],
    ['Graph 요청 한도(코드 80002)', 400, { error: { message: 'bu limit', code: 80002 } }],
  ])('프로필 링크 탭이 일시 오류(%s)면 탭을 끄지 않는다', async (_label, status, body) => {
    const memo = newIgFetchMemo()
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(200, { data: [{ name: 'reach', total_value: { value: 150 } }] })
      )
      .mockResolvedValueOnce(jsonResponse(status, body))
    const a = await fetchIgInsights('img-1', 'image', memo)
    expect(a).toMatchObject({ metrics: { reach: 150, metricSet: 'full' } })
    expect(memo.tapsUnsupported).toBe(false)
  })

  it.each([
    ['5xx', () => jsonResponse(500, { error: { message: 'oops' } })],
    ['429', () => jsonResponse(429, { error: { message: 'slow down' } })],
    ['요청 한도(코드 17)', () => jsonResponse(400, { error: { message: 'limit', code: 17 } })],
  ])(
    '전체 지표가 일시 오류(%s)로 실패하면 이 게시물만 core 로 두고 다음 게시물은 다시 전체를 묻는다',
    async (_label, failure) => {
      const memo = newIgFetchMemo()
      memo.tapsUnsupported = true
      fetchMock
        .mockResolvedValueOnce(failure())
        .mockResolvedValueOnce(
          jsonResponse(200, { data: [{ name: 'views', total_value: { value: 50 } }] })
        )
        .mockResolvedValueOnce(
          jsonResponse(200, {
            data: [
              { name: 'views', total_value: { value: 70 } },
              { name: 'reach', total_value: { value: 60 } },
            ],
          })
        )
      const a = await fetchIgInsights('img-1', 'image', memo)
      expect(a).toMatchObject({ metrics: { views: 50, metricSet: 'core' } })
      expect(memo.coreOnly.has('image')).toBe(false)
      const b = await fetchIgInsights('img-2', 'image', memo)
      expect(b).toMatchObject({ metrics: { views: 70, reach: 60, metricSet: 'full' } })
      expect(String(fetchMock.mock.calls[2][0])).toContain(
        `metric=${IG_METRICS_BY_KIND.image.join(',')}&`
      )
    }
  )

  it('전체 지표 요청이 네트워크 오류로 끊기면 core 로 다시 묻는다(예외로 지표를 버리지 않는다)', async () => {
    const memo = newIgFetchMemo()
    memo.tapsUnsupported = true
    fetchMock
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(
        jsonResponse(200, { data: [{ name: 'views', total_value: { value: 33 } }] })
      )
    const a = await fetchIgInsights('img-1', 'image', memo)
    expect(a).toMatchObject({ metrics: { views: 33, metricSet: 'core' } })
    expect(memo.coreOnly.has('image')).toBe(false)
  })

  it('igMediaKindOf 는 모르는 값을 unknown 으로 돌린다', () => {
    expect(igMediaKindOf('reel')).toBe('reel')
    expect(igMediaKindOf('carousel')).toBe('carousel')
    expect(igMediaKindOf('image')).toBe('image')
    expect(igMediaKindOf(undefined)).toBe('unknown')
    expect(igMediaKindOf('video')).toBe('unknown')
  })
})

describe('parseProfileLinkTaps', () => {
  it('항목이 없으면 null, BIO_LINK_CLICKED 차원이 없으면 0', () => {
    expect(parseProfileLinkTaps([])).toBeNull()
    expect(parseProfileLinkTaps([{ name: 'reach', total_value: { value: 3 } }])).toBeNull()
    expect(
      parseProfileLinkTaps([
        {
          name: 'profile_activity',
          total_value: {
            value: 2,
            breakdowns: [{ results: [{ dimension_values: ['DIRECTION'], value: 2 }] }],
          },
        },
      ])
    ).toBe(0)
    expect(parseProfileLinkTaps([{ name: 'profile_activity', total_value: { value: 0 } }])).toBe(0)
    expect(
      parseProfileLinkTaps([{ name: 'profile_activity', total_value: { value: 5 } }])
    ).toBeNull()
  })

  it('대소문자와 이상한 값을 견딘다', () => {
    expect(
      parseProfileLinkTaps([
        {
          name: 'profile_activity',
          total_value: {
            breakdowns: [{ results: [{ dimension_values: ['bio_link_clicked'], value: 4 }] }],
          },
        },
      ])
    ).toBe(4)
    expect(
      parseProfileLinkTaps([
        {
          name: 'profile_activity',
          total_value: {
            breakdowns: [{ results: [{ dimension_values: ['BIO_LINK_CLICKED'], value: -1 }] }],
          },
        },
      ])
    ).toBe(0)
  })
})

describe('carryIgExtras', () => {
  const base = { views: 1, likes: 1, replies: 0, reposts: 0, quotes: 0, fetchedAt: 't2' }
  it('새 값에 없는 도달·저장·탭은 이전 값을 이어 받고, 있으면 새 값', () => {
    const prev = { ...base, fetchedAt: 't1', reach: 100, saves: 5, profileLinkTaps: 2 }
    expect(carryIgExtras(prev, { ...base, metricSet: 'core' })).toMatchObject({
      reach: 100,
      saves: 5,
      profileLinkTaps: 2,
      metricSet: 'core',
    })
    expect(carryIgExtras(prev, { ...base, reach: 150 })).toMatchObject({ reach: 150, saves: 5 })
    expect(carryIgExtras(undefined, base)).toEqual(base)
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
    expect(summary).toMatchObject({ totalSaves: 0, totalReach: 0, totalProfileLinkTaps: 0 })

    draft.variants[0].metrics = {
      ...draft.variants[0].metrics!,
      reach: 40,
      saves: 3,
      profileLinkTaps: 2,
    }
    expect(summarizeDrafts([{ date: '2026-07-09', drafts: [draft] }])).toMatchObject({
      totalSaves: 3,
      totalReach: 40,
      totalProfileLinkTaps: 2,
    })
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
    vi.mocked(getDraftsOrNull).mockImplementation(async () => structuredClone(store))
    vi.mocked(mutateDrafts).mockImplementation(async (_date, mutator) => {
      const next = mutator(structuredClone(store))
      if (next === null) return null
      store = next
      return next
    })
  })

  it('a day that could not be read is not "nothing was posted"', async () => {
    vi.mocked(getDraftsOrNull).mockResolvedValueOnce(null)
    expect(await refreshMetricsForDate('2026-12-09')).toEqual({
      drafts: [],
      updated: 0,
      firstError: 'drafts_load_failed',
    })
    expect(fetchMock).not.toHaveBeenCalled()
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

  it('reports a save failure when the numbers were merged but not stored', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { data: [{ name: 'views', total_value: { value: 5 } }] })
    )
    vi.mocked(mutateDrafts).mockImplementationOnce(async (_date, mutator) => {
      mutator(structuredClone(store))
      return null
    })
    const res = await refreshMetricsForDate('2026-12-09')
    expect(res).toMatchObject({ updated: 0, firstError: 'metrics_save_failed' })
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

  it('keeps stored reach/saves when a newer fetch fell back to core', () => {
    const fresh = [publishedDraft()]
    fresh[0].variants[1] = {
      ...fresh[0].variants[1],
      externalId: 'ig-1',
      metrics: {
        views: 10,
        likes: 1,
        replies: 0,
        reposts: 0,
        quotes: 0,
        reach: 90,
        saves: 4,
        fetchedAt: '2026-12-09T20:00:00Z',
        metricSet: 'full',
      },
    }
    const merged = mergeFetchedMetrics(fresh, [
      {
        draftId: 'd1',
        platform: 'instagram',
        mediaId: 'ig-1',
        metrics: {
          views: 20,
          likes: 2,
          replies: 0,
          reposts: 1,
          quotes: 0,
          fetchedAt: '2026-12-09T23:00:00Z',
          metricSet: 'core',
        },
      },
    ])
    expect(merged?.applied).toBe(1)
    expect(merged?.drafts[0].variants[1].metrics).toMatchObject({
      views: 20,
      reposts: 1,
      reach: 90,
      saves: 4,
      metricSet: 'core',
    })
  })
})

describe('refreshMetricsForDate — IG media kind', () => {
  it('asks reel metrics for a reel and shares one memo across posts', async () => {
    const d = publishedDraft()
    d.variants = [
      {
        platform: 'instagram',
        caption: 'ig',
        hashtags: [],
        externalId: 'ig-r',
        mediaKind: 'reel',
      },
    ]
    let store = [d]
    vi.mocked(getDraftsOrNull).mockImplementation(async () => structuredClone(store))
    vi.mocked(mutateDrafts).mockImplementation(async (_date, mutator) => {
      const next = mutator(structuredClone(store))
      if (next === null) return null
      store = next
      return next
    })
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { data: [{ name: 'reach', total_value: { value: 77 } }] })
    )
    const memo = newIgFetchMemo()
    const res = await refreshMetricsForDate('2026-12-09', { igMemo: memo })
    expect(res.updated).toBe(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain(IG_METRICS_BY_KIND.reel.join(','))
    expect(store[0].variants[0].metrics).toMatchObject({ reach: 77, metricSet: 'full' })
  })
})
