/**
 * /api/cron/anomaly-check — 경보가 고객 이메일·이름을 GitHub 이슈·로그로
 * 내보내지 않는지, 자동수정 라벨을 붙이지 않는지.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn().mockResolvedValue({ allowed: true }) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(true),
}))
vi.mock('@/lib/ops/githubIssue', () => ({
  isGithubAutofixConfigured: vi.fn(() => true),
  createGithubIssue: vi.fn().mockResolvedValue({ number: 1, htmlUrl: 'https://example.test/1' }),
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    creditTransaction: { groupBy: vi.fn(), findMany: vi.fn() },
    bonusCreditPurchase: { groupBy: vi.fn(), findMany: vi.fn() },
    user: { findUnique: vi.fn() },
  },
}))

import { GET } from '@/app/api/cron/anomaly-check/route'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { createGithubIssue } from '@/lib/ops/githubIssue'
import { buildAnomalyIssue } from '@/lib/admin/anomaly'

const SECRET = 'test-cron-secret'
const call = () =>
  GET(
    new Request('http://localhost/api/cron/anomaly-check', {
      headers: { authorization: `Bearer ${SECRET}` },
    })
  )

describe('/api/cron/anomaly-check privacy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CRON_SECRET = SECRET
    process.env.NEXTAUTH_URL = 'https://admin.example.test'
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      email: 'user13@example.test',
      name: 'Test User 13',
    } as any)
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      { userId: 'cuser13abcdef', _sum: { amount: -1150 } },
    ] as any)
    vi.mocked(prisma.bonusCreditPurchase.groupBy).mockResolvedValue([
      { userId: 'cuser41ghijkl', _sum: { amount: 550 } },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { userId: 'cuser13abcdef', createdAt: new Date(), amount: -1150 },
    ] as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
      { userId: 'cuser41ghijkl', createdAt: new Date(), amount: 550 },
    ] as any)
  })
  afterEach(() => {
    delete process.env.CRON_SECRET
    delete process.env.NEXTAUTH_URL
    delete process.env.ANOMALY_GITHUB_LABELS
  })

  it('files issues with no email or name, only the user id and an admin link', async () => {
    const res = await call()
    expect(res.status).toBe(200)
    const calls = vi.mocked(createGithubIssue).mock.calls
    expect(calls).toHaveLength(2)
    for (const [input] of calls) {
      expect(input.title).not.toContain('@')
      expect(input.body).not.toContain('@')
      expect(input.body).not.toContain('Test User')
      expect(input.title).not.toContain('Test User')
    }
    expect(calls[0][0].body).toContain('`cuser13abcdef`')
    expect(calls[0][0].body).toContain('https://admin.example.test/admin/users?q=cuser13abcdef')
    expect(calls[0][0].title).toBe('[Anomaly] 과다 소비 — user …abcdef')
    // 고객 정보는 조회조차 하지 않는다
    expect(prisma.user.findUnique).not.toHaveBeenCalled()
  })

  it('uses its own label and never the code-autofix default labels', async () => {
    await call()
    const [input] = vi.mocked(createGithubIssue).mock.calls[0]
    expect(input.labels).toEqual(['anomaly'])
    expect(input.replaceDefaultLabels).toBe(true)
  })

  it('keeps emails out of the breach log context', async () => {
    await call()
    const breachLogs = vi
      .mocked(logger.warn)
      .mock.calls.filter((c) => String(c[0]).includes('breach'))
    expect(breachLogs.length).toBe(2)
    for (const [, ctx] of breachLogs) {
      expect(JSON.stringify(ctx)).not.toContain('@')
      expect(ctx).not.toHaveProperty('email')
    }
  })

  it('buildAnomalyIssue never contains an at-sign for any id', () => {
    const issue = buildAnomalyIssue(
      { kind: 'free_grant', userId: 'cuser41ghijkl', value: 550, threshold: 500 },
      24
    )
    expect(issue.title + issue.body).not.toContain('@')
    expect(issue.body).toContain('550 (threshold 500)')
  })
})

describe('/api/cron/anomaly-check window', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CRON_SECRET = SECRET
    vi.useFakeTimers({ toFake: ['Date'] })
    // 12-10 06:00 UTC 실행
    vi.setSystemTime(new Date('2026-12-10T06:00:00Z'))
    vi.mocked(prisma.bonusCreditPurchase.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
  })
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.CRON_SECRET
  })

  it('catches a burst that straddles the daily 06:00 UTC run (953 + 197 within 24h)', async () => {
    // TU13: 12-09 05:00~05:59 에 953, 12-09 06:00~07:00 에 197 → 어떤 24h 창에서든 1,150.
    // 12-09 06:00 실행은 953, 12-10 06:00 실행(고정 24h)은 197 만 보던 경우.
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      { userId: 'cuser13abcdef', _sum: { amount: -1150 } },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-09T05:10:00Z'), amount: -953 },
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-09T06:30:00Z'), amount: -197 },
    ] as any)
    const body = await (await call()).json()
    expect(body.breaches).toBe(1)
    // lookback = 24h 창 + 24h 실행 간격
    const where = vi.mocked(prisma.creditTransaction.groupBy).mock.calls[0][0] as any
    expect(where.where.createdAt.gte.toISOString()).toBe('2026-12-08T06:00:00.000Z')
    const issue = vi.mocked(createGithubIssue).mock.calls[0][0]
    expect(issue.body).toContain('1150 (threshold 1000)')
  })

  it('does not alert when no 24h window reaches the threshold', async () => {
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      { userId: 'cuser13abcdef', _sum: { amount: -1150 } },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-08T07:00:00Z'), amount: -600 },
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-09T08:00:00Z'), amount: -550 },
    ] as any)
    const body = await (await call()).json()
    expect(body.breaches).toBe(0)
    expect(createGithubIssue).not.toHaveBeenCalled()
  })

  it('does not record the dedupe key when filing the issue failed', async () => {
    const { cacheSet } = await import('@/lib/cache/redis-cache')
    vi.mocked(createGithubIssue).mockRejectedValueOnce(new Error('github down'))
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      { userId: 'cuser13abcdef', _sum: { amount: -1200 } },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-10T01:00:00Z'), amount: -1200 },
    ] as any)
    const body = await (await call()).json()
    expect(body.failed).toBe(1)
    expect(cacheSet).not.toHaveBeenCalled()
  })
})
