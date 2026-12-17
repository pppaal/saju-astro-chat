/**
 * GET /api/admin/automation-status — 소셜 행(예산·초안·발행·답글·비주얼·학습).
 * 상태 스냅샷(buildSocialStatus)은 mock — 행 판정·문구·실패 격리·비밀값 비노출만 핀.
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
vi.mock('@/lib/db/prisma', () => ({
  prisma: { pushSubscription: { count: vi.fn(async () => 3) } },
}))
vi.mock('@/lib/push/webPush', () => ({ getWebPush: vi.fn(() => ({})) }))
vi.mock('@/lib/llm/claude', () => ({ isClaudeAvailable: vi.fn(() => true) }))
vi.mock('@/lib/social/publish', () => ({
  configuredPlatforms: vi.fn(() => ['instagram', 'threads']),
  autoPublishLocales: vi.fn(() => ['en']),
}))
vi.mock('@/lib/social/status', () => ({ buildSocialStatus: vi.fn() }))
vi.mock('@/lib/ops/githubIssue', () => ({ isGithubAutofixConfigured: vi.fn(() => false) }))
vi.mock('@/lib/ops/sentryWebhook', () => ({ sentryClientSecret: vi.fn(() => null) }))

import { GET } from '@/app/api/admin/automation-status/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { buildSocialStatus } from '@/lib/social/status'
import { autoPublishLocales } from '@/lib/social/publish'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function status(mode: 'full' | 'lean' | 'off' = 'full') {
  return {
    dayKey: '2026-12-09',
    budget: {
      month: '2026-12',
      spentUsd: 41.254,
      budgetUsd: 200,
      mode,
      todaySpentUsd: 3.1,
      paceUsd: 6.45,
      byKind: { draft: 30, judge: 8, reply: 3, learn: 0.25, visual: 0, agent: 0.6 },
      ledger: 'redis',
      reason: mode === 'full' ? 'ok' : mode === 'lean' ? 'month_85pct' : 'month_100pct',
      agent: {
        todayUsd: 0.2,
        dailyCapUsd: mode === 'full' ? 3 : mode === 'lean' ? 1 : 0,
        monthUsd: 0.6,
        monthlyCapUsd: 40,
        allowed: mode !== 'off',
        reason: mode === 'off' ? 'mode_off' : 'ok',
      },
    },
    replies: {
      dayKey: '2026-12-09',
      replied: 7,
      skipped: 3,
      flaggedSensitive: 1,
      llmCalls: 9,
      enabled: true,
      dailyLimit: mode === 'full' ? 40 : mode === 'lean' ? 10 : 0,
    },
    flagged: [],
    visuals: {
      carouselsToday: 1,
      kineticReelsToday: 0,
      kenBurnsReelsToday: 1,
      carouselsPerDay: 1,
      kineticReelsPerDay: 1,
    },
    drafts: { total: 12, byAngle: { A: 6, B: 6 }, template: 0 },
    playbook: {
      enabled: true,
      generatedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      bullets: 5,
      basedOnPosts: 40,
      items: [],
    },
    schedule: {
      threadsLimit: 8,
      igLimit: 3,
      threadsDue: 4,
      igDue: 2,
      threadsForfeited: 0,
      igForfeited: 0,
      threadsPublished: 4,
      igPublished: 2,
    },
    pause: {
      readable: true,
      flags: {},
      effective: {
        threads: { paused: false, by: null, until: null },
        instagram: { paused: false, by: null, until: null },
        replies: { paused: false, by: null, until: null },
        drafts: { paused: false, by: null, until: null },
      },
    },
    direction: null,
  }
}

function get() {
  return new NextRequest(new URL('http://localhost:3000/api/admin/automation-status'), {
    method: 'GET',
  })
}

async function rows() {
  const res = await GET(get())
  expect(res.status).toBe(200)
  const json = await res.json()
  const list = json.data.automations as Array<{
    id: string
    health: string
    detail: string
    schedule?: string
    kind: string
  }>
  return Object.fromEntries(list.map((r) => [r.id, r]))
}

describe('automation-status — social rows', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, CRON_SECRET: 'cron-SECRET-1' }
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(true as never)
    vi.mocked(buildSocialStatus).mockResolvedValue(status() as never)
  })
  afterEach(() => {
    process.env = originalEnv
  })

  it('full mode: every social row on, with spend and ET schedules', async () => {
    const r = await rows()
    expect(r['social-llm-budget']).toMatchObject({ health: 'on' })
    expect(r['social-llm-budget'].detail).toContain('$41.25 / $200 this month')
    expect(r['social-drafts'].health).toBe('on')
    expect(r['social-drafts'].schedule).toContain('ET')
    expect(r['social-publish']).toMatchObject({ health: 'on', kind: 'cron' })
    expect(r['social-publish'].schedule).toContain('ET')
    expect(r['social-publish'].detail).toContain('Threads 4/8')
    expect(r['social-replies']).toMatchObject({
      health: 'on',
      schedule: expect.stringContaining('8×/day'),
    })
    expect(r['social-replies'].detail).toContain('7/40')
    expect(r['social-visuals'].health).toBe('on')
    expect(r['social-visuals'].detail).toContain('캐러셀 1/1')
    expect(r['social-learning'].health).toBe('on')
    expect(r['social-learning'].detail).toContain('5줄')
  })

  it('lean mode: budget/replies/visuals partial with the reason', async () => {
    vi.mocked(buildSocialStatus).mockResolvedValue(status('lean') as never)
    const r = await rows()
    expect(r['social-llm-budget'].health).toBe('partial')
    expect(r['social-llm-budget'].detail).toContain('month_85pct')
    expect(r['social-drafts'].health).toBe('partial')
    expect(r['social-replies'].health).toBe('partial')
    expect(r['social-visuals'].health).toBe('partial')
  })

  it('a platform starved by vetoes after the draft runs ⇒ drafts row partial, naming it', async () => {
    const s = status()
    vi.mocked(buildSocialStatus).mockResolvedValue({
      ...s,
      drafts: {
        ...s.drafts,
        vetoed: 12,
        byPlatform: { instagram: 0, threads: 12 },
        starved: ['ig'],
      },
    } as never)
    const r = await rows()
    expect(r['social-drafts'].health).toBe('partial')
    expect(r['social-drafts'].detail).toContain('나갈 초안 없는 플랫폼: IG')
  })

  it('replies off by default and manual publishing without SOCIAL_AUTO_PUBLISH', async () => {
    const s = status()
    s.replies = { ...s.replies, enabled: false, dailyLimit: 0 }
    vi.mocked(buildSocialStatus).mockResolvedValue(s as never)
    vi.mocked(autoPublishLocales).mockReturnValueOnce([])
    const r = await rows()
    expect(r['social-replies'].health).toBe('off')
    expect(r['social-replies'].detail).toContain('SOCIAL_AUTO_REPLY')
    expect(r['social-publish']).toMatchObject({ health: 'partial', kind: 'manual' })
  })

  it('publishing shows partial/off with the pause reason, and forfeited slots', async () => {
    const s = status()
    s.pause.effective.threads = {
      paused: true,
      by: 'threads',
      until: '2026-12-10T14:00:00.000Z',
    } as never
    s.schedule.threadsForfeited = 2
    vi.mocked(buildSocialStatus).mockResolvedValue(s as never)
    let r = await rows()
    expect(r['social-publish'].health).toBe('partial')
    expect(r['social-publish'].detail).toContain('Threads 일시정지 중 ~12/10 09:00 ET')
    expect(r['social-publish'].detail).toContain('정지로 건너뜀 2/0')

    s.pause.effective.instagram = { paused: true, by: 'all', until: null } as never
    s.pause.effective.threads = { paused: true, by: 'all', until: null } as never
    r = await rows()
    expect(r['social-publish'].health).toBe('off')
    expect(r['social-publish'].detail).toContain('일시정지 중 (재개할 때까지)')

    vi.mocked(buildSocialStatus).mockResolvedValue({
      ...status(),
      pause: { readable: false, flags: {}, effective: s.pause.effective },
    } as never)
    r = await rows()
    expect(r['social-publish'].health).toBe('off')
    expect(r['social-publish'].detail).toContain('정지 상태를 읽지 못함')
  })

  it('IG stories: a short note on the publish row, failures with the last code; health unchanged', async () => {
    const base = status()
    const stories = {
      enabled: true,
      configured: true,
      perDay: 2,
      readable: true,
      planned: 3,
      published: 1,
      failed: 1,
      lastErrorCode: 'container_400_m10',
      frames: [],
    }
    vi.mocked(buildSocialStatus).mockResolvedValue({ ...base, stories } as never)
    let r = await rows()
    expect(r['social-publish'].health).toBe('on')
    expect(r['social-publish'].detail).toContain('스토리 1/3 (실패 1, container_400_m10)')

    vi.mocked(buildSocialStatus).mockResolvedValue({
      ...base,
      stories: { ...stories, failed: 0, lastErrorCode: null, published: 2 },
    } as never)
    r = await rows()
    expect(r['social-publish'].detail).toContain('스토리 2/3')
    expect(r['social-publish'].detail).not.toContain('실패')

    vi.mocked(buildSocialStatus).mockResolvedValue({
      ...base,
      stories: { ...stories, enabled: false, planned: 0 },
    } as never)
    r = await rows()
    expect(r['social-publish'].detail).not.toContain('스토리')
  })

  it('a failing social snapshot still returns the table, social rows off', async () => {
    vi.mocked(buildSocialStatus).mockRejectedValue(new Error('redis down'))
    const r = await rows()
    for (const id of ['social-llm-budget', 'social-replies', 'social-visuals', 'social-learning']) {
      expect(r[id].health).toBe('off')
      expect(r[id].detail).toContain('상태 조회 실패')
    }
    expect(r['daily-fortune']).toBeDefined()
  })

  it('never echoes secret values', async () => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-SECRET-2'
    const res = await GET(get())
    const body = await res.text()
    expect(body).not.toContain('cron-SECRET-1')
    expect(body).not.toContain('sk-ant-SECRET-2')
  })
})
