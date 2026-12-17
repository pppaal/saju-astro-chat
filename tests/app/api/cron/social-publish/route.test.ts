/**
 * /api/cron/social-publish — 슬롯 페이싱 자동 발행 크론.
 * 보안(429/401), 자동모드 OFF no-op, 실행 락(skip/release), ET 하루 키,
 * 슬롯 몫(due − 발행 수, 회당 최대 3), IG 먼저, 플랫폼별 첫 오류에서 중단.
 * 선택·게시 로직 자체는 lib 단위 테스트(schedule/publishIdempotent)가 핀.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { SocialPostDraft } from '@/lib/social/types'
import type { PublishResult } from '@/lib/social/publish/types'

const h = vi.hoisted(() => ({
  drafts: [] as SocialPostDraft[],
  order: [] as string[],
}))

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
vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: vi.fn(async () => h.drafts),
  publishMarkerKey: (id: string, p: string) => `social:published:${id}:${p}`,
}))
vi.mock('@/lib/social/publish/marker', () => ({
  readPublishMarkers: vi.fn(async () => new Map()),
  markerMapKey: (id: string, p: string) => `${id}:${p}`,
}))
vi.mock('@/lib/social/publish', () => ({
  autoPublishLocales: vi.fn(() => ['en']),
  configuredPlatforms: vi.fn(() => ['threads', 'instagram']),
  publishAndRecord: vi.fn(),
}))
vi.mock('@/lib/social/pause', () => ({
  isPaused: vi.fn(async () => ({ paused: false, by: null, until: null })),
  readForfeit: vi.fn(async () => 0),
  recordForfeitUnits: vi.fn(async (_p: string, _d: string, units: number[]) => units.length),
}))
vi.mock('@/lib/social/direction', () => ({
  getDirection: vi.fn(async () => null),
}))
vi.mock('@/lib/social/selfLinkReply', () => ({
  runSelfLinkReply: vi.fn(async () => ({ status: 'disabled' })),
}))
vi.mock('@/lib/social/stories', () => ({
  runIgStories: vi.fn(async () => ({ status: 'no_slot', published: 0, frames: [] })),
}))
vi.mock('@/lib/social/schedule', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/social/schedule')>()
  return { ...actual, pickNextPlatformDraft: vi.fn() }
})

import { GET, POST } from '@/app/api/cron/social-publish/route'
import { rateLimit } from '@/lib/rateLimit'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { autoPublishLocales, configuredPlatforms, publishAndRecord } from '@/lib/social/publish'
import { pickNextPlatformDraft } from '@/lib/social/schedule'
import { isPaused, readForfeit, recordForfeitUnits } from '@/lib/social/pause'
import { getDirection } from '@/lib/social/direction'
import { runSelfLinkReply } from '@/lib/social/selfLinkReply'
import { runIgStories } from '@/lib/social/stories'
import { getDrafts } from '@/lib/social/draftStore'

const SECRET = 'cron-secret-for-test'
const RUN_LOCK = 'social:lock:publish-run'

function req(auth?: string) {
  return new NextRequest('http://localhost:3000/api/cron/social-publish', {
    method: 'GET',
    headers: auth ? { authorization: auth } : {},
  })
}

function mk(id: string, published: Array<'threads' | 'instagram'> = []): SocialPostDraft {
  return {
    id,
    date: '2026-12-09',
    locale: 'en',
    category: 'saju',
    cardName: id,
    cardImage: '/api/social/card?x=1',
    isReversed: false,
    hook: 'h',
    variants: (['threads', 'instagram'] as const).map((p) => ({
      platform: p,
      caption: `${p} cap`,
      hashtags: [],
      ...(published.includes(p) ? { externalId: `${p}-${id}` } : {}),
    })),
    status: 'pending',
    createdAt: '',
    updatedAt: '',
  }
}

/** 기본 동작: 그 플랫폼 미발행 첫 초안을 고르고, 게시하면 기록(externalId)을 남긴다. */
function wireDefaultPublishing() {
  vi.mocked(pickNextPlatformDraft).mockImplementation(async (_date, _loc, platform) => {
    return (
      h.drafts.find((d) => !d.variants.find((v) => v.platform === platform)?.externalId) ?? null
    )
  })
  vi.mocked(publishAndRecord).mockImplementation(async (draft, platforms) => {
    const platform = platforms![0] as 'threads' | 'instagram'
    h.order.push(`${platform}:${draft.id}`)
    const v = h.drafts
      .find((d) => d.id === draft.id)!
      .variants.find((x) => x.platform === platform)!
    v.externalId = `${platform}-${draft.id}`
    return {
      draft,
      results: [{ ok: true, platform, externalId: v.externalId } as PublishResult],
    }
  })
}

