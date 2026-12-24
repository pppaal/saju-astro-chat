/**
 * /api/admin/social/pause — 일시정지 버튼 라우트 (LLM 없음). 에이전트가 꺼져 있거나, 예산이 off
 * 거나, Claude 키가 없어도 동작해야 한다(소유자 결정: 정지 스위치는 LLM 이 필요 없다).
 * 진짜 미들웨어 + 진짜 pause.ts 를 인메모리 Redis 위에서. fetch 는 한 번도 불리지 않는다.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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

import { GET, POST, DELETE } from '@/app/api/admin/social/pause/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { csrfGuard } from '@/lib/security/csrf'
import { logAdminAction } from '@/lib/auth/adminAudit'
import { isPaused, PAUSE_SCOPES, pauseKey } from '@/lib/social/pause'

const R = () => h.ref as unknown as FakeRedis
const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const URL_BASE = 'http://localhost:3000/api/admin/social/pause'
const originalEnv = process.env
let fetchSpy: ReturnType<typeof vi.spyOn>

function req(method: string, body?: unknown, query = ''): NextRequest {
  return new NextRequest(new URL(`${URL_BASE}${query}`), {
    method,
    headers: { 'content-type': 'application/json', 'user-agent': 'vitest-admin' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
}
const auditRows = () => vi.mocked(logAdminAction).mock.calls.map((c) => c[0])
const inHours = (n: number) => new Date(Date.now() + n * 3600_000).toISOString()

beforeEach(() => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
  vi.clearAllMocks()
  // 에이전트 off · LLM off · 키 없음 — 정지 스위치는 그래도 동작해야 한다
  process.env = { ...originalEnv, SOCIAL_AGENT: 'off', SOCIAL_LLM: 'off' }
  delete process.env.ANTHROPIC_API_KEY
  vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
  vi.mocked(csrfGuard).mockReturnValue(null)
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no network in this test'))
})

afterEach(() => {
  expect(fetchSpy).not.toHaveBeenCalled()
  fetchSpy.mockRestore()
  process.env = originalEnv
  vi.unstubAllEnvs()
})

describe('GET /api/admin/social/pause', () => {
  it('returns the readable view with nothing paused', async () => {
    const res = await GET(req('GET'))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.readable).toBe(true)
    expect(data.flags).toEqual({})
    for (const t of ['threads', 'instagram', 'replies', 'drafts']) {
      expect(data.effective[t]).toEqual({ paused: false, by: null, until: null })
    }
  })

  it('Redis down → readable:false and posting/replies count as paused (fail mode)', async () => {
    R().up = false
    const { data } = await (await GET(req('GET'))).json()
    expect(data.readable).toBe(false)
    expect(data.effective.threads).toMatchObject({ paused: true, by: 'unknown' })
    expect(data.effective.instagram).toMatchObject({ paused: true, by: 'unknown' })
    expect(data.effective.replies).toMatchObject({ paused: true, by: 'unknown' })
    expect(data.effective.drafts).toMatchObject({ paused: false, by: 'unknown' })
  })
})

describe('POST /api/admin/social/pause', () => {
  it('pauses threads until a time, returns the new view, the cron reads it, audit written', async () => {
    const until = inHours(12)
    const res = await POST(req('POST', { scope: 'threads', until, reason: '이벤트 대기' }))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.flags.threads).toMatchObject({
      scope: 'threads',
      until,
      setBy: 'admin@example.com',
      via: 'button',
    })
    expect(data.effective.threads).toMatchObject({ paused: true, by: 'threads', until })
    expect(data.effective.instagram.paused).toBe(false)
    expect(await isPaused('threads')).toMatchObject({ paused: true, by: 'threads' })
    expect(auditRows()).toEqual([
      expect.objectContaining({
        adminEmail: 'admin@example.com',
        adminUserId: 'admin-1',
        action: 'social.pause.set',
        targetType: 'social_agent',
        targetId: 'threads',
        success: true,
        metadata: { via: 'button', until, reason: '이벤트 대기', previous: null },
        userAgent: 'vitest-admin',
      }),
    ])
  })

  it("'all' with until:null pauses everything until cleared", async () => {
    const res = await POST(req('POST', { scope: 'all', until: null }))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    for (const t of ['threads', 'instagram', 'replies']) {
      expect(data.effective[t]).toMatchObject({ paused: true, by: 'all', until: null })
    }
    // 전체 정지는 초안 생성을 멈추지 않는다(하루 한 창 — 멈추면 그날 게시가 0).
    expect(data.effective.drafts).toMatchObject({ paused: false })
    expect(R().store.has(pauseKey('all'))).toBe(true)
  })

  it('the audit row records the flag it replaced (button may shorten its own stop)', async () => {
    await POST(req('POST', { scope: 'all', until: null }))
    vi.mocked(logAdminAction).mockClear()
    const until = inHours(2)
    const res = await POST(req('POST', { scope: 'all', until }))
    expect(res.status).toBe(200)
    // 이전 정지는 범위·기한·누른 곳만 — 이메일은 남기지 않는다.
    expect((auditRows()[0].metadata as { previous: unknown }).previous).toEqual({
      scope: 'all',
      until: null,
      via: 'button',
    })
  })

  it('invalid until (past / > 14 days / garbage) → 400 invalid_until, nothing written, failure audited', async () => {
    for (const until of [inHours(-1), inHours(24 * 15), 'tomorrow']) {
      const res = await POST(req('POST', { scope: 'instagram', until }))
      expect(res.status).toBe(400)
      expect((await res.json()).error.code).toBe('invalid_until')
    }
    expect(R().store.has(pauseKey('instagram'))).toBe(false)
    expect(auditRows().every((r) => r.action === 'social.pause.set' && r.success === false)).toBe(
      true
    )
  })

  it('bad payloads → 400 (unknown scope, missing until, long reason, bad JSON)', async () => {
    for (const body of [
      { scope: 'facebook', until: null },
      { scope: 'threads' },
      { scope: 'threads', until: null, reason: 'x'.repeat(201) },
    ]) {
      const res = await POST(req('POST', body))
      expect(res.status).toBe(400)
      expect((await res.json()).error.code).toBe('invalid_payload')
    }
    const bad = await POST(req('POST', '{oops'))
    expect(bad.status).toBe(400)
    expect((await bad.json()).error.code).toBe('invalid_json')
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('a write failure while reads work → 503 write_failed_live: says posting is still running', async () => {
    R().failWrites.add(pauseKey('replies'))
    const res = await POST(req('POST', { scope: 'replies', until: null }))
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.error.code).toBe('write_failed_live')
    expect(body.error.message).toContain('아직 저절로 올라가고')
    expect(body.error.message).not.toContain('이미 멈춰')
    // 실제로도 정지되지 않았다 — 문구가 사실과 맞다.
    expect((await isPaused('replies')).paused).toBe(false)
    expect(auditRows()[0]).toMatchObject({
      action: 'social.pause.set',
      success: false,
      errorMessage: 'write_failed',
    })
  })

  it('Redis down (reads fail too) → 503 write_failed with the "already stopped" notice, failure audited', async () => {
    R().up = false
    const res = await POST(req('POST', { scope: 'replies', until: null }))
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.error.code).toBe('write_failed')
    expect(body.error.message).toContain('이미 멈춰')
    expect((await isPaused('replies')).paused).toBe(true)
    expect(auditRows()[0]).toMatchObject({
      action: 'social.pause.set',
      success: false,
      errorMessage: 'write_failed',
    })
  })
})

describe('DELETE /api/admin/social/pause', () => {
  it('clears one scope; the others stay', async () => {
    await POST(req('POST', { scope: 'threads', until: null }))
    await POST(req('POST', { scope: 'instagram', until: null }))
    vi.mocked(logAdminAction).mockClear()
    const res = await DELETE(req('DELETE', undefined, '?scope=threads'))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.effective.threads.paused).toBe(false)
    expect(data.effective.instagram.paused).toBe(true)
    expect(auditRows()).toEqual([
      expect.objectContaining({
        action: 'social.pause.clear',
        targetId: 'threads',
        success: true,
        metadata: { via: 'button', until: null, reason: '', cleared: ['threads'] },
      }),
    ])
  })

  it("'all' clears all five flags", async () => {
    for (const scope of PAUSE_SCOPES) await POST(req('POST', { scope, until: null }))
    const res = await DELETE(req('DELETE', undefined, '?scope=all'))
    expect(res.status).toBe(200)
    for (const scope of PAUSE_SCOPES) expect(R().store.has(pauseKey(scope))).toBe(false)
    const { data } = await res.json()
    expect(Object.values(data.effective).every((e) => !(e as { paused: boolean }).paused)).toBe(
      true
    )
  })

  it('missing / unknown scope → 400; delete failure → 503 and audited', async () => {
    expect((await DELETE(req('DELETE'))).status).toBe(400)
    expect((await DELETE(req('DELETE', undefined, '?scope=nope'))).status).toBe(400)
    R().failWrites.add(pauseKey('drafts'))
    const res = await DELETE(req('DELETE', undefined, '?scope=drafts'))
    expect(res.status).toBe(503)
    expect(auditRows()[0]).toMatchObject({ action: 'social.pause.clear', success: false })
  })
})

describe('protection', () => {
  it('non-admin → 403 on GET/POST/DELETE, nothing written or audited', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    const statuses = [
      (await GET(req('GET'))).status,
      (await POST(req('POST', { scope: 'all', until: null }))).status,
      (await DELETE(req('DELETE', undefined, '?scope=all'))).status,
    ]
    expect(statuses).toEqual([403, 403, 403])
    expect(R().store.size).toBe(0)
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('CSRF is required on POST and DELETE', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VITEST', 'false')
    vi.mocked(csrfGuard).mockReturnValue(
      new Response(JSON.stringify({ error: 'csrf_validation_failed' }), { status: 403 }) as never
    )
    const post = await POST(req('POST', { scope: 'all', until: null }))
    expect(post.status).toBe(403)
    expect(await post.json()).toEqual({ error: 'csrf_validation_failed' })
    expect((await DELETE(req('DELETE', undefined, '?scope=all'))).status).toBe(403)
    expect(R().store.size).toBe(0)
    expect((await GET(req('GET'))).status).toBe(200)
  })
})
