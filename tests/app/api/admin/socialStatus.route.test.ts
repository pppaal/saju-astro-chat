/**
 * GET /api/admin/social/status — 어드민 가드, 응답 모양, 구획별 실패 격리, 비밀값 비노출.
 * 상태 조립(src/lib/social/status.ts)은 실제 코드, 그 아래 저장소·예산·답글·학습·비주얼은 mock.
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
vi.mock('@/lib/social/draftStore', () => ({ getDrafts: vi.fn() }))
vi.mock('@/lib/social/publish/marker', () => ({
  markerMapKey: (id: string, p: string) => `${id}:${p}`,
  readPublishMarkers: vi.fn(async () => new Map()),
}))
vi.mock('@/lib/social/spend', () => ({
  SOCIAL_SPEND_KINDS: ['draft', 'judge', 'reply', 'learn', 'visual'],
  getSocialBudget: vi.fn(),
  socialBudgetUsd: vi.fn(() => 200),
  socialMonthKey: vi.fn(() => '2026-12'),
}))
vi.mock('@/lib/social/replies', () => ({
  autoReplyEnabled: vi.fn(() => true),
  replyDailyLimit: vi.fn((mode: string) => (mode === 'off' ? 0 : mode === 'lean' ? 10 : 40)),
  getReplyStats: vi.fn(),
  listFlaggedComments: vi.fn(),
}))
vi.mock('@/lib/social/learn', () => ({
  getPlaybook: vi.fn(),
  learningEnabled: vi.fn(() => true),
}))
vi.mock('@/lib/social/visuals', () => ({
  carouselsPerDay: vi.fn(() => 1),
  kineticReelsPerDay: vi.fn(() => 1),
}))

import { GET } from '@/app/api/admin/social/status/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { getDrafts } from '@/lib/social/draftStore'
import { getSocialBudget } from '@/lib/social/spend'
import { getReplyStats, listFlaggedComments } from '@/lib/social/replies'
import { getPlaybook } from '@/lib/social/learn'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

const BUDGET = {
  month: '2026-12',
  spentUsd: 41.25,
  budgetUsd: 200,
  mode: 'full',
  todaySpentUsd: 3.1,
  paceUsd: 200 / 31,
  byKind: { draft: 30, judge: 8, reply: 3, learn: 0.25, visual: 0 },
  ledger: 'redis',
  reason: 'ok',
}

function d(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    date: '2026-12-09',
    locale: 'en',
    category: 'saju',
    cardName: 'c',
    cardImage: '/x',
    isReversed: false,
    hook: 'h',
    variants: [],
    status: 'pending',
    createdAt: 'x',
    updatedAt: 'x',
    ...extra,
  }
}

const DRAFTS = [
  d('a1', {
    angle: 'A',
    variants: [{ platform: 'threads', caption: 'c', hashtags: [], externalId: 't1' }],
  }),
  d('b1', {
    angle: 'B',
    slideImageUrls: ['/api/social/card?s=slide&i=1', '/api/social/card?s=slide&i=2'],
    variants: [{ platform: 'instagram', caption: 'c', hashtags: [], externalId: 'i1' }],
  }),
  d('a2', { videoUrl: 'https://blob/x.mp4', videoKind: 'kinetic' }),
  d('b2', { angle: 'B', videoUrl: 'https://blob/y.mp4' }), // 구버전 릴스 = 켄번즈
  d('a3', { copySource: 'template' }),
]

const FLAGGED = Array.from({ length: 25 }, (_, i) => ({
  platform: 'threads',
  commentId: `c${i}`,
  postExternalId: 't1',
  category: 'health',
  excerpt: 'my [date] reading?',
  at: `2026-12-09T1${i % 10}:00:00Z`,
}))

function get() {
  return new NextRequest(new URL('http://localhost:3000/api/admin/social/status'), {
    method: 'GET',
  })
}

describe('GET /api/admin/social/status', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T18:30:00Z')) // 13:30 ET
    process.env = { ...originalEnv }
    delete process.env.SOCIAL_THREADS_DAILY_LIMIT
    delete process.env.SOCIAL_IG_DAILY_LIMIT
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true as never)
    vi.mocked(getSocialBudget).mockResolvedValue(BUDGET as never)
    vi.mocked(getDrafts).mockResolvedValue(DRAFTS as never)
    vi.mocked(getReplyStats).mockResolvedValue({
      dayKey: '2026-12-09',
      replied: 7,
      skipped: 3,
      flaggedSensitive: 1,
      llmCalls: 9,
    })
    vi.mocked(listFlaggedComments).mockResolvedValue(FLAGGED as never)
    vi.mocked(getPlaybook).mockResolvedValue({
      generatedAt: '2026-12-07T10:20:00.000Z',
      basedOnPosts: 42,
      windowDays: 14,
      bullets: [
        {
          kind: 'do',
          text: 'Lead with the card.',
          evidence: [{ postId: 't0', metric: 'views', value: 9 }],
        },
        {
          kind: 'avoid',
          text: 'Long intros.',
          evidence: [{ postId: 't0', metric: 'replies', value: 1 }],
        },
      ],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    process.env = originalEnv
  })

  it('rejects non-admins before reading anything', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    const res = await GET(get())
    expect(res.status).toBeGreaterThanOrEqual(401)
    expect(res.status).toBeLessThan(404)
    expect(getSocialBudget).not.toHaveBeenCalled()
    expect(getDrafts).not.toHaveBeenCalled()
  })

  it('returns the full status shape for the ET social day', async () => {
    const res = await GET(get())
    expect(res.status).toBe(200)
    const { status } = (await res.json()).data
    expect(status.dayKey).toBe('2026-12-09')
    expect(getDrafts).toHaveBeenCalledWith('2026-12-09')
    expect(status.budget).toEqual(BUDGET)
    expect(status.replies).toEqual({
      dayKey: '2026-12-09',
      replied: 7,
      skipped: 3,
      flaggedSensitive: 1,
      llmCalls: 9,
      enabled: true,
      dailyLimit: 40,
    })
    expect(listFlaggedComments).toHaveBeenCalledWith(20)
    expect(status.flagged).toHaveLength(20)
    expect(status.visuals).toEqual({
      carouselsToday: 1,
      kineticReelsToday: 1,
      kenBurnsReelsToday: 1,
      carouselsPerDay: 1,
      kineticReelsPerDay: 1,
    })
    expect(status.drafts).toEqual({ total: 5, byAngle: { A: 3, B: 2 }, template: 1 })
    expect(status.playbook).toEqual({
      enabled: true,
      generatedAt: '2026-12-07T10:20:00.000Z',
      bullets: 2,
      basedOnPosts: 42,
      items: [
        { kind: 'do', text: 'Lead with the card.' },
        { kind: 'avoid', text: 'Long intros.' },
      ],
    })
    // 18:30 UTC: Threads 슬롯 12·13·15·17 지남(4/9) → ceil(8·4/9)=4, IG 15·17 지남(2/3) → 2
    expect(status.schedule).toEqual({
      threadsLimit: 8,
      igLimit: 3,
      threadsDue: 4,
      igDue: 2,
      threadsPublished: 1,
      igPublished: 1,
    })
  })

  it('isolates a failing section instead of failing the whole panel', async () => {
    vi.mocked(getReplyStats).mockRejectedValue(new Error('redis down'))
    vi.mocked(getSocialBudget).mockRejectedValue(new Error('redis down'))
    const res = await GET(get())
    expect(res.status).toBe(200)
    const { status } = (await res.json()).data
    expect(status.replies).toMatchObject({ replied: 0, skipped: 0, llmCalls: 0, enabled: true })
    expect(status.budget).toMatchObject({
      mode: 'off',
      reason: 'status_unavailable',
      budgetUsd: 200,
    })
    expect(status.replies.dailyLimit).toBe(0) // 예산을 모르면 off 로 본다
  })

  it('never echoes secrets or env values', async () => {
    const secrets = {
      ANTHROPIC_API_KEY: 'sk-ant-SECRET-111',
      THREADS_ACCESS_TOKEN: 'th-SECRET-222',
      IG_ACCESS_TOKEN: 'ig-SECRET-333',
      CRON_SECRET: 'cron-SECRET-444',
      BLOB_READ_WRITE_TOKEN: 'blob-SECRET-555',
      REPLICATE_API_TOKEN: 'rep-SECRET-666',
    }
    Object.assign(process.env, secrets)
    const res = await GET(get())
    const body = await res.text()
    for (const v of Object.values(secrets)) expect(body).not.toContain(v)
    expect(body).not.toMatch(/SECRET/)
  })
})
