/**
 * 관리 화면에서 무언가를 바꾸는 단추는 모두 AdminAuditLog 에 한 줄 남는다 — 무엇을 했는지와 ID 만,
 * 글 본문은 없이. 기록이 실패해도 단추의 답은 같다.
 *
 * 진짜 기록 코드(buttonLog → adminAudit)를 쓰고 표(prisma)만 가짜다. 멈춤·방향·확인 카드·숨긴
 * 댓글은 각자의 라우트 테스트가 본다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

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
vi.mock('@/lib/db/prisma', () => ({
  prisma: { adminAuditLog: { create: vi.fn() }, pushSubscription: { findMany: vi.fn() } },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSetNx: vi.fn(async () => true),
  cacheDel: vi.fn(async () => true),
}))
vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: vi.fn(),
  getDraftsOrNull: vi.fn(),
  tryUpdateDraft: vi.fn(),
}))
vi.mock('@/lib/social/generateDrafts', () => ({ fillDailyDrafts: vi.fn() }))
vi.mock('@/lib/social/publish', () => ({ publishAndRecord: vi.fn() }))
vi.mock('@/lib/social/agent/cards', () => ({ pausedWarningFor: vi.fn(async () => null) }))
vi.mock('@/lib/social/insights', () => ({
  insightsConfigured: vi.fn(() => true),
  refreshMetricsForDate: vi.fn(),
  summarizeDrafts: vi.fn(),
}))
vi.mock('@/lib/push/webPush', () => ({ getWebPush: vi.fn(() => ({})) }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: vi.fn() }))

import { PATCH } from '@/app/api/admin/social/drafts/[id]/route'
import { POST as publishNow } from '@/app/api/admin/social/publish/[id]/route'
import { POST as generate } from '@/app/api/admin/social/generate/route'
import { POST as refresh } from '@/app/api/admin/social/insights/route'
import { POST as testPush } from '@/app/api/admin/push/route'
import { getServerSession } from '@/lib/auth/session'
import { cacheSetNx } from '@/lib/cache/redis-cache'
import { prisma } from '@/lib/db/prisma'
import { sendPushToTargets } from '@/lib/push/sender'
import { getDrafts, getDraftsOrNull, tryUpdateDraft } from '@/lib/social/draftStore'
import { fillDailyDrafts } from '@/lib/social/generateDrafts'
import { refreshMetricsForDate } from '@/lib/social/insights'
import { publishAndRecord } from '@/lib/social/publish'

const DATE = '2026-12-22'
const TEXT = 'A slow start is still a start'
const DRAFT = {
  id: 'd1',
  date: DATE,
  hook: TEXT,
  variants: [{ platform: 'threads', caption: TEXT, hashtags: ['#saju'] }],
}

const req = (body: object, method = 'POST') =>
  new NextRequest('http://localhost/api/admin/x', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ date: DATE, ...body }),
  })
const d1 = { params: Promise.resolve({ id: 'd1' }) }
const save = (body: object) => PATCH(req(body, 'PATCH'), d1)

const create = vi.mocked(prisma.adminAuditLog.create)
const rows = () => create.mock.calls.map(([{ data }]) => data)

/** 단추마다: 이름, 누르기, 남아야 하는 줄. */
const BUTTONS: Array<[string, () => Promise<Response>, object]> = [
  ['고치기', () => save({ variants: DRAFT.variants, hook: TEXT }), { action: 'social.draft.edit' }],
  ['승인', () => save({ status: 'approved' }), { action: 'social.draft.approve' }],
  ['반려', () => save({ status: 'rejected' }), { action: 'social.draft.reject' }],
  ['올린 글 표시', () => save({ status: 'published' }), { action: 'social.draft.mark_published' }],
  [
    '지금 올리기',
    () => publishNow(req({}), d1),
    {
      action: 'social.draft.publish_now',
      metadata: { date: DATE, results: ['threads:ok', 'instagram:uncertain'] },
    },
  ],
  [
    '만들기',
    () => generate(req({}), {} as never),
    { action: 'social.draft.generate', targetId: DATE, metadata: { created: 3 } },
  ],
  [
    '다시 만들기',
    () => generate(req({ force: true }), {} as never),
    { action: 'social.draft.regenerate', targetId: DATE },
  ],
  [
    '숫자 새로 가져오기',
    () => refresh(req({}), {} as never),
    { action: 'social.insights.refresh', targetId: DATE, metadata: { updated: 2 } },
  ],
  [
    '테스트 알림',
    () => testPush(req({}), {} as never),
    { action: 'push.test', targetId: undefined, metadata: { devices: 1, sent: 1, failed: 0 } },
  ],
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: 'admin-1', email: 'admin@example.test' },
    expires: '2099-12-31',
  } as never)
  create.mockResolvedValue({} as never)
  vi.mocked(tryUpdateDraft).mockResolvedValue({ ok: true, draft: DRAFT } as never)
  vi.mocked(getDrafts).mockResolvedValue([DRAFT] as never)
  vi.mocked(getDraftsOrNull).mockResolvedValue([DRAFT] as never)
  vi.mocked(cacheSetNx).mockResolvedValue(true)
  vi.mocked(fillDailyDrafts).mockResolvedValue({ created: 3 } as never)
  vi.mocked(publishAndRecord).mockResolvedValue({
    draft: DRAFT,
    results: [
      { ok: true, platform: 'threads' },
      { ok: false, platform: 'instagram', error: `(#100) ${TEXT}`, uncertain: true },
    ],
  } as never)
  vi.mocked(refreshMetricsForDate).mockResolvedValue({
    drafts: [DRAFT],
    updated: 2,
    firstError: null,
  } as never)
  vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([{ id: 's1' }] as never)
  vi.mocked(sendPushToTargets).mockResolvedValue({ total: 1, sent: 1, pruned: 0, failed: 0 })
})

