/**
 * GET /api/admin/payments-config — 어드민 전용(401/403), 1분 캐시(?refresh=1 로 우회),
 * 쿼리 검증, Stripe 는 읽기만.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 9,
    reset: Date.now() + 60000,
    limit: 10,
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

const retrieve = vi.fn()
const list = vi.fn()
vi.mock('@/lib/stripe/client', () => ({
  getStripeOrNull: vi.fn(() => ({ prices: { retrieve }, paymentMethodConfigurations: { list } })),
}))

import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function req(query = ''): NextRequest {
  return new NextRequest(new URL(`http://localhost:3000/api/admin/payments-config${query}`))
}

async function freshRoute() {
  vi.resetModules()
  return (await import('@/app/api/admin/payments-config/route')).GET
}

beforeEach(() => {
  retrieve.mockReset()
  list.mockReset()
  retrieve.mockResolvedValue({ currency: 'usd', unit_amount: 499, active: true, type: 'one_time' })
  list.mockResolvedValue({ data: [] })
  vi.stubEnv('STRIPE_PRICE_CREDIT_MINI', 'price_MINI00000000000001')
  vi.stubEnv('STRIPE_PRICE_CREDIT_STARTER', '')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('GET /api/admin/payments-config', () => {
  it('requires a signed-in admin', async () => {
    const GET = await freshRoute()
    vi.mocked(getServerSession).mockResolvedValue(null as any)
    expect((await GET(req())).status).toBe(401)
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await GET(req())).status).toBe(403)
    expect(retrieve).not.toHaveBeenCalled()
  })

  it('returns the report and caches it briefly; refresh=1 re-reads Stripe', async () => {
    const GET = await freshRoute()
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)

    const r1 = await GET(req())
    expect(r1.status).toBe(200)
    const j1 = await r1.json()
    const d1 = j1.data ?? j1
    expect(d1.cached).toBe(false)
    expect(d1.packs.find((p: any) => p.pack === 'mini').ok).toBe(true)
    expect(d1.packs.find((p: any) => p.pack === 'starter').issues).toEqual(['missing_env'])
    const callsAfterFirst = retrieve.mock.calls.length
    expect(callsAfterFirst).toBeGreaterThan(0)

    const r2 = await GET(req())
    const d2 = (await r2.json()).data
    expect(d2.cached).toBe(true)
    expect(retrieve.mock.calls.length).toBe(callsAfterFirst)

    const r3 = await GET(req('?refresh=1'))
    expect((await r3.json()).data.cached).toBe(false)
    expect(retrieve.mock.calls.length).toBeGreaterThan(callsAfterFirst)
  })

  it('rejects unknown query params', async () => {
    const GET = await freshRoute()
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    expect((await GET(req('?refresh=yes'))).status).toBe(422)
    expect((await GET(req('?key=1'))).status).toBe(422)
  })
})
