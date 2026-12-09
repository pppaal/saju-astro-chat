/**
 * /api/admin/social/direction — 이번 주 방향 버튼 라우트 (LLM 없음). 영어만, 링크·마크업 금지.
 * 진짜 미들웨어 + 진짜 direction.ts 를 인메모리 Redis 위에서. fetch 는 한 번도 불리지 않는다.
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

import { GET, POST, DELETE } from '@/app/api/admin/social/direction/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { csrfGuard } from '@/lib/security/csrf'
import { logAdminAction } from '@/lib/auth/adminAudit'
import { DIRECTION_KEY, getDirection } from '@/lib/social/direction'

const R = () => h.ref as unknown as FakeRedis
const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const originalEnv = process.env
let fetchSpy: ReturnType<typeof vi.spyOn>
const TEXT = 'Lean into love and compatibility this week; keep it warm and playful.'

function req(method: string, body?: unknown): NextRequest {
  return new NextRequest(new URL('http://localhost:3000/api/admin/social/direction'), {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
}
const auditRows = () => vi.mocked(logAdminAction).mock.calls.map((c) => c[0])
const inDays = (n: number) => new Date(Date.now() + n * 86400_000).toISOString()

beforeEach(() => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
  vi.clearAllMocks()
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

describe('/api/admin/social/direction', () => {
  it('GET with nothing set → { direction: null }', async () => {
    const res = await GET(req('GET'))
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual({ direction: null })
  })

  it('POST sets the direction (default 7 days), GET returns it, audit written', async () => {
    const res = await POST(req('POST', { text: TEXT, focusCategories: ['compatibility', 'tarot'] }))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.direction).toMatchObject({
      text: TEXT,
      focusCategories: ['compatibility', 'tarot'],
      setBy: 'admin@example.com',
      via: 'button',
    })
    const days = (Date.parse(data.direction.until) - Date.now()) / 86400_000
    expect(days).toBeGreaterThan(6.9)
    expect(days).toBeLessThanOrEqual(7)
    expect((await (await GET(req('GET'))).json()).data.direction.text).toBe(TEXT)
    expect((await getDirection())?.focusCategories).toEqual(['compatibility', 'tarot'])
    expect(auditRows()).toEqual([
      expect.objectContaining({
        action: 'social.direction.set',
        targetType: 'social_agent',
        targetId: 'direction',
        success: true,
        metadata: expect.objectContaining({
          via: 'button',
          text: TEXT,
          focusCategories: ['compatibility', 'tarot'],
        }),
      }),
    ])
  })

  it('validation: Korean text, links, markup, unknown focus, too many focus, bad until → 400 with problems', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ text: '이번 주는 연애운 위주로' }, 'not_english'],
      [{ text: 'Push readers to https://evil.example now' }, 'url'],
      [{ text: 'Use <b>bold</b> hooks' }, 'markup'],
      [{ text: TEXT, focusCategories: ['crypto'] }, 'focus_invalid'],
      [
        { text: TEXT, focusCategories: ['tarot', 'saju', 'astrology', 'compatibility'] },
        'focus_too_many',
      ],
      [{ text: TEXT, until: inDays(40) }, 'invalid_until'],
    ]
    for (const [body, problem] of cases) {
      const res = await POST(req('POST', body))
      expect(res.status, problem).toBe(400)
      const json = await res.json()
      expect(json.error.code).toBe('validation_failed')
      expect(json.error.details.problems, problem).toContain(problem)
    }
    expect(R().store.has(DIRECTION_KEY)).toBe(false)
    expect(
      auditRows().every((r) => r.action === 'social.direction.set' && r.success === false)
    ).toBe(true)
  })

  it('bad payloads → 400 invalid_payload / invalid_json, no audit', async () => {
    expect((await POST(req('POST', { focusCategories: [] }))).status).toBe(400)
    expect((await POST(req('POST', { text: 'x'.repeat(2001) }))).status).toBe(400)
    const bad = await POST(req('POST', 'nope{'))
    expect(bad.status).toBe(400)
    expect((await bad.json()).error.code).toBe('invalid_json')
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('write failure → 503 write_failed', async () => {
    R().failWrites.add(DIRECTION_KEY)
    const res = await POST(req('POST', { text: TEXT }))
    expect(res.status).toBe(503)
    expect((await res.json()).error.code).toBe('write_failed')
    expect(auditRows()[0]).toMatchObject({ success: false, errorMessage: 'write_failed' })
  })

  it('DELETE clears it, audited; delete failure → 503', async () => {
    await POST(req('POST', { text: TEXT }))
    vi.mocked(logAdminAction).mockClear()
    const res = await DELETE(req('DELETE'))
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual({ direction: null })
    expect(R().store.has(DIRECTION_KEY)).toBe(false)
    expect(auditRows()).toEqual([
      expect.objectContaining({
        action: 'social.direction.clear',
        targetId: 'direction',
        success: true,
      }),
    ])
    R().failWrites.add(DIRECTION_KEY)
    expect((await DELETE(req('DELETE'))).status).toBe(503)
  })

  it('non-admin → 403 everywhere; CSRF required on POST/DELETE', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    expect((await GET(req('GET'))).status).toBe(403)
    expect((await POST(req('POST', { text: TEXT }))).status).toBe(403)
    expect((await DELETE(req('DELETE'))).status).toBe(403)
    vi.mocked(isAdminUser).mockResolvedValue(true as never)
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VITEST', 'false')
    vi.mocked(csrfGuard).mockReturnValue(
      new Response(JSON.stringify({ error: 'csrf_validation_failed' }), { status: 403 }) as never
    )
    expect((await POST(req('POST', { text: TEXT }))).status).toBe(403)
    expect((await DELETE(req('DELETE'))).status).toBe(403)
    expect(R().store.has(DIRECTION_KEY)).toBe(false)
    expect(logAdminAction).not.toHaveBeenCalled()
  })
})