describe.each(BUTTONS)('%s', (_name, press, expected) => {
  it('is written down once: what, which one, no text', async () => {
    expect((await press()).status).toBe(200)
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toMatchObject({
      adminEmail: 'admin@example.test',
      targetId: 'd1',
      success: true,
      ...expected,
    })
    expect(JSON.stringify(rows())).not.toContain('slow start')
  })

  it('answers the same when the log cannot be written', async () => {
    const answer = await (await press()).json()
    create.mockRejectedValue(new Error('db down'))
    const again = await press()
    expect(again.status).toBe(200)
    expect((await again.json()).data).toEqual(answer.data)
  })
})

describe('a button that did not work is written down as failed', () => {
  it('a save that failed', async () => {
    vi.mocked(tryUpdateDraft).mockResolvedValue({ ok: false, reason: 'not_saved' })
    expect((await save({ status: 'rejected' })).status).toBe(503)
    expect(rows()).toMatchObject([
      { action: 'social.draft.reject', success: false, errorMessage: 'draft_save_failed' },
    ])
  })

  it('a post that did not go out — a raw answer of the platform stays out of the log', async () => {
    vi.mocked(publishAndRecord).mockResolvedValue({
      draft: DRAFT,
      results: [{ ok: false, platform: 'threads', error: `(#100) ${TEXT}` }],
    } as never)
    await publishNow(req({}), d1)
    expect(rows()).toMatchObject([
      { success: false, errorMessage: 'failed', metadata: { results: ['threads:failed'] } },
    ])
  })

  it('posts that could not be made', async () => {
    vi.mocked(cacheSetNx).mockResolvedValueOnce(false)
    await generate(req({}), {} as never)
    vi.mocked(fillDailyDrafts).mockRejectedValueOnce(new Error('x'))
    await generate(req({}), {} as never)
    expect(rows()).toMatchObject([
      { success: false, errorMessage: 'generation_in_progress' },
      { success: false, errorMessage: 'generation_failed' },
    ])
  })
})
