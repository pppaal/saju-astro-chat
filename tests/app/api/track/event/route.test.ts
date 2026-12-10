/**
 * Tests for POST /api/track/event — 결제 길목 이벤트 비콘(FunnelEvent 영구 저장).
 *
 * 실제 withApiMiddleware 를 거친다(레이트리밋·본문 크기 캡 포함). 검증: 고정 목록·고정
 * 라벨만(자유 텍스트·추가 필드 거부), 경로는 pathname 만, 개인정보·원본 UA 미저장,
 * 레이트리밋 초과 시 429.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn() }))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '203.0.113.7') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/funnel/funnelEventStore', async () => {
  // 쓰기만 가짜 — 경로 정제는 실제 함수(자유 텍스트 경로가 저장되지 않는지 끝까지 확인).
  const actual = await vi.importActual<typeof import('@/lib/funnel/funnelEventStore')>(
    '@/lib/funnel/funnelEventStore'
  )
  return {
    recordFunnelEvent: vi.fn(async () => true),
    sanitizeEventPath: actual.sanitizeEventPath,
  }
})
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { POST } from '@/app/api/track/event/route'
import { getServerSession } from '@/lib/auth/session'
import { rateLimit } from '@/lib/rateLimit'
import { recordFunnelEvent } from '@/lib/funnel/funnelEventStore'
import { csrfGuard } from '@/lib/security/csrf'

const UA_DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36'
const UA_THREADS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Barcelona 339.0.0.19.106'
const UA_BOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

function req(body: unknown, ua = UA_DESKTOP, raw = false): NextRequest {
  return new NextRequest('http://localhost:3000/api/track/event', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': ua, host: 'localhost' },
    body: raw ? (body as string) : JSON.stringify(body),
  })
}

const allowed = () => ({
  allowed: true,
  remaining: 59,
  reset: Date.now() + 60000,
  limit: 60,
  headers: new Headers(),
})

const recorded = () =>
  vi.mocked(recordFunnelEvent).mock.calls.map((c) => c[1] as Record<string, unknown>)

describe('POST /api/track/event', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getServerSession).mockResolvedValue(null)
    vi.mocked(rateLimit).mockResolvedValue(allowed() as never)
  })

  it('records a paywall event with context, pathname only and an anonymous visitor hash', async () => {
    const res = await POST(
      req({ type: 'login_prompt_shown', context: 'counselor', path: '/destiny?date=1990-01-01#x' })
    )
    expect(res.status).toBe(200)
    expect((await res.json()).data).toMatchObject({ ok: true })
    const [row] = recorded()
    expect(row).toMatchObject({
      type: 'login_prompt_shown',
      path: '/destiny',
      userId: null,
      source: null,
      meta: { context: 'counselor' },
    })
    expect(typeof row.visitorId).toBe('string')
    expect((row.visitorId as string).length).toBe(32)
    // 생년월일이 실린 쿼리는 어디에도 남지 않는다.
    expect(JSON.stringify(row)).not.toContain('1990')
  })

  it('attaches the signed-in user id, pack and in-app flag (never the raw UA)', async () => {
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'user-7', email: 'a@b.com' },
      expires: '2099-01-01',
    } as never)
    await POST(
      req(
        { type: 'checkout_started', source: 'pricing', pack: 'standard', path: '/pricing' },
        UA_THREADS
      )
    )
    const [row] = recorded()
    expect(row).toMatchObject({
      type: 'checkout_started',
      userId: 'user-7',
      source: 'pricing',
      meta: { pack: 'standard', inApp: 'threads' },
    })
    expect(JSON.stringify(row)).not.toContain('Barcelona')
    expect(JSON.stringify(row)).not.toContain('a@b.com')
  })

  it('stores no path when the path carries free text (the event itself is kept)', async () => {
    const res = await POST(
      req({ type: 'login_prompt_shown', path: '/jane doe jane@x.com 1990-01-01' })
    )
    expect(res.status).toBe(200)
    const [row] = recorded()
    expect(row).toMatchObject({ type: 'login_prompt_shown', path: null })
    expect(JSON.stringify(row)).not.toMatch(/jane|1990/)
  })

  it.each([
    ['unknown type', { type: 'purchase_completed' }],
    ['missing type', { source: 'pricing' }],
    ['free-text source', { type: 'starter_offer_shown', source: 'Jane Doe <jane@x.com>' }],
    ['unknown context', { type: 'login_prompt_shown', context: 'admin' }],
    ['unknown pack', { type: 'checkout_started', pack: 'gold' }],
    ['extra field', { type: 'checkout_started', email: 'jane@x.com' }],
    ['overlong path', { type: 'checkout_started', path: '/' + 'a'.repeat(400) }],
  ])('rejects %s with a validation error and records nothing', async (_label, body) => {
    const res = await POST(req(body))
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
    expect(recordFunnelEvent).not.toHaveBeenCalled()
  })

  it('rejects a broken JSON body', async () => {
    const res = await POST(req('{broken', UA_DESKTOP, true))
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(recordFunnelEvent).not.toHaveBeenCalled()
  })

  it('skips bots without writing', async () => {
    const res = await POST(req({ type: 'credits_depleted_shown' }, UA_BOT))
    expect(res.status).toBe(200)
    expect((await res.json()).data).toMatchObject({ skipped: true })
    expect(recordFunnelEvent).not.toHaveBeenCalled()
  })

  it('answers 200 skipped when the DB write fails (best-effort beacon)', async () => {
    vi.mocked(recordFunnelEvent).mockResolvedValueOnce(false)
    const res = await POST(req({ type: 'starter_offer_clicked', source: 'low_notice' }))
    expect(res.status).toBe(200)
    expect((await res.json()).data).toMatchObject({ skipped: true })
  })

  it('is rate limited per IP (429, nothing recorded)', async () => {
    vi.mocked(rateLimit).mockResolvedValue({ ...allowed(), allowed: false, remaining: 0 } as never)
    const res = await POST(req({ type: 'login_prompt_shown' }))
    expect(res.status).toBe(429)
    expect(recordFunnelEvent).not.toHaveBeenCalled()
    const key = String(vi.mocked(rateLimit).mock.calls[0][0])
    expect(key).toContain('/api/track/event')
    expect(key).toContain('203.0.113.7')
    expect(vi.mocked(rateLimit).mock.calls[0][1]).toMatchObject({ limit: 60, windowSeconds: 60 })
  })

  it('enforces the CSRF origin check outside the test env (403, nothing recorded)', async () => {
    const env = process.env as Record<string, string | undefined>
    const saved = { NODE_ENV: env.NODE_ENV, VITEST: env.VITEST }
    env.NODE_ENV = 'production'
    env.VITEST = 'false'
    vi.mocked(csrfGuard).mockReturnValueOnce(
      new Response(JSON.stringify({ error: 'csrf' }), { status: 403 }) as never
    )
    try {
      const res = await POST(req({ type: 'login_prompt_shown' }))
      expect(res.status).toBe(403)
      expect(csrfGuard).toHaveBeenCalled()
      expect(recordFunnelEvent).not.toHaveBeenCalled()
    } finally {
      env.NODE_ENV = saved.NODE_ENV
      env.VITEST = saved.VITEST
    }
  })
})
