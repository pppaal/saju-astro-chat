/**
 * /api/admin/social/insights GET — 어드민 전용(가드), 저장값 읽기만(Meta·Claude 호출 없음):
 * 요약 + 최근 7일 게시물 표(공유율 순, 최대 20행) + Threads 계정 스냅샷 + 주간 브리핑.
 * 브리핑·스냅샷이 실패해도 요약은 200 으로 간다.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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
vi.mock('@/lib/social/draftStore', () => ({
  listDraftDatesOrNull: vi.fn(async () => []),
  getDraftsOrNull: vi.fn(async () => []),
}))
vi.mock('@/lib/social/threadsAccount', () => ({
  readThreadsAccountSnapshots: vi.fn(async () => []),
}))
vi.mock('@/lib/social/weeklyBrief', () => ({
  BRIEF_DAYS: 7,
  buildWeeklyBrief: vi.fn(),
}))
vi.mock('@/lib/social/llm', () => ({ callSocialClaudeJson: vi.fn() }))
// 셀프 링크 비교(selfLink)는 selfLink.test.ts 가 인메모리 Redis 로 본다 — 여기선 덤 실패만.
vi.mock('@/lib/social/selfLinkReply', () => ({ buildSelfLinkView: vi.fn(async () => null) }))

import { GET } from '@/app/api/admin/social/insights/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { getDraftsOrNull, listDraftDatesOrNull } from '@/lib/social/draftStore'
import { readThreadsAccountSnapshots } from '@/lib/social/threadsAccount'
import { buildWeeklyBrief } from '@/lib/social/weeklyBrief'
import { callSocialClaudeJson } from '@/lib/social/llm'
import { buildSelfLinkView } from '@/lib/social/selfLinkReply'
import { recentSocialDayKeys } from '@/lib/social/dayKey'
import type { SocialPostDraft } from '@/lib/social/types'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const originalEnv = process.env
let fetchSpy: ReturnType<typeof vi.spyOn>

function req(): NextRequest {
  return new NextRequest(new URL('http://localhost:3000/api/admin/social/insights'), {
    method: 'GET',
  })
}

function igDraft(id: string, date: string, reach: number, shares: number): SocialPostDraft {
  return {
    id,
    date,
    locale: 'en',
    category: 'tarot',
    cardName: id,
    cardImage: '/c.png',
    isReversed: false,
    hook: `hook ${id}`,
    variants: [
      {
        platform: 'instagram',
        caption: 'c',
        hashtags: [],
        externalId: `ig-${id}`,
        mediaKind: 'image',
        metrics: {
          views: 1000,
          likes: 10,
          replies: 0,
          reposts: shares,
          quotes: 0,
          reach,
          saves: 2,
          fetchedAt: new Date().toISOString(),
        },
      },
    ],
    status: 'published',
    createdAt: 'x',
    updatedAt: 'x',
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env = { ...originalEnv }
  vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
  vi.mocked(buildWeeklyBrief).mockResolvedValue({ linesKo: ['이번 주'] } as never)
  vi.mocked(listDraftDatesOrNull).mockResolvedValue([])
  vi.mocked(getDraftsOrNull).mockResolvedValue([])
  vi.mocked(readThreadsAccountSnapshots).mockResolvedValue([])
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no network in this test'))
})
afterEach(() => {
  process.env = originalEnv
  fetchSpy.mockRestore()
})

describe('GET /api/admin/social/insights', () => {
  it('non-admins are refused before any read', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    const res = await GET(req(), {} as never)
    expect(res.status).toBeGreaterThanOrEqual(401)
    expect(res.status).toBeLessThan(500)
    expect(listDraftDatesOrNull).not.toHaveBeenCalled()
  })

  it('returns summary, recent posts by share rate, account snapshots and the brief', async () => {
    const [today, yesterday] = recentSocialDayKeys(2)
    vi.mocked(listDraftDatesOrNull).mockResolvedValue([today, yesterday, '2020-01-01'])
    vi.mocked(getDraftsOrNull).mockImplementation(async (date: string) =>
      date === today
        ? [igDraft('a', today, 500, 2), igDraft('b', today, 400, 8)]
        : date === yesterday
          ? [igDraft('c', yesterday, 50, 9)]
          : [igDraft('old', date, 900, 90)]
    )
    vi.mocked(readThreadsAccountSnapshots).mockResolvedValue([
      { date: today, fetchedAt: 'x', followers: 10, clicks: 3, clicksByLink: [] },
    ])
    const res = await GET(req(), {} as never)
    expect(res.status).toBe(200)
    const body = await res.json()
    const data = body.data ?? body
    expect(data.summary).toMatchObject({ publishedPosts: 4, totalReach: 1850, totalSaves: 8 })
    // 7일 밖의 글은 표에 없다; 비율 순(b 20 > a 4), 도달 미달(c)은 뒤로
    expect(data.recentPosts.map((r: { draftId: string }) => r.draftId)).toEqual(['b', 'a', 'c'])
    expect(data.recentPosts[0]).toMatchObject({ reach: 400, sharesPer1k: 20, saves: 2 })
    expect(data.threadsAccount).toHaveLength(1)
    expect(data.brief).toEqual({ linesKo: ['이번 주'] })
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(callSocialClaudeJson).not.toHaveBeenCalled()
  })

  it('a list of days or a single day that could not be read is an error, not zeros', async () => {
    const [today, yesterday] = recentSocialDayKeys(2)
    const refused = async () => {
      const res = await GET(req(), {} as never)
      expect(res.status).toBe(503)
      expect((await res.json()).error.message).toBe('insights_load_failed')
    }
    vi.mocked(listDraftDatesOrNull).mockResolvedValue(null)
    await refused()
    vi.mocked(listDraftDatesOrNull).mockResolvedValue([today, yesterday])
    vi.mocked(getDraftsOrNull).mockImplementation(async (date: string) =>
      date === today ? [igDraft('a', today, 500, 2)] : null
    )
    await refused()
  })

  it('a failing brief, snapshot or self-link read still returns the summary', async () => {
    vi.mocked(buildWeeklyBrief).mockRejectedValueOnce(new Error('redis down'))
    vi.mocked(readThreadsAccountSnapshots).mockRejectedValueOnce(new Error('redis down'))
    vi.mocked(buildSelfLinkView).mockRejectedValueOnce(new Error('redis down'))
    const res = await GET(req(), {} as never)
    expect(res.status).toBe(200)
    const body = await res.json()
    const data = body.data ?? body
    expect(data.brief).toBeNull()
    expect(data.threadsAccount).toEqual([])
    expect(data.selfLink).toBeNull()
    expect(data.summary.publishedPosts).toBe(0)
  })
})
