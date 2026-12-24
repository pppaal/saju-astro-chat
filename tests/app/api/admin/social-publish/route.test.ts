/**
 * POST /api/admin/social/publish/[id] — 어드민 손 게시. 일시정지는 자동화만 멈추고 손 게시는
 * 막지 않는다: 그대로 게시하고 응답에 pausedWarning 만 싣는다 (SPEC §3.2).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import type { FakeRedis } from '../../../../lib/social/agent/fakeRedis'

const h = vi.hoisted(() => ({ ref: null as null | { up: boolean } }))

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
vi.mock('@/lib/auth/adminAudit', () => ({
  logAdminAction: vi.fn(async () => undefined),
  getAdminActionHistory: vi.fn(async () => []),
}))
vi.mock('@/lib/social/draftStore', () => ({ getDraftsOrNull: vi.fn() }))
vi.mock('@/lib/social/publish', () => ({
  publishLockKey: (id: string, p: string) => `social:lock:publish:${id}:${p}`,
  configuredPlatforms: vi.fn(() => ['threads', 'instagram']),
  publishAndRecord: vi.fn(),
}))

import { POST } from '@/app/api/admin/social/publish/[id]/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { getDraftsOrNull } from '@/lib/social/draftStore'
import { publishAndRecord } from '@/lib/social/publish'
import { setPause } from '@/lib/social/pause'

const R = () => h.ref as unknown as FakeRedis
const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const DRAFT = { id: 'd1', date: '2026-12-09', status: 'pending', variants: [] }

function post(body: unknown) {
  return POST(
    new NextRequest(new URL('http://localhost:3000/api/admin/social/publish/d1'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: 'd1' }) }
  )
}

beforeEach(() => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
  vi.clearAllMocks()
  vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
  vi.mocked(getDraftsOrNull).mockResolvedValue([DRAFT] as never)
  vi.mocked(publishAndRecord).mockImplementation(
    async (d, platforms) =>
      ({
        draft: { ...d, status: 'published' },
        results: (platforms ?? ['threads']).map((p) => ({ platform: p, ok: true })),
      }) as never
  )
})

describe('POST /api/admin/social/publish/[id] — pausedWarning', () => {
  it('not paused → publishes, pausedWarning null', async () => {
    const res = await post({ date: '2026-12-09', platforms: ['threads'] })
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.pausedWarning).toBeNull()
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('threads paused → still publishes (a human click), with a Korean warning', async () => {
    await setPause({ scope: 'threads', until: null, reason: '', setBy: 'a', via: 'button' })
    const res = await post({ date: '2026-12-09', platforms: ['threads'] })
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.pausedWarning).toContain('쓰레드 자동 게시 일시정지 중')
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('only instagram paused, publishing threads → no warning; no platforms → both checked', async () => {
    await setPause({ scope: 'instagram', until: null, reason: '', setBy: 'a', via: 'button' })
    let data = (await (await post({ date: '2026-12-09', platforms: ['threads'] })).json()).data
    expect(data.pausedWarning).toBeNull()
    data = (await (await post({ date: '2026-12-09' })).json()).data
    expect(data.pausedWarning).toContain('인스타그램')
  })

  it('pause state unreadable → warning, publish still happens', async () => {
    R().up = false
    const res = await post({ date: '2026-12-09', platforms: ['instagram'] })
    expect(res.status).toBe(200)
    expect((await res.json()).data.pausedWarning).toContain('읽지 못했어요')
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('a day that could not be read answers 503, not "no such post" — and posts nothing', async () => {
    vi.mocked(getDraftsOrNull).mockResolvedValue(null)
    const res = await post({ date: '2026-12-09', platforms: ['threads'] })
    expect(res.status).toBe(503)
    expect((await res.json()).error.message).toBe('drafts_load_failed')
    vi.mocked(getDraftsOrNull).mockResolvedValue([])
    expect((await post({ date: '2026-12-09', platforms: ['threads'] })).status).toBe(404)
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('youtube only → no pause lookup, no warning', async () => {
    await setPause({ scope: 'all', until: null, reason: '', setBy: 'a', via: 'button' })
    const data = (await (await post({ date: '2026-12-09', platforms: ['youtube'] })).json()).data
    expect(data.pausedWarning).toBeNull()
  })

  it('hands on where the owner was asked "it may be up already, post again?"', async () => {
    await post({ date: '2026-12-09', again: ['threads'] })
    await post({ date: '2026-12-09' })
    expect(vi.mocked(publishAndRecord).mock.calls.map((c) => c[2])).toEqual([
      { again: ['threads'] },
      { again: undefined },
    ])
    expect((await post({ date: '2026-12-09', again: ['nowhere'] })).status).toBe(422)
    expect(publishAndRecord).toHaveBeenCalledTimes(2)
  })

  it('non-admin → 403, nothing published', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    expect((await post({ date: '2026-12-09' })).status).toBe(403)
    expect(publishAndRecord).not.toHaveBeenCalled()
  })
})
