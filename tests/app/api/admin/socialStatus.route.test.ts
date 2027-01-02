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
// 정지·방향은 실제 pause.ts / direction.ts 가 mget 으로 읽는다 — 키별 값만 바꾼다.
const redis = vi.hoisted(() => ({ store: new Map<string, unknown>(), readable: true }))
vi.mock('@/lib/cache/redis-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/cache/redis-cache')>()),
  cacheGetManyResult: vi.fn(async (keys: string[]) =>
    redis.readable
      ? { hit: true, data: keys.map((k) => redis.store.get(k) ?? null) }
      : { hit: false, data: null }
  ),
}))
vi.mock('@/lib/social/spend', () => ({
  SOCIAL_SPEND_KINDS: ['draft', 'judge', 'safety', 'reply', 'learn', 'visual', 'look', 'agent'],
  getSocialBudget: vi.fn(),
  getSocialBoost: vi.fn(),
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
import { getSocialBoost, getSocialBudget } from '@/lib/social/spend'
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
  byKind: { draft: 30, judge: 8, reply: 3, learn: 0.25, visual: 0, agent: 1.5 },
  ledger: 'redis',
  reason: 'ok',
  agent: {
    todayUsd: 0.4,
    dailyCapUsd: 3,
    monthUsd: 1.5,
    monthlyCapUsd: 40,
    allowed: true,
    reason: 'ok',
  },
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
    redis.store.clear()
    redis.readable = true
    delete process.env.SOCIAL_THREADS_DAILY_LIMIT
    delete process.env.SOCIAL_IG_DAILY_LIMIT
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true as never)
    vi.mocked(getSocialBudget).mockResolvedValue(BUDGET as never)
    vi.mocked(getSocialBoost).mockResolvedValue({
      boost: true,
      stage: 1,
      reason: 'boost',
      setting: 'auto',
      targetUsd: 155,
      lineUsd: 40,
      stage2LineUsd: 42,
      monthBeforeTodayUsd: 30,
      todayUsd: 1,
      kindHeadroom: { draft: 'ok', judge: 'tight', reply: 'ok' },
    } as never)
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

  it('drafts.vetoed counts drafts with one platform held back (no post text in the status)', async () => {
    vi.mocked(getDrafts).mockResolvedValue([
      ...DRAFTS,
      d('v1', {
        hook: 'Vetoed hook text',
        vetoed: { threads: 'judge_veto' },
        variants: [{ platform: 'instagram', caption: 'IG only', hashtags: [] }],
      }),
      d('v2', { vetoed: { instagram: 'safety_veto' } }),
    ] as never)
    const res = await GET(get())
    const { status } = (await res.json()).data
    expect(status.drafts).toEqual({
      total: 7,
      byAngle: { A: 5, B: 2 },
      template: 1,
      vetoed: 2,
      byPlatform: { instagram: 2, threads: 1 },
    })
    expect(JSON.stringify(status)).not.toContain('Vetoed hook text')
  })

  describe('drafts.starved — a platform with no postable drafts once the draft runs are done', () => {
    const igVetoedAll = [
      d('t1', {
        vetoed: { instagram: 'judge_veto' },
        variants: [{ platform: 'threads', caption: 'Threads only', hashtags: [] }],
      }),
      d('t2', {
        vetoed: { instagram: 'safety_veto' },
        variants: [{ platform: 'threads', caption: 'Threads only too', hashtags: [] }],
      }),
    ]

    it('after the last draft run (10:45 UTC) Instagram at 0 shows starved: [ig]', async () => {
      vi.setSystemTime(new Date('2026-12-09T10:50:00Z'))
      vi.mocked(getDrafts).mockResolvedValue(igVetoedAll as never)
      const { status } = (await (await GET(get())).json()).data
      expect(status.drafts).toMatchObject({
        total: 2,
        vetoed: 2,
        byPlatform: { instagram: 0, threads: 2 },
        starved: ['ig'],
      })
    })

    it('while draft runs can still refill (before 10:45 UTC) nothing is flagged', async () => {
      vi.setSystemTime(new Date('2026-12-09T10:20:00Z'))
      vi.mocked(getDrafts).mockResolvedValue(igVetoedAll as never)
      const { status } = (await (await GET(get())).json()).data
      expect(status.drafts.byPlatform).toEqual({ instagram: 0, threads: 2 })
      expect(status.drafts.starved).toBeUndefined()
    })

    it('a rejected draft does not feed its platform', async () => {
      vi.mocked(getDrafts).mockResolvedValue([
        d('r1', {
          status: 'rejected',
          variants: [{ platform: 'threads', caption: 'fine', hashtags: [] }],
        }),
        d('i1', { variants: [{ platform: 'instagram', caption: 'fine', hashtags: [] }] }),
      ] as never)
      const { status } = (await (await GET(get())).json()).data
      expect(status.drafts.byPlatform).toEqual({ instagram: 1, threads: 0 })
      expect(status.drafts.starved).toEqual(['threads'])
    })

    it('no drafts at all is the no_drafts alarm, not starvation', async () => {
      vi.mocked(getDrafts).mockResolvedValue([] as never)
      const { status } = (await (await GET(get())).json()).data
      expect(status.drafts.starved).toBeUndefined()
    })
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
    expect(status.drafts).toEqual({
      total: 5,
      byAngle: { A: 3, B: 2 },
      template: 1,
      byPlatform: { instagram: 1, threads: 1 },
    })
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
    // 18:30 UTC, 기본 상한 6·3: Threads 슬롯 12·13·15·17 지남(4/9) → 누적표 1·2·2·3 → 3,
    // IG 15 지남(1/3) → 1
    expect(status.schedule).toEqual({
      threadsLimit: 6,
      igLimit: 3,
      threadsDue: 3,
      igDue: 1,
      threadsForfeited: 0,
      igForfeited: 0,
      threadsPublished: 1,
      igPublished: 1,
    })
    // 조절기는 보여줄 필드만 (월 지출 숫자는 budget 쪽에 이미 있음)
    expect(status.governor).toEqual({
      boost: true,
      stage: 1,
      reason: 'boost',
      setting: 'auto',
      targetUsd: 155,
      lineUsd: 40,
      stage2LineUsd: 42,
      kindHeadroom: { draft: 'ok', judge: 'tight', reply: 'ok' },
    })
    // 12-09 는 시리즈 기간(12-17 부터) 전
    expect(status.seriesToday).toBeNull()
    // 스토리 줄은 따로 온다(아래 테스트가 내용을 본다).
    expect(status.stories).toMatchObject({ enabled: true, perDay: 2 })
  })

  it('IG stories: planned/published/failed for the ET day, separate from the feed counts', async () => {
    process.env.IG_USER_ID = '1784'
    process.env.IG_ACCESS_TOKEN = 'ig-token'
    process.env.SOCIAL_AUTO_PUBLISH = 'en'
    // 2026-12-09 는 타로 날(JDN 짝수) — 3장 계획. 18:30 UTC: 아침 슬롯 지남, 새 글·타로 아직.
    redis.store.set('social:story:2026-12-09:morning', {
      status: 'failed',
      at: '2026-12-09T17:06:00.000Z',
      attempts: 2,
      code: 'container_400_m10',
    })
    const res = await GET(get())
    const { status } = (await res.json()).data
    expect(status.stories).toEqual({
      enabled: true,
      configured: true,
      autoPublish: true,
      perDay: 2,
      readable: true,
      planned: 3,
      published: 0,
      failed: 1,
      lastErrorCode: 'container_400_m10',
      frames: [
        {
          frame: 'morning',
          status: 'failed',
          code: 'container_400_m10',
          at: '2026-12-09T17:06:00.000Z',
          attempts: 2,
        },
        { frame: 'newpost', status: 'planned' },
        { frame: 'tarot', status: 'planned' },
      ],
    })
    // 피드 쪽 숫자는 그대로.
    expect(status.schedule.igPublished).toBe(1)
    expect(status.schedule.igLimit).toBe(3)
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
    expect(status.governor).toBeNull() // 장부를 못 읽으면 조절기도 보이지 않는다
    expect(vi.mocked(getSocialBoost)).not.toHaveBeenCalled()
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

  it('the target subtracts slots forfeited by a pause (same as the cron effectiveDue)', async () => {
    // 기본 상한 6 ⇒ 18:30 UTC 몫 3. 그중 1 을 포기 ⇒ 목표 2.
    redis.store.set('social:pause:forfeit:threads:2026-12-09', { units: [2] })
    const { status } = (await (await GET(get())).json()).data
    expect(status.schedule).toMatchObject({ threadsDue: 2, threadsForfeited: 1, igForfeited: 0 })
  })

  it('reports pause flags and the effective state per target', async () => {
    redis.store.set(
      'social:pause:threads',
      JSON.stringify({
        scope: 'threads',
        until: '2026-12-10T13:00:00.000Z',
        reason: 'owner asked',
        setBy: 'admin@example.com',
        via: 'agent',
        setAt: '2026-12-09T18:00:00.000Z',
      })
    )
    const { status } = (await (await GET(get())).json()).data
    expect(status.pause.readable).toBe(true)
    expect(status.pause.flags.threads).toMatchObject({ scope: 'threads', via: 'agent' })
    expect(status.pause.effective).toEqual({
      threads: {
        paused: true,
        by: 'threads',
        until: '2026-12-10T13:00:00.000Z',
        since: '2026-12-09T18:00:00.000Z',
      },
      instagram: { paused: false, by: null, until: null },
      replies: { paused: false, by: null, until: null },
      drafts: { paused: false, by: null, until: null },
    })
    expect(status.direction).toBeNull()
  })

  it('unreadable pause state shows publishing and replies as paused (fail mode), drafts running', async () => {
    redis.readable = false
    const res = await GET(get())
    expect(res.status).toBe(200)
    const { status } = (await res.json()).data
    expect(status.pause.readable).toBe(false)
    expect(status.pause.effective.threads).toEqual({ paused: true, by: 'unknown', until: null })
    expect(status.pause.effective.instagram.paused).toBe(true)
    expect(status.pause.effective.replies.paused).toBe(true)
    expect(status.pause.effective.drafts).toEqual({ paused: false, by: 'unknown', until: null })
    expect(status.direction).toBeNull()
  })

  it('returns the active direction and the agent budget line', async () => {
    redis.store.set(
      'social:direction',
      JSON.stringify({
        text: 'Lean into relationship timing.',
        focusCategories: ['compatibility'],
        until: '2026-12-16T00:00:00.000Z',
        setBy: 'admin@example.com',
        via: 'button',
        setAt: '2026-12-09T00:00:00.000Z',
      })
    )
    const { status } = (await (await GET(get())).json()).data
    expect(status.direction).toEqual({
      text: 'Lean into relationship timing.',
      focusCategories: ['compatibility'],
      until: '2026-12-16T00:00:00.000Z',
      setBy: 'admin@example.com',
      via: 'button',
      setAt: '2026-12-09T00:00:00.000Z',
    })
    expect(status.budget.byKind.agent).toBe(1.5)
    expect(status.budget.agent).toMatchObject({ dailyCapUsd: 3, allowed: true })
  })

  it('an unknown budget reports the agent as not allowed', async () => {
    vi.mocked(getSocialBudget).mockRejectedValue(new Error('redis down'))
    const { status } = (await (await GET(get())).json()).data
    expect(status.budget.agent).toMatchObject({ allowed: false })
    expect(status.budget.byKind.agent).toBe(0)
  })

  it('comics days (SOCIAL_TOONS): the numbers are those of the comics; other days have no such field', async () => {
    expect((await (await GET(get())).json()).data.status).not.toHaveProperty('toons')
    process.env.SOCIAL_TOONS = 'hold'
    process.env.SOCIAL_TOONS_FIRST_DAY = '2026-12-08'
    const { status } = (await (await GET(get())).json()).data
    expect(status.toons).toEqual({ mode: 'hold', day: 2, waiting: [] })
    // 13:30 ET = 18:30 UTC — Instagram 15 passed, Threads 13 and 17 passed
    expect(status.schedule).toMatchObject({ threadsLimit: 3, igLimit: 3, threadsDue: 2, igDue: 1 })
    // the morning is over and there is no comic: both platforms are empty today, and that is said
    vi.mocked(getDrafts).mockResolvedValue([] as never)
    const empty = (await (await GET(get())).json()).data.status
    expect(empty.drafts.starved).toEqual(['ig', 'threads'])
  })
})
