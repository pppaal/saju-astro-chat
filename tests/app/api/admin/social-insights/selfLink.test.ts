/**
 * GET /api/admin/social/insights — 요약 + 셀프 링크 댓글 비교(selfLink).
 * 진짜 미들웨어 + 진짜 selfLinkReply 를 인메모리 Redis 위에서. 외부 호출 없음.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import type { FakeRedis } from '../../../../lib/social/agent/fakeRedis'
import type { SocialPostDraft } from '@/lib/social/types'

const h = vi.hoisted(() => ({
  ref: null as null | { up: boolean },
  drafts: new Map<string, unknown[]>(),
}))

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
vi.mock('@/lib/cache/redis-cache', async () => {
  const m = await import('../../../../lib/social/agent/fakeRedis')
  const f = m.newFakeRedis()
  h.ref = f
  return m.createFakeRedisModule(f)
})
vi.mock('@/lib/social/draftStore', () => ({
  listDraftDatesOrNull: vi.fn(async () => [...h.drafts.keys()]),
  getDraftsOrNull: vi.fn(async (d: string) => h.drafts.get(d) ?? []),
}))
vi.mock('@/lib/social/insights', () => ({
  insightsConfigured: vi.fn(() => true),
  refreshMetricsForDate: vi.fn(),
  summarizeDrafts: vi.fn(() => ({ totalPosts: 0 })),
}))
// 같은 GET 이 돌려주는 브리핑·계정 스냅샷(C) — 이 파일은 selfLink 만 본다.
vi.mock('@/lib/social/threadsAccount', () => ({
  readThreadsAccountSnapshots: vi.fn(async () => []),
}))
vi.mock('@/lib/social/weeklyBrief', () => ({
  BRIEF_DAYS: 7,
  buildWeeklyBrief: vi.fn(async () => null),
}))

import { GET } from '@/app/api/admin/social/insights/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { selfLinkRecordKey } from '@/lib/social/selfLinkReply'

const R = () => h.ref as unknown as FakeRedis
const originalEnv = process.env

function day(date: string, postId: string, views: number): SocialPostDraft {
  return {
    id: `d-${date}`,
    date,
    locale: 'en',
    category: 'tarot',
    cardName: 'x',
    cardImage: '/x.png',
    isReversed: false,
    hook: 'h',
    variants: [
      {
        platform: 'threads',
        caption: 'c',
        hashtags: [],
        externalId: postId,
        publishedAt: `${date}T13:05:00Z`,
        metrics: { views, likes: 1, replies: 0 } as never,
      },
    ],
    status: 'published',
    createdAt: '',
    updatedAt: '',
  }
}

beforeEach(() => {
  R().up = true
  R().store.clear()
  vi.clearAllMocks()
  process.env = { ...originalEnv }
  delete process.env.SOCIAL_SELF_LINK_REPLY
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: 'a', email: 'admin@example.com' },
    expires: '2099-12-31',
  } as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
  h.drafts.clear()
  h.drafts.set('2026-12-08', [day('2026-12-08', 'A', 300)])
  h.drafts.set('2026-12-07', [day('2026-12-07', 'B', 100)])
})
afterEach(() => {
  process.env = originalEnv
})

describe('GET /api/admin/social/insights — selfLink', () => {
  it('returns the self-link comparison next to the summary', async () => {
    R().store.set(selfLinkRecordKey('2026-12-08'), {
      date: '2026-12-08',
      postId: 'A',
      replyId: 'R',
      draftId: 'd',
      category: 'tarot',
      url: 'u',
      at: '2026-12-08T13:10:00Z',
    })
    const res = await GET(new NextRequest('http://localhost:3000/api/admin/social/insights'))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.summary).toEqual({ totalPosts: 0 })
    expect(data.selfLink.enabled).toBe(true)
    expect(data.selfLink.withLink).toMatchObject({ days: 1, medianViews: 300 })
    expect(data.selfLink.withoutLink).toMatchObject({ days: 1, medianViews: 100 })
  })

  it('Redis down ⇒ still 200 with an empty comparison', async () => {
    R().up = false
    const res = await GET(new NextRequest('http://localhost:3000/api/admin/social/insights'))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.selfLink.withLink.days).toBe(0)
  })

  it('non-admin ⇒ 403', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    const res = await GET(new NextRequest('http://localhost:3000/api/admin/social/insights'))
    expect(res.status).toBe(403)
  })
})
