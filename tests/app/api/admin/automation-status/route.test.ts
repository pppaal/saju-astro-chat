/**
 * /api/admin/automation-status — 자동화 페이지의 크론 주기 표기가 실제 배포
 * 스케줄(vercel.json crons)과 같은지 확인한다.
 *
 * 예전엔 이상징후 경보가 '매시간'으로 표시됐지만 vercel.json 은 `0 6 * * *`
 * (하루 1회, 15:00 KST)였다. 크론 시각을 바꾸면 이 테스트가 라벨도 고치라고 알린다.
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
vi.mock('@/lib/db/prisma', () => ({
  prisma: { pushSubscription: { count: vi.fn(async () => 0) } },
}))
vi.mock('@/lib/push/webPush', () => ({ getWebPush: vi.fn(() => null) }))
vi.mock('@/lib/push/adminTargets', () => ({ countAdminDevices: vi.fn(async () => 1) }))
vi.mock('@/lib/money/look', () => ({ readLastLook: vi.fn(async () => 'none') }))
vi.mock('@/lib/llm/claude', () => ({ isClaudeAvailable: vi.fn(() => false) }))
vi.mock('@/lib/social/publish', () => ({
  configuredPlatforms: vi.fn(() => []),
  autoPublishLocales: vi.fn(() => []),
}))
vi.mock('@/lib/social/status', () => ({ buildSocialStatus: vi.fn(async () => null) }))
vi.mock('@/lib/sales/store', () => ({ readSales: vi.fn(async () => ({ mode: 'stopped' })) }))
vi.mock('@/lib/ops/githubIssue', () => ({ isGithubAutofixConfigured: vi.fn(() => false) }))
vi.mock('@/lib/ops/sentryWebhook', () => ({ sentryClientSecret: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn(async () => true) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/automation-status/route'
import { getServerSession } from '@/lib/auth/session'
import { readLastLook } from '@/lib/money/look'
import { countAdminDevices } from '@/lib/push/adminTargets'
import { getWebPush } from '@/lib/push/webPush'

// 자동화 행 id 가 크론 경로 이름과 다른 경우만 적는다.
const CRON_PATH_BY_ID: Record<string, string> = { reconcile: '/api/cron/reconcile-activity' }

/** 매일 도는 크론('m h * * *', UTC) → '매일 HH:MM KST'. 그 밖의 형식은 null. */
function dailyKstLabel(schedule: string): string | null {
  const m = /^(\d{1,2}) (\d{1,2}) \* \* \*$/.exec(schedule.trim())
  if (!m) return null
  const hour = (Number(m[2]) + 9) % 24
  return `매일 ${String(hour).padStart(2, '0')}:${m[1].padStart(2, '0')} KST`
}

/** 크론 경로 → 스케줄 목록(같은 경로가 하루 여러 번 도는 경우 여러 개). */
function vercelCrons(): Map<string, string[]> {
  const raw = JSON.parse(readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')) as {
    crons?: { path: string; schedule: string }[]
  }
  const out = new Map<string, string[]>()
  for (const c of raw.crons ?? []) out.set(c.path, [...(out.get(c.path) ?? []), c.schedule])
  return out
}

// 하루 한 번 도는 크론이라 반드시 정확한 KST 라벨을 가져야 하는 행.
const DAILY_ROWS = [
  'daily-fortune',
  'keyday-push',
  'winback-push',
  'anomaly-check',
  'sales-ai',
  'reset-credits',
  'reconcile',
]

