/**
 * /api/admin/social/drafts — 어드민이 글을 고쳐 저장할 때와 목록을 열 때.
 *
 *   - 저장은 글(캡션·해시태그·대본)만 바꾼다. "결과를 모름, 다시 올리지 말 것" 표시와 이미
 *     가져온 도달·저장·링크 탭은 화면이 무엇을 보내든 그대로 남는다 — 두 번 올라가지 않게.
 *   - 저장소에 쓰지 못했으면 성공이라고 답하지 않는다. 읽지 못했으면 빈 목록이라고 답하지 않는다.
 *
 * 초안 저장소·발행 선택(pickNextPlatformDraft)은 진짜 코드, Redis 만 메모리로 바꾼다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import type { SocialPostDraft } from '@/lib/social/types'

const redis = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  configured: true,
  readFails: false,
  writeFails: false,
}))

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, remaining: 9, reset: 0, limit: 10 })),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn(async () => true) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/cache/redis-cache', () => {
  /** 인스턴스 안 복사본(L1) — 실제 cacheSet 처럼 Redis 쓰기가 실패해도 채워진다. */
  const l1 = new Map<string, unknown>()
  const copy = (v: unknown) => (v === undefined ? null : structuredClone(v))
  const up = () => redis.configured && !redis.readFails
  return {
    cacheGet: vi.fn(async (k: string) => copy(l1.get(k) ?? (up() ? redis.store.get(k) : null))),
    cacheSet: vi.fn(async (k: string, v: unknown) => {
      l1.set(k, copy(v))
      if (!redis.configured || redis.writeFails) return false
      redis.store.set(k, copy(v))
      return true
    }),
    cacheSetNx: vi.fn(async (k: string, v: unknown) => {
      if (!redis.configured) return null
      if (redis.store.has(k)) return false
      redis.store.set(k, v)
      return true
    }),
    cacheDel: vi.fn(async (k: string) => l1.delete(k) || redis.store.delete(k)),
    cacheGetManyResult: vi.fn(async (keys: string[]) => {
      if (!redis.configured) return { hit: false, data: null }
      if (redis.readFails) return { hit: false, data: null, error: new Error('down') }
      return { hit: true, data: keys.map((k) => copy(redis.store.get(k))) }
    }),
    __clear: () => l1.clear(),
  }
})

import { PATCH } from '@/app/api/admin/social/drafts/[id]/route'
import { GET } from '@/app/api/admin/social/drafts/route'
import { getServerSession } from '@/lib/auth/session'
import { pickNextPlatformDraft } from '@/lib/social/schedule'
import * as cache from '@/lib/cache/redis-cache'

const DATE = '2026-12-22'
const KEY = `social:drafts:${DATE}`
const stored = () => (redis.store.get(KEY) as SocialPostDraft[])[0]
const variant = (d: SocialPostDraft, platform: string) =>
  d.variants.find((v) => v.platform === platform)!

/** 인스타는 결과를 모르고(올라갔을 수 있음), 쓰레드는 올라가 숫자까지 가져온 글. */
function draft(): SocialPostDraft {
  return {
    id: 'd1',
    date: DATE,
    locale: 'en',
    category: 'saju',
    cardName: 'Water day',
    cardImage: '/api/social/card?x=1',
    isReversed: false,
    hook: 'A slow start is still a start',
    status: 'approved',
    createdAt: `${DATE}T08:35:00.000Z`,
    updatedAt: `${DATE}T14:06:00.000Z`,
    variants: [
      {
        platform: 'instagram',
        caption: 'Old Instagram words',
        hashtags: ['#fourpillars'],
        publishError: 'http_500',
        publishUncertain: true,
      },
      {
        platform: 'threads',
        caption: 'Old Threads words',
        hashtags: [],
        externalId: 'th_1',
        publishedUrl: 'https://threads.example/1',
        publishedAt: `${DATE}T14:05:00.000Z`,
        mediaKind: 'image',
        metrics: {
          views: 120,
          likes: 9,
          replies: 1,
          reposts: 2,
          quotes: 0,
          fetchedAt: `${DATE}T22:30:00.000Z`,
          reach: 95,
          saves: 7,
          profileLinkTaps: 3,
          metricSet: 'full',
        },
      },
    ],
  } as SocialPostDraft
}

