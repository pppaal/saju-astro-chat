/**
 * /api/admin/automation-status — 화면의 줄이 실제로 도는 작업(vercel.json crons)과 같은지,
 * 읽은 사실이 맞는 줄에 닿는지, 하나를 읽지 못해도 나머지는 보이는지.
 *
 * 예전엔 이상징후 경보가 '매시간'으로 표시됐지만 vercel.json 은 `0 6 * * *`(하루 1회, 15:00
 * KST)였고, 15개 작업 중 5개는 화면에 아예 없었다. 상태 문장 자체는
 * tests/lib/admin/automationRows.test.ts 가 본다.
 */

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: 0,
    limit: 30,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/db/prisma', () => ({ prisma: { pushSubscription: { count: vi.fn() } } }))
vi.mock('@/lib/push/webPush', () => ({ getWebPush: vi.fn() }))
vi.mock('@/lib/llm/claude', () => ({ isClaudeAvailable: vi.fn(() => false) }))
vi.mock('@/lib/social/publish', () => ({
  configuredPlatforms: vi.fn(() => ['threads', 'instagram']),
  autoPublishLocales: vi.fn(() => ['en']),
}))
vi.mock('@/lib/social/status', () => ({ buildSocialStatus: vi.fn(async () => null) }))
vi.mock('@/lib/social/threadsToken', () => ({ getThreadsTokenStatus: vi.fn() }))
vi.mock('@/lib/social/igToken', () => ({ getIgTokenStatus: vi.fn() }))
vi.mock('@/lib/social/insights', () => ({ insightsConfigured: vi.fn(() => true) }))
vi.mock('@/lib/social/schedule', () => ({ draftRunsDoneFor: vi.fn(() => true) }))
vi.mock('@/lib/social/draftTemplates', () => ({ templateFallbackEnabled: vi.fn(() => false) }))
vi.mock('@/lib/social/replies/crisisAlert', () => ({ crisisAlertEnabled: vi.fn(() => true) }))
vi.mock('@/lib/seo/indexnow', () => ({ isIndexNowConfigured: vi.fn(() => true) }))
vi.mock('@/lib/push/adminTargets', () => ({ countAdminDevices: vi.fn() }))
vi.mock('@/lib/admin/adminAlert', () => ({ lastAdminFinding: vi.fn() }))
vi.mock('@/lib/ops/sentryWebhook', () => ({ sentryClientSecret: vi.fn(() => 'secret') }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn(async () => true) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/automation-status/route'
import { lastAdminFinding } from '@/lib/admin/adminAlert'
import { cronTimesKst } from '@/lib/admin/automationJobs'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { sentryClientSecret } from '@/lib/ops/sentryWebhook'
import { countAdminDevices } from '@/lib/push/adminTargets'
import { getWebPush } from '@/lib/push/webPush'
import { isIndexNowConfigured } from '@/lib/seo/indexnow'
import { getIgTokenStatus } from '@/lib/social/igToken'
import { insightsConfigured } from '@/lib/social/insights'
import { getThreadsTokenStatus } from '@/lib/social/threadsToken'

interface Row {
  id: string
  label: string
  kind: string
  schedule: string
  health: string
  detail: string
}

const DAY_MS = 86_400_000
const daysFromNow = (n: number) => new Date(Date.now() + n * DAY_MS).toISOString()
const freshLink = () => ({ refreshedAt: daysFromNow(-1), expiresAt: daysFromNow(59) })

/** 작업 이름(경로의 끝) → 시간표. 같은 경로가 여러 번 도는 작업은 여러 개. */
function vercelCrons(): Map<string, string[]> {
  const { crons } = JSON.parse(readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')) as {
    crons: { path: string; schedule: string }[]
  }
  const out = new Map<string, string[]>()
  for (const c of crons) {
    const id = c.path.replace('/api/cron/', '')
    out.set(id, [...(out.get(id) ?? []), c.schedule])
  }
  return out
}

async function get(): Promise<{ list: Row[]; by: Record<string, Row>; text: string }> {
  const res = await GET(new NextRequest('http://localhost/api/admin/automation-status'))
  expect(res.status).toBe(200)
  const text = await res.text()
  const list = JSON.parse(text).data.automations as Row[]
  return { list, by: Object.fromEntries(list.map((r) => [r.id, r])), text }
}

describe('GET /api/admin/automation-status', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.ADMIN_EMAILS = 'admin@example.test'
    process.env.CRON_SECRET = 'cron-SECRET-1'
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@example.test' },
      expires: '2099-12-31',
    } as never)
    vi.mocked(getWebPush).mockReturnValue({} as never)
    vi.mocked(prisma.pushSubscription.count).mockResolvedValue(3 as never)
    vi.mocked(countAdminDevices).mockResolvedValue(1)
    vi.mocked(lastAdminFinding).mockResolvedValue(null)
    vi.mocked(getThreadsTokenStatus).mockResolvedValue(freshLink())
    vi.mocked(getIgTokenStatus).mockResolvedValue(freshLink())
  })
  afterEach(() => {
    delete process.env.ADMIN_EMAILS
    delete process.env.CRON_SECRET
  })

  it('shows exactly the jobs of vercel.json with their Korean times, plus the error alert', async () => {
    const { list } = await get()
    const crons = vercelCrons()
    expect(list.map((r) => r.id).sort()).toEqual([...crons.keys(), 'site-error'].sort())
    for (const r of list.filter((x) => x.kind === 'cron')) {
      expect(r.schedule, r.id).toBe(cronTimesKst(crons.get(r.id) ?? []))
    }
  })

  it('shows the anomaly alert as daily at 15:00 Korean time', async () => {
    const { by } = await get()
    expect(by['anomaly-check'].schedule).toBe('매일 15:00 (한국 시간)')
  })

  it('no longer says that a job checks Stripe or refills credits', async () => {
    const { by, text } = await get()
    expect(by['reconcile-activity'].detail).toContain('Stripe 결제는 보지 않아요')
    expect(text).not.toMatch(/재정합|정합성|무료 리셋/)
  })

  it('carries each fact to its own row', async () => {
    vi.mocked(getIgTokenStatus).mockResolvedValue({
      refreshedAt: daysFromNow(-20),
      expiresAt: daysFromNow(40),
    })
    vi.mocked(insightsConfigured).mockReturnValueOnce(false)
    vi.mocked(isIndexNowConfigured).mockReturnValueOnce(false)
    vi.mocked(sentryClientSecret).mockReturnValueOnce(null)
    vi.mocked(lastAdminFinding).mockImplementation(async (kind) =>
      kind === 'credit_use'
        ? '2026-12-18T06:00:00.000Z'
        : kind === 'free_credits'
          ? '2026-12-20T06:00:00.000Z'
          : null
    )
    const { by } = await get()
    expect(by['daily-fortune']).toMatchObject({ health: 'on' })
    expect(by['daily-fortune'].detail).toContain('기기는 3대예요')
    expect(by['threads-token-refresh'].health).toBe('on')
    expect(by['ig-token-refresh'].health).toBe('partial')
    expect(by['social-insights'].health).toBe('off')
    expect(by.indexnow.health).toBe('off')
    expect(by['site-error'].health).toBe('off')
    // 두 종류 가운데 나중에 찾은 때를 보여 준다.
    expect(by['anomaly-check'].detail).toContain('12월 20일 15:00에 마지막으로 찾았어요.')
  })

  it('one failed read never hides the other rows, and is not shown as zero', async () => {
    vi.mocked(prisma.pushSubscription.count).mockRejectedValue(new Error('db down') as never)
    vi.mocked(countAdminDevices).mockRejectedValue(new Error('db down'))
    vi.mocked(getThreadsTokenStatus).mockRejectedValue(new Error('redis down'))
    const { list, by, text } = await get()
    expect(list).toHaveLength(vercelCrons().size + 1)
    for (const id of ['daily-fortune', 'anomaly-check', 'site-error']) {
      expect(by[id].health, id).toBe('partial')
      expect(by[id].detail, id).toContain('지금은 상태를 읽지 못했어요.')
    }
    expect(by['reset-credits'].health).toBe('on')
    expect(text).not.toMatch(/0대|db down|redis down/)
    expect(logger.warn).toHaveBeenCalledWith(
      '[admin/automation-status] could not read',
      expect.objectContaining({ what: 'devices', error: 'db down' })
    )
  })

  it('without CRON_SECRET no scheduled job is shown as running, and its name is not shown', async () => {
    delete process.env.CRON_SECRET
    const { list, text } = await get()
    expect(list.filter((r) => r.kind === 'cron').every((r) => r.health === 'off')).toBe(true)
    expect(text).not.toContain('CRON_SECRET')
  })
})