describe('GET /api/admin/automation-status schedule labels', () => {
  beforeEach(() => {
    process.env.ADMIN_EMAILS = 'admin@example.test'
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@example.test' },
      expires: '2099-12-31',
    } as any)
  })
  afterEach(() => {
    delete process.env.ADMIN_EMAILS
  })

  it('labels every once-a-day cron row with its vercel.json schedule in KST', async () => {
    const res = await GET(new NextRequest('http://localhost/api/admin/automation-status'))
    expect(res.status).toBe(200)
    const rows = (await res.json()).data.automations as {
      id: string
      kind: string
      schedule?: string
    }[]
    const crons = vercelCrons()
    const checked: string[] = []
    for (const r of rows.filter((row) => row.kind === 'cron' && row.schedule)) {
      const cronPath = CRON_PATH_BY_ID[r.id] ?? `/api/cron/${r.id}`
      const entries = crons.get(cronPath) ?? []
      // 하루 여러 번·주 1회·자체 크론 없음(다른 크론에 딸린 작업)은 자유 문구라 건너뛴다.
      if (entries.length !== 1 || dailyKstLabel(entries[0]) === null) {
        expect(DAILY_ROWS, `${r.id} must be a once-a-day cron`).not.toContain(r.id)
        continue
      }
      expect(r.schedule, `${r.id} (${entries[0]})`).toBe(dailyKstLabel(entries[0]))
      checked.push(r.id)
    }
    expect(checked).toEqual(expect.arrayContaining(DAILY_ROWS))
  })

  it('says that the sales AI rests and why', async () => {
    vi.stubEnv('CRON_SECRET', 'made-up')
    const res = await GET(new NextRequest('http://localhost/api/admin/automation-status'))
    vi.unstubAllEnvs()
    const rows = (await res.json()).data.automations as { id: string }[]
    expect(rows.find((r) => r.id === 'sales-ai')).toMatchObject({
      health: 'off',
      detail: '매출 AI 화면에서 멈춤',
    })
  })

  it('shows the anomaly alert as daily at 15:00 KST', async () => {
    const res = await GET(new NextRequest('http://localhost/api/admin/automation-status'))
    const rows = (await res.json()).data.automations as { id: string; schedule?: string }[]
    expect(rows.find((r) => r.id === 'anomaly-check')?.schedule).toBe('매일 15:00 KST')
  })

  it.each([
    ['one device', 1, '', 'on', '문제를 찾으면 관리자 기기 1대로 알려요.'],
    [
      'no device',
      0,
      '',
      'partial',
      '알림을 켠 관리자 기기가 없어 감사로그에만 남아요. ‘푸시 진단’',
    ],
    ['devices not read', null, '', 'partial', '알림을 켠 기기 수를 읽지 못했어요.'],
    ['switched off', 1, 'off', 'partial', '돈 알림은 꺼 두었어요'],
  ])(
    'says whether the money watch can reach a phone: %s',
    async (_n, devices, off, health, text) => {
      vi.stubEnv('CRON_SECRET', 'made-up')
      vi.stubEnv('MONEY_ALERTS', off)
      vi.mocked(getWebPush).mockReturnValue({} as any)
      if (devices === null) vi.mocked(countAdminDevices).mockRejectedValueOnce(new Error('db'))
      else vi.mocked(countAdminDevices).mockResolvedValueOnce(devices)
      const res = await GET(new NextRequest('http://localhost/api/admin/automation-status'))
      vi.unstubAllEnvs()
      vi.mocked(getWebPush).mockReturnValue(null)
      const rows = (await res.json()).data.automations as { id: string; detail: string }[]
      const row = rows.find((r) => r.id === 'anomaly-check')
      expect(row).toMatchObject({ health })
      expect(row?.detail).toContain(text)
      // 설정 이름은 주인이 읽는 말이 아니다.
      expect(row?.detail).not.toMatch(/[A-Z]{2,}_/)
    }
  )

  const sentence = async () => {
    vi.stubEnv('CRON_SECRET', 'made-up')
    vi.mocked(getWebPush).mockReturnValue({} as any)
    const res = await GET(new NextRequest('http://localhost/api/admin/automation-status'))
    vi.unstubAllEnvs()
    vi.mocked(getWebPush).mockReturnValue(null)
    const rows = (await res.json()).data.automations as {
      id: string
      health: string
      detail: string
    }[]
    return rows.find((r) => r.id === 'anomaly-check')
  }

  it('says what the last look at the money found and what it could not read', async () => {
    const look = {
      at: '2027-01-04T06:00:10.000Z',
      kinds: [],
      readPaidList: true,
      unread: [],
      unreadSince: {},
    }
    vi.mocked(readLastLook).mockResolvedValueOnce(look)
    expect(await sentence()).toMatchObject({
      health: 'on',
      detail: expect.stringContaining('2027. 1. 4. 오후 3:00:10. 찾은 문제는 없어요.'),
    })
    vi.mocked(readLastLook).mockResolvedValueOnce({
      ...look,
      kinds: ['ai_account'],
      unread: ['paid_list', 'disputes'],
    })
    expect(await sentence()).toMatchObject({
      health: 'partial',
      detail: expect.stringMatching(
        /찾은 것: AI 계정\. 읽지 못한 것: 결제 목록, 카드사에 낸 취소 요청\.$/
      ),
    })
  })

  it('does not call it quiet when there was no look or it could not be read', async () => {
    expect((await sentence())?.detail).toMatch(/아직 한 번도 살펴보지 않았어요/)
    vi.mocked(readLastLook).mockResolvedValueOnce('unread')
    expect((await sentence())?.detail).toMatch(/기록은 읽지 못했어요/)
  })
})