const patch = (body: object, id = 'd1') =>
  PATCH(
    new NextRequest(`http://localhost/api/admin/social/drafts/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ date: DATE, ...body }),
    }),
    { params: Promise.resolve({ id }) }
  )
const list = () => GET(new NextRequest(`http://localhost/api/admin/social/drafts?date=${DATE}`))

/** 화면이 보내는 모양 — 열었을 때 받은 글 전체에서 한 곳만 고친 것. */
const edited = () => {
  const variants = draft().variants
  variants[0].caption = 'New Instagram words'
  return variants
}

beforeEach(() => {
  redis.store.clear()
  ;(cache as unknown as { __clear: () => void }).__clear()
  Object.assign(redis, { configured: true, readFails: false, writeFails: false })
  vi.stubEnv('ADMIN_EMAILS', 'admin@example.test')
  vi.stubEnv('SOCIAL_REPEAT_GUARD', 'off')
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: 'admin-1', email: 'admin@example.test' },
    expires: '2099-12-31',
  } as never)
  redis.store.set(KEY, [draft()])
})
afterEach(() => vi.unstubAllEnvs())

describe('saving an edit', () => {
  it('changes the words and keeps "result unknown, do not try again"', async () => {
    const res = await patch({ variants: edited() })
    expect(res.status).toBe(200)
    const ig = variant(stored(), 'instagram')
    expect(ig.caption).toBe('New Instagram words')
    expect(ig).toMatchObject({ publishUncertain: true, publishError: 'http_500' })
    // 응답(화면이 그대로 보여 주는 값)도 같은 글이다.
    expect((await res.json()).data.draft).toEqual(stored())
  })

  it('so the automatic poster still does not take it and nothing goes out twice', async () => {
    const pick = () =>
      pickNextPlatformDraft(DATE, ['en'], 'instagram', new Date(`${DATE}T18:05:00Z`))
    expect(await pick()).toBeNull()
    await patch({ variants: edited() })
    expect(await pick()).toBeNull()
  })

  it('keeps reach, saves and link taps that were already fetched', async () => {
    await patch({ variants: edited() })
    expect(variant(stored(), 'threads')).toEqual(variant(draft(), 'threads'))
  })

  it('an old screen cannot bring back old records', async () => {
    // 화면을 연 뒤 인스타가 다시 시도돼 성공했고, 숫자도 새로 왔다.
    const now = draft()
    now.status = 'published'
    now.variants[0] = {
      platform: 'instagram',
      caption: 'Old Instagram words',
      hashtags: ['#fourpillars'],
      externalId: 'ig_9',
      publishedAt: `${DATE}T16:05:00.000Z`,
      mediaKind: 'carousel',
    }
    now.variants[1].metrics!.views = 300
    redis.store.set(KEY, [now])
    await patch({ variants: edited() })
    expect(variant(stored(), 'instagram')).toEqual({
      ...now.variants[0],
      caption: 'New Instagram words',
    })
    expect(variant(stored(), 'threads').metrics!.views).toBe(300)
  })

  it('approve, reject and mark as posted touch nothing else', async () => {
    for (const status of ['approved', 'rejected', 'published'] as const) {
      const res = await patch({ status })
      expect((await res.json()).data.draft.status).toBe(status)
      expect(stored().variants).toEqual(draft().variants)
    }
  })
})

describe('when storage fails', () => {
  it('a failed write is an error, never a success', async () => {
    redis.writeFails = true
    for (const body of [{ variants: edited() }, { status: 'rejected' }]) {
      const res = await patch(body)
      expect(res.status).toBe(503)
      const json = await res.json()
      expect(json.success).toBe(false)
      expect(json.error.message).toBe('draft_save_failed')
    }
    expect(stored()).toEqual(draft())
  })

  it('an unreadable day is an error, not an empty day', async () => {
    redis.readFails = true
    const res = await list()
    expect(res.status).toBe(503)
    expect((await res.json()).error.message).toBe('drafts_load_failed')
    expect((await patch({ status: 'approved' })).status).toBe(503)
  })

  it('a day without posts is an empty list, a missing post is "not found"', async () => {
    redis.store.set(KEY, [])
    expect((await (await list()).json()).data.drafts).toEqual([])
    const res = await patch({ status: 'approved' }, 'gone')
    expect(res.status).toBe(404)
    expect((await res.json()).error.message).toBe('draft_not_found')
  })

  it('without Redis (local work) saving still works in this process', async () => {
    redis.configured = false
    await cache.cacheSet(KEY, [draft()])
    const res = await patch({ status: 'rejected' })
    expect(res.status).toBe(200)
    expect((await (await list()).json()).data.drafts[0].status).toBe('rejected')
  })
})
