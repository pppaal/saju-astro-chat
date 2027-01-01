/**
 * /api/admin/social/toons and the comics part of /api/admin/social/generate — admin only, the two buttons,
 * "new comics for the empty places".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
vi.mock(
  '@/lib/cache/redis-cache',
  async () => (await import('../../../../lib/social/toon-pipeline/fixture')).cacheMock
)
vi.mock('@/lib/social/toon/pipeline/seams', async () => {
  const f = await import('../../../../lib/social/toon-pipeline/fixture')
  return { loadStage: async () => f.stage, loadStarter: async () => f.starter }
})
vi.mock('@/lib/social/toon/pipeline/writerSeam', async () => {
  const f = await import('../../../../lib/social/toon-pipeline/fixture')
  return { loadWriter: async () => f.writer }
})
vi.mock('@/lib/social/spend', () => ({
  getSocialBudget: vi.fn(async () => ({ mode: 'full', reason: 'ok' })),
}))
vi.mock('@/lib/social/generateDrafts', () => ({ fillDailyDrafts: vi.fn() }))
vi.mock('@/lib/auth/adminAudit', () => ({
  logAdminAction: vi.fn(async () => undefined),
  getAdminActionHistory: vi.fn(async () => []),
}))

import { POST as generate } from '@/app/api/admin/social/generate/route'
import { GET, POST } from '@/app/api/admin/social/toons/route'
import { isAdminUser } from '@/lib/auth/admin'
import { logAdminAction } from '@/lib/auth/adminAudit'
import { summarizeAction } from '@/lib/social/agent/audit'
import { getServerSession } from '@/lib/auth/session'
import { fillDailyDrafts } from '@/lib/social/generateDrafts'
import { drafts, resetFixture, writer } from '../../../../lib/social/toon-pipeline/fixture'

const DATE = '2027-01-20'
const URL_ = 'http://localhost:3000/api/admin/social/toons'
const post = (body: unknown, url = URL_) =>
  new NextRequest(new URL(url), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
const get = () => GET(new NextRequest(new URL(`${URL_}?date=${DATE}`)))
const make = (body: object = {}) => generate(post({ date: DATE, ...body }, `${URL_}/../generate`))

beforeEach(() => {
  vi.clearAllMocks()
  resetFixture()
  vi.stubEnv('SOCIAL_TOONS', 'hold')
  vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2027-01-04')
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: 'a', email: 'admin@example.com' },
    expires: '2099-12-31',
  } as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
})
afterEach(() => vi.unstubAllEnvs())

describe('/api/admin/social/toons', () => {
  it('only for admins', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    expect((await get()).status).toBe(403)
    expect((await POST(post({ date: DATE, id: crypto.randomUUID(), choice: 'ok' }))).status).toBe(
      403
    )
    vi.mocked(getServerSession).mockResolvedValue(null as never)
    expect((await get()).status).toBe(401)
  })

  it('shows the day and stores the answer', async () => {
    await make()
    const before = (await (await get()).json()).data.toons
    expect(before.comics).toHaveLength(6)
    const first = before.comics[0]
    const res = await POST(post({ date: DATE, id: first.id, choice: 'ok' }))
    expect(res.status).toBe(200)
    expect((await res.json()).data.toons.comics[0]).toMatchObject({ id: first.id, choice: 'ok' })
    expect(drafts(DATE).find((d) => d.id === first.id)?.status).toBe('approved')
    // who said it stays in the action log
    const [entry] = vi.mocked(logAdminAction).mock.calls[0]
    expect(entry).toMatchObject({
      action: 'social.toon.choose',
      targetId: first.id,
      adminEmail: 'admin@example.com',
      success: true,
      metadata: { date: DATE, choice: 'ok', via: 'button' },
    })
    expect(summarizeAction(entry.action, first.id, entry.metadata ?? {})).toBe(
      '만화 올려도 돼요 (2027-01-20)'
    )
  })

  it.each([
    { date: 'x', id: crypto.randomUUID(), choice: 'ok' },
    { date: DATE, id: 'x', choice: 'ok' },
    { date: DATE, id: crypto.randomUUID(), choice: 'yes' },
    {},
  ])('refuses %j', async (body) => {
    const res = await POST(post(body))
    expect([400, 422]).toContain(res.status)
  })

  it('404 for a comic that does not exist', async () => {
    expect((await POST(post({ date: DATE, id: crypto.randomUUID(), choice: 'ok' }))).status).toBe(
      404
    )
  })
})

describe('the button that makes new ones', () => {
  it('comics day: comics, not the old posts', async () => {
    const res = await make()
    expect(res.status).toBe(200)
    expect((await res.json()).data).toMatchObject({ fill: null, toons: { total: 6 } })
    expect(fillDailyDrafts).not.toHaveBeenCalled()
  })

  it('fills only the places of comics he took out', async () => {
    await make()
    const [gone, ...rest] = drafts(DATE).filter((d) => d.toon?.on === 'instagram')
    await POST(post({ date: DATE, id: gone.id, choice: 'drop' }))
    writer.writeToonPost.mockClear()
    await make({ force: true })
    expect(writer.writeToonPost).toHaveBeenCalledTimes(1)
    const now = drafts(DATE).map((d) => d.id)
    expect(now).not.toContain(gone.id)
    for (const d of rest) expect(now).toContain(d.id)
  })

  it('a comics day that is over gets no new comics: nobody would see them', async () => {
    vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2026-01-01')
    const res = await generate(post({ date: '2026-01-05' }, `${URL_}/../generate`))
    expect(res.status).toBe(400)
    expect(writer.writeToonPost).not.toHaveBeenCalled()
  })

  it('a day before the start: the old posts', async () => {
    vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2027-02-01')
    vi.mocked(fillDailyDrafts).mockResolvedValue({ created: 1, total: 1 } as never)
    await make()
    expect(fillDailyDrafts).toHaveBeenCalledTimes(1)
    expect(writer.writeToonPost).not.toHaveBeenCalled()
  })
})