describe('/api/cron/social-publish', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    // 페이싱(몫·따라잡기·회당 3·정지 포기) 시나리오는 상한 8·3 에서 핀한다 — env 오버라이드
    // 경로다. 코드 기본값(4·2) 자체는 schedule.test / slots.test 가 본다.
    process.env = {
      ...originalEnv,
      CRON_SECRET: SECRET,
      SOCIAL_THREADS_DAILY_LIMIT: '8',
      SOCIAL_IG_DAILY_LIMIT: '3',
    }
    h.drafts = Array.from({ length: 12 }, (_, i) => mk(`d${i + 1}`))
    h.order = []
    vi.mocked(cacheSetNx).mockResolvedValue(true)
    vi.mocked(autoPublishLocales).mockReturnValue(['en'])
    vi.mocked(configuredPlatforms).mockReturnValue(['threads', 'instagram'])
    vi.mocked(isPaused).mockResolvedValue({ paused: false, by: null, until: null })
    vi.mocked(readForfeit).mockResolvedValue(0)
    vi.mocked(recordForfeitUnits).mockImplementation(async (_p, _d, units) => units.length)
    vi.mocked(getDirection).mockResolvedValue(null)
    vi.mocked(runSelfLinkReply).mockResolvedValue({ status: 'disabled' })
    vi.mocked(runIgStories).mockResolvedValue({ status: 'no_slot', published: 0, frames: [] })
    wireDefaultPublishing()
  })
  afterEach(() => {
    process.env = originalEnv
    vi.useRealTimers()
  })

  it('429 when the IP limit is hit, before any work', async () => {
    vi.mocked(rateLimit).mockResolvedValueOnce({ allowed: false } as never)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(429)
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('401 without the cron secret', async () => {
    const res = await GET(req('Bearer nope'))
    expect(res.status).toBe(401)
    expect(cacheSetNx).not.toHaveBeenCalled()
  })

  it('auto publish off ⇒ no-op without taking the run lock', async () => {
    vi.mocked(autoPublishLocales).mockReturnValue([])
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(await res.json()).toEqual({ success: true, skipped: 'auto_publish_off' })
    expect(cacheSetNx).not.toHaveBeenCalled()
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('another run holds the lock ⇒ skipped, nothing published, lock not released', async () => {
    vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
    vi.mocked(cacheSetNx).mockResolvedValueOnce(false)
    const res = await POST(req(`Bearer ${SECRET}`))
    expect(await res.json()).toEqual({ success: true, date: '2026-12-09', skipped: 'locked' })
    expect(publishAndRecord).not.toHaveBeenCalled()
    expect(cacheDel).not.toHaveBeenCalled()
  })

  it('19:05 UTC: publishes only the slot share (IG 2 − 1, Threads 5 − 2), IG first, releases lock', async () => {
    vi.setSystemTime(new Date('2026-12-09T19:05:00Z'))
    h.drafts[0] = mk('p1', ['threads', 'instagram'])
    h.drafts[1] = mk('p2', ['threads'])
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.date).toBe('2026-12-09')
    expect(body.published).toBe(4)
    expect(body.outcomes).toEqual([
      expect.objectContaining({ platform: 'instagram', published: 1, due: 2 }),
      expect.objectContaining({ platform: 'threads', published: 3, due: 5 }),
    ])
    // IG 가 먼저 돈다(Threads 의 60분 교차 제외가 방금 나간 IG 를 보도록).
    expect(h.order[0].startsWith('instagram:')).toBe(true)
    expect(h.order.filter((o) => o.startsWith('threads:'))).toHaveLength(3)
    expect(cacheSetNx).toHaveBeenCalledWith(RUN_LOCK, expect.any(String), 280)
    expect(cacheDel).toHaveBeenCalledWith(RUN_LOCK)
    // 선택은 ET 하루 키 + 같은 now 로.
    const [date, locales, , now] = vi.mocked(pickNextPlatformDraft).mock.calls[0]
    expect(date).toBe('2026-12-09')
    expect(locales).toEqual(['en'])
    expect((now as Date).toISOString()).toBe('2026-12-09T19:05:00.000Z')
  })

  it('03:05 UTC uses the previous ET date and caps catch-up at 3 per platform per run', async () => {
    vi.setSystemTime(new Date('2026-12-10T03:05:00Z'))
    const res = await GET(req(`Bearer ${SECRET}`))
    const body = await res.json()
    expect(body.date).toBe('2026-12-09')
    expect(body.outcomes).toEqual([
      expect.objectContaining({ platform: 'instagram', published: 3, due: 3 }),
      expect.objectContaining({ platform: 'threads', published: 3, due: 8 }),
    ])
  })

  it('12:05 UTC: IG has no slot yet (due 0) — only Threads publishes 1', async () => {
    vi.setSystemTime(new Date('2026-12-09T12:05:00Z'))
    const body = await (await GET(req(`Bearer ${SECRET}`))).json()
    expect(body.outcomes).toEqual([
      expect.objectContaining({
        platform: 'instagram',
        published: 0,
        due: 0,
        reason: 'no_slot_yet',
      }),
      expect.objectContaining({ platform: 'threads', published: 1, due: 1 }),
    ])
    expect(h.order).toEqual(['threads:d1'])
  })

  it('already at the slot share ⇒ reason limit, no pick', async () => {
    vi.setSystemTime(new Date('2026-12-09T13:05:00Z'))
    h.drafts[0] = mk('p1', ['threads'])
    h.drafts[1] = mk('p2', ['threads'])
    vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
    const body = await (await GET(req(`Bearer ${SECRET}`))).json()
    expect(body.outcomes).toEqual([
      expect.objectContaining({ platform: 'threads', published: 0, due: 2, reason: 'limit' }),
    ])
    expect(pickNextPlatformDraft).not.toHaveBeenCalled()
  })

  it('stops a platform on its first error; the other platform still runs', async () => {
    vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
    vi.mocked(publishAndRecord).mockImplementation(async (draft, platforms) => {
      const platform = platforms![0] as 'threads' | 'instagram'
      h.order.push(`${platform}:${draft.id}`)
      if (platform === 'instagram') {
        return { draft: null, results: [{ ok: false, platform, error: 'container: 400 x' }] }
      }
      const v = h.drafts
        .find((d) => d.id === draft.id)!
        .variants.find((x) => x.platform === platform)!
      v.externalId = `t-${draft.id}`
      return { draft, results: [{ ok: true, platform, externalId: v.externalId }] }
    })
    const body = await (await GET(req(`Bearer ${SECRET}`))).json()
    expect(body.outcomes[0]).toMatchObject({
      platform: 'instagram',
      published: 0,
      error: 'container: 400 x',
    })
    expect(body.outcomes[1]).toMatchObject({ platform: 'threads', published: 3, due: 4 })
    expect(h.order.filter((o) => o.startsWith('instagram:'))).toHaveLength(1)
  })

  it('a reel that fails at 15:05 is not re-picked at 19:05 — plain image drafts go out instead', async () => {
    // 실제 선택 로직(pickNextPlatformDraft) + 실패 기록(publishError) 을 흉내 내는 publishAndRecord.
    const actual =
      await vi.importActual<typeof import('@/lib/social/schedule')>('@/lib/social/schedule')
    vi.mocked(pickNextPlatformDraft).mockImplementation(actual.pickNextPlatformDraft)
    process.env.IG_USER_ID = '1784'
    process.env.IG_ACCESS_TOKEN = 'tok'
    vi.mocked(configuredPlatforms).mockReturnValue(['instagram'])
    // 서로 다른 카피 — 같은 캡션이면 반복 방지(repeatGuard)가 두 번째를 막는다.
    const withCopy = (d: SocialPostDraft, hook: string, caption: string): SocialPostDraft => ({
      ...d,
      hook,
      variants: d.variants.map((v) => ({ ...v, caption })),
    })
    h.drafts = [
      { ...mk('reel'), videoUrl: 'https://blob/r.mp4' },
      withCopy(mk('plain1'), 'Wood day energy', 'Quiet mornings suit planning and slow starts.'),
      withCopy(mk('plain2'), 'The Star card', 'Hope returns after a long night of rain.'),
    ]
    vi.mocked(publishAndRecord).mockImplementation(async (draft, platforms) => {
      const platform = platforms![0] as 'threads' | 'instagram'
      h.order.push(`${platform}:${draft.id}`)
      const v = h.drafts
        .find((d) => d.id === draft.id)!
        .variants.find((x) => x.platform === platform)!
      if (draft.id === 'reel') {
        v.publishError = 'reel container: ERROR'
        return { draft: null, results: [{ ok: false, platform, error: v.publishError }] }
      }
      v.externalId = `${platform}-${draft.id}`
      return { draft, results: [{ ok: true, platform, externalId: v.externalId }] }
    })

    vi.setSystemTime(new Date('2026-12-09T15:05:00Z'))
    const first = await (await GET(req(`Bearer ${SECRET}`))).json()
    expect(first.outcomes[0]).toMatchObject({ platform: 'instagram', published: 0, due: 1 })
    expect(h.order).toEqual(['instagram:reel'])

    vi.setSystemTime(new Date('2026-12-09T19:05:00Z'))
    const second = await (await GET(req(`Bearer ${SECRET}`))).json()
    expect(second.outcomes[0]).toMatchObject({ platform: 'instagram', published: 2, due: 2 })
    expect(h.order).toEqual(['instagram:reel', 'instagram:plain1', 'instagram:plain2'])
  })

  it('a locked/already-published skip stops that platform for the run (no re-pick loop)', async () => {
    vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
    vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
    vi.mocked(publishAndRecord).mockResolvedValue({
      draft: null,
      results: [{ ok: false, platform: 'threads', skipped: 'locked' }],
    })
    const body = await (await GET(req(`Bearer ${SECRET}`))).json()
    expect(body.outcomes).toEqual([
      expect.objectContaining({ platform: 'threads', published: 0, reason: 'locked' }),
    ])
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('proceeds when the run lock cannot be confirmed (no Redis) and does not delete it', async () => {
    vi.setSystemTime(new Date('2026-12-09T15:05:00Z'))
    vi.mocked(cacheSetNx).mockResolvedValueOnce(null)
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(200)
    expect(publishAndRecord).toHaveBeenCalled()
    expect(cacheDel).not.toHaveBeenCalled()
  })

  it('all platforms throwing ⇒ 500, lock still released', async () => {
    vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
    vi.mocked(pickNextPlatformDraft).mockRejectedValue(new Error('redis down'))
    const res = await GET(req(`Bearer ${SECRET}`))
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.outcomes).toEqual([
      expect.objectContaining({ platform: 'instagram', error: 'publish_failed', due: 1 }),
      expect.objectContaining({ platform: 'threads', error: 'publish_failed', due: 4 }),
    ])
    expect(cacheDel).toHaveBeenCalledWith(RUN_LOCK)
  })

  describe('pause (stop switch without the LLM)', () => {
    it('a paused platform posts nothing, records the owed slots as forfeit; the other platform still runs', async () => {
      vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
      vi.mocked(isPaused).mockImplementation(async (scope) =>
        scope === 'threads'
          ? { paused: true, by: 'threads', until: '2026-12-10T13:00:00.000Z' }
          : { paused: false, by: null, until: null }
      )
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.outcomes).toEqual([
        expect.objectContaining({ platform: 'instagram', published: 1, due: 1 }),
        expect.objectContaining({
          platform: 'threads',
          published: 0,
          due: 4,
          reason: 'paused',
          by: 'threads',
          until: '2026-12-10T13:00:00.000Z',
          forfeited: 4,
        }),
      ])
      expect(h.order.some((o) => o.startsWith('threads:'))).toBe(false)
      // 정지 시작 시각을 모르면(since 없음) 오늘 0 부터: 몫 1..4
      expect(recordForfeitUnits).toHaveBeenCalledWith('threads', '2026-12-09', [1, 2, 3, 4])
    })

    it('forfeits only the slots that came due after the pause started (since)', async () => {
      // 12:05·13:05 에는 초안이 없어 밀림(none_pending). 14:50Z 에 threads 정지 → 15:05 실행.
      // due(14:50)=2, due(15:05)=3 → 정지 중에 지나간 몫은 3번 하나뿐. 밀린 1·2는 포기하지 않는다.
      vi.setSystemTime(new Date('2026-12-09T15:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
      vi.mocked(isPaused).mockResolvedValue({
        paused: true,
        by: 'threads',
        until: '2026-12-09T15:50:00.000Z',
        since: '2026-12-09T14:50:00.000Z',
      })
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.outcomes).toEqual([
        expect.objectContaining({
          platform: 'threads',
          published: 0,
          reason: 'paused',
          forfeited: 1,
        }),
      ])
      expect(recordForfeitUnits).toHaveBeenCalledWith('threads', '2026-12-09', [3])
    })

    it('a pause that started on an earlier ET day forfeits from unit 1', async () => {
      vi.setSystemTime(new Date('2026-12-09T15:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
      vi.mocked(isPaused).mockResolvedValue({
        paused: true,
        by: 'all',
        until: null,
        since: '2026-12-08T20:00:00.000Z',
      })
      await GET(req(`Bearer ${SECRET}`))
      expect(recordForfeitUnits).toHaveBeenCalledWith('threads', '2026-12-09', [1, 2, 3])
    })

    it('"all" pauses both platforms', async () => {
      vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
      vi.mocked(isPaused).mockResolvedValue({ paused: true, by: 'all', until: null })
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.published).toBe(0)
      expect(body.outcomes.map((o: { reason: string }) => o.reason)).toEqual(['paused', 'paused'])
      expect(publishAndRecord).not.toHaveBeenCalled()
      expect(pickNextPlatformDraft).not.toHaveBeenCalled()
    })

    it('unreadable pause state (Redis down) ⇒ fail closed: nothing is posted', async () => {
      vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
      vi.mocked(isPaused).mockResolvedValue({ paused: true, by: 'unknown', until: null })
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.outcomes).toEqual([
        expect.objectContaining({
          platform: 'instagram',
          published: 0,
          reason: 'paused',
          by: 'unknown',
        }),
        expect.objectContaining({
          platform: 'threads',
          published: 0,
          reason: 'paused',
          by: 'unknown',
        }),
      ])
      expect(publishAndRecord).not.toHaveBeenCalled()
      // 읽지 못해 멈춘 것은 주인의 정지가 아니다 — 밀린 몫을 포기하지 않는다.
      expect(recordForfeitUnits).not.toHaveBeenCalled()
    })

    it('an unreadable flag holds the run without forfeit; the next healthy run catches up', async () => {
      vi.setSystemTime(new Date('2026-12-09T15:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
      // 두 번째 isPaused(첫 게시 직전 재확인)만 읽기 실패.
      let calls = 0
      vi.mocked(isPaused).mockImplementation(async () => {
        calls += 1
        return calls === 2
          ? { paused: true, by: 'unknown', until: null }
          : { paused: false, by: null, until: null }
      })
      const first = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(first.outcomes).toEqual([
        expect.objectContaining({
          platform: 'threads',
          published: 0,
          reason: 'paused',
          by: 'unknown',
        }),
      ])
      expect(recordForfeitUnits).not.toHaveBeenCalled()
      const second = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(second.outcomes).toEqual([
        expect.objectContaining({ platform: 'threads', published: 3, due: 3 }),
      ])
    })

    it('no drafts at all today ⇒ reason no_drafts_today (not none_pending)', async () => {
      vi.setSystemTime(new Date('2026-12-09T15:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
      h.drafts = []
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.outcomes).toEqual([
        expect.objectContaining({ platform: 'threads', published: 0, reason: 'no_drafts_today' }),
      ])
    })

    it('forfeited slots are not caught up after resume (effectiveDue = due − forfeit)', async () => {
      vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
      // 정지 중 3개를 포기 → 17:05 의 due 4 중 1개만 나간다.
      vi.mocked(readForfeit).mockResolvedValue(3)
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.outcomes).toEqual([
        expect.objectContaining({ platform: 'threads', published: 1, due: 4, forfeited: 3 }),
      ])
      expect(readForfeit).toHaveBeenCalledWith('threads', '2026-12-09')
      expect(h.order).toEqual(['threads:d1'])
    })

    it('all of the due share forfeited ⇒ reason forfeited, no pick', async () => {
      vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
      vi.mocked(readForfeit).mockResolvedValue(4)
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.outcomes).toEqual([
        expect.objectContaining({ platform: 'threads', published: 0, due: 4, reason: 'forfeited' }),
      ])
      expect(pickNextPlatformDraft).not.toHaveBeenCalled()
    })

    it('a pause set between two posts stops the next post in the same run', async () => {
      vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
      let calls = 0
      vi.mocked(isPaused).mockImplementation(async () => {
        calls += 1
        // 1: 배치 시작, 2: 첫 게시 직전 → 통과. 3: 두 번째 게시 직전 → 정지.
        return calls >= 3
          ? { paused: true, by: 'all', until: null }
          : { paused: false, by: null, until: null }
      })
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(body.outcomes).toEqual([
        expect.objectContaining({ platform: 'threads', published: 1, reason: 'paused', by: 'all' }),
      ])
      expect(h.order).toEqual(['threads:d1'])
      // 이미 1개 나갔으니 남은 몫(4 − 1 = 3)만 포기한다.
      expect(recordForfeitUnits).toHaveBeenCalledWith('threads', '2026-12-09', [1, 2, 3])
    })

    it('a forfeit write failure still reports paused and posts nothing', async () => {
      vi.setSystemTime(new Date('2026-12-09T17:05:00Z'))
      vi.mocked(isPaused).mockResolvedValue({ paused: true, by: 'threads', until: null })
      vi.mocked(recordForfeitUnits).mockRejectedValue(new Error('redis down'))
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(200)
      expect(publishAndRecord).not.toHaveBeenCalled()
    })
  })

  describe('self-link reply (first Threads post of the day)', () => {
    it('runs once after the platform batches when Threads is a target; result in the body', async () => {
      vi.setSystemTime(new Date('2026-12-09T12:05:00Z'))
      vi.mocked(runSelfLinkReply).mockImplementation(async () => {
        // 플랫폼 배치가 끝난 뒤에 불린다 — 방금 나간 Threads 글이 이미 기록돼 있다.
        expect(h.order.some((o) => o.startsWith('threads:'))).toBe(true)
        return { status: 'posted', postId: 'threads-d1', replyId: 'R1', category: 'saju' }
      })
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(runSelfLinkReply).toHaveBeenCalledTimes(1)
      expect(runSelfLinkReply).toHaveBeenCalledWith({ date: '2026-12-09', getDrafts })
      expect(body.selfLink).toEqual({
        status: 'posted',
        postId: 'threads-d1',
        replyId: 'R1',
        category: 'saju',
      })
      expect(body.success).toBe(true)
    })

    it('Instagram-only setup ⇒ never runs', async () => {
      vi.setSystemTime(new Date('2026-12-09T15:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['instagram'])
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(runSelfLinkReply).not.toHaveBeenCalled()
      expect(body.selfLink).toBeUndefined()
    })

    it('auto publish off or run locked ⇒ never runs', async () => {
      vi.mocked(autoPublishLocales).mockReturnValue([])
      await GET(req(`Bearer ${SECRET}`))
      vi.mocked(autoPublishLocales).mockReturnValue(['en'])
      vi.mocked(cacheSetNx).mockResolvedValueOnce(false)
      await GET(req(`Bearer ${SECRET}`))
      expect(runSelfLinkReply).not.toHaveBeenCalled()
    })

    it('a failed self-link does not change the publish result', async () => {
      vi.setSystemTime(new Date('2026-12-09T12:05:00Z'))
      vi.mocked(runSelfLinkReply).mockResolvedValue({ status: 'failed', detail: 'http_400' })
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.published).toBe(1)
    })

    it('all platforms throwing ⇒ 500 and no self-link attempt', async () => {
      vi.setSystemTime(new Date('2026-12-09T19:05:00Z'))
      vi.mocked(publishAndRecord).mockRejectedValue(new Error('boom'))
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(500)
      expect(runSelfLinkReply).not.toHaveBeenCalled()
    })
  })

  describe('IG stories (own slots, after the feed batches)', () => {
    it('runs after the feed batches with the ET date and a deadline; result in the body', async () => {
      vi.setSystemTime(new Date('2026-12-09T13:05:00Z'))
      vi.mocked(runIgStories).mockImplementation(async (opts) => {
        // 피드 배치가 끝난 뒤에 불린다.
        expect(h.order.length).toBeGreaterThan(0)
        expect(opts.date).toBe('2026-12-09')
        expect(opts.now.toISOString()).toBe('2026-12-09T13:05:00.000Z')
        expect(opts.deadlineMs).toBeGreaterThan(Date.now())
        return {
          status: 'ran',
          published: 1,
          frames: [{ frame: 'morning', result: 'published', id: 'S1' }],
        }
      })
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(runIgStories).toHaveBeenCalledTimes(1)
      expect(body.stories).toEqual({
        status: 'ran',
        published: 1,
        frames: [{ frame: 'morning', result: 'published', id: 'S1' }],
      })
      // 스토리는 피드 게시 수에 들어가지 않는다.
      expect(body.published).toBe(h.order.length)
    })

    it('03:05 UTC passes the previous ET date (evening tarot slot)', async () => {
      vi.setSystemTime(new Date('2026-12-10T03:05:00Z'))
      await GET(req(`Bearer ${SECRET}`))
      expect(vi.mocked(runIgStories).mock.calls[0][0].date).toBe('2026-12-09')
    })

    it('Threads-only setup ⇒ never runs', async () => {
      vi.setSystemTime(new Date('2026-12-09T13:05:00Z'))
      vi.mocked(configuredPlatforms).mockReturnValue(['threads'])
      const body = await (await GET(req(`Bearer ${SECRET}`))).json()
      expect(runIgStories).not.toHaveBeenCalled()
      expect(body.stories).toBeUndefined()
    })

    it('auto publish off or run locked ⇒ never runs', async () => {
      vi.mocked(autoPublishLocales).mockReturnValue([])
      await GET(req(`Bearer ${SECRET}`))
      vi.mocked(autoPublishLocales).mockReturnValue(['en'])
      vi.mocked(cacheSetNx).mockResolvedValueOnce(false)
      await GET(req(`Bearer ${SECRET}`))
      expect(runIgStories).not.toHaveBeenCalled()
    })

    it('a failed story does not change the feed result or status code', async () => {
      vi.setSystemTime(new Date('2026-12-09T19:05:00Z'))
      const baseline = await (await GET(req(`Bearer ${SECRET}`))).json()
      h.drafts = Array.from({ length: 12 }, (_, i) => mk(`d${i + 1}`))
      h.order = []
      vi.mocked(runIgStories).mockResolvedValue({
        status: 'ran',
        published: 0,
        frames: [{ frame: 'newpost', result: 'failed', code: 'container_400_m10' }],
      })
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.published).toBe(baseline.published)
      expect(body.outcomes).toEqual(baseline.outcomes)
    })

    it('feed all-throwing ⇒ still 500, stories still get their slot', async () => {
      vi.setSystemTime(new Date('2026-12-09T19:05:00Z'))
      vi.mocked(publishAndRecord).mockRejectedValue(new Error('boom'))
      const res = await GET(req(`Bearer ${SECRET}`))
      expect(res.status).toBe(500)
      expect(runIgStories).toHaveBeenCalledTimes(1)
      expect((await res.json()).stories).toEqual({ status: 'no_slot', published: 0, frames: [] })
      expect(cacheDel).toHaveBeenCalledWith(RUN_LOCK)
    })
  })

  describe('direction focus', () => {
    it('passes the focus categories of the active direction to the picker', async () => {
      vi.setSystemTime(new Date('2026-12-09T12:05:00Z'))
      vi.mocked(getDirection).mockResolvedValue({
        text: 'love focus',
        focusCategories: ['compatibility', 'tarot'],
      } as never)
      await GET(req(`Bearer ${SECRET}`))
      const call = vi.mocked(pickNextPlatformDraft).mock.calls[0]
      expect(call[4]).toEqual(['compatibility', 'tarot'])
    })

    it('no direction ⇒ empty focus (existing order)', async () => {
      vi.setSystemTime(new Date('2026-12-09T12:05:00Z'))
      await GET(req(`Bearer ${SECRET}`))
      expect(vi.mocked(pickNextPlatformDraft).mock.calls[0][4]).toEqual([])
    })
  })
})
