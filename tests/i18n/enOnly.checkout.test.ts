/**
 * 영어 전용(owner decision 20, KO_ENABLED=false 기본값) — 결제 통화 가드.
 *
 * 요청이 locale 'ko' 를 어떤 경로로 실어 와도(x-locale 헤더 · ?locale=ko · locale=ko 쿠키 ·
 * Accept-Language ko) /api/checkout 은 USD Price 로 Stripe 세션을 만든다. 통화는 서버가
 * 로케일 스위치를 거쳐 정한다 — 클라이언트가 KRW 를 고를 수 없다(통화 쇼핑 방지).
 * 실제 prices.ts(통화별 Price 해석)를 그대로 쓰고 Stripe SDK 만 목한다.
 * claim/charge/refund 로직은 건드리지 않는다(이 라우트는 결제 세션 생성만 한다).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

// prices.ts 는 모듈 로드 시 env 를 읽는다 — import 전에 KRW·USD Price 를 모두 심는다.
vi.hoisted(() => {
  for (const pack of ['STARTER', 'MINI', 'STANDARD', 'PLUS', 'MEGA', 'ULTIMATE']) {
    process.env[`STRIPE_PRICE_CREDIT_${pack}`] = `price_${pack.toLowerCase()}_krw`
    process.env[`STRIPE_PRICE_CREDIT_${pack}_USD`] = `price_${pack.toLowerCase()}_usd`
  }
  process.env.STRIPE_SECRET_KEY = 'sk_test_en_only'
  process.env.NEXT_PUBLIC_BASE_URL = 'https://example.com'
})

const mockStripeCheckoutCreate = vi.fn()

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn() }))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/http', () => ({ enforceBodySize: vi.fn() }))
vi.mock('@/lib/security/csrf', () => ({
  csrfGuard: vi.fn(() => null),
  validateOrigin: vi.fn(() => true),
}))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }))
vi.mock('@/lib/credits', () => ({ checkAndConsumeCredits: vi.fn() }))
vi.mock('@/lib/credits/creditRefund', () => ({ refundCredits: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/credits/starterPack', () => ({ isStarterEligible: vi.fn(async () => true) }))
vi.mock('stripe', () => ({
  default: vi.fn().mockImplementation(function () {
    return { checkout: { sessions: { create: mockStripeCheckoutCreate } } }
  }),
}))

import { POST } from '@/app/api/checkout/route'
import { getServerSession } from '@/lib/auth/session'
import { rateLimit } from '@/lib/rateLimit'
import { currencyForLocale, creditsFromLabel } from '@/lib/config/pricing'
import { resolveCheckoutCurrency } from '@/lib/payments/prices'
import { extractLocale } from '@/lib/api/middleware'

function koRequest(path = '/api/checkout?locale=ko'): NextRequest {
  const req = new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ creditPack: 'mini' }),
  })
  req.headers.set('x-locale', 'ko')
  req.headers.set('accept-language', 'ko-KR,ko;q=0.9')
  req.headers.set('cookie', 'locale=ko')
  return req
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(rateLimit).mockResolvedValue({ allowed: true, remaining: 7, headers: {} } as never)
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: 'user-en', email: 'buyer@example.com' },
    expires: '2099-01-01',
  } as never)
  mockStripeCheckoutCreate.mockResolvedValue({ url: 'https://checkout.stripe.com/s', id: 'cs_1' })
})

describe('EN-only — locale input to the money path is always en', () => {
  it('every ko signal on the request resolves to en', () => {
    expect(extractLocale(koRequest())).toBe('en')
  })

  it('currencyForLocale("ko") is USD and the price label is in dollars', () => {
    expect(currencyForLocale('ko')).toBe('USD')
    expect(resolveCheckoutCurrency('ko')).toBe('USD')
    // 라벨은 서버가 확정한 청구 통화를 받는다(A22) — USD Price 가 다 있으니 '$'.
    expect(creditsFromLabel('ko', resolveCheckoutCurrency('ko'))).toMatch(/^\$\d/)
  })
})

describe('EN-only — POST /api/checkout with locale ko still charges USD', () => {
  it('creates the Stripe session with the USD Price of the pack', async () => {
    const res = await POST(koRequest())
    expect(res.status).toBe(200)
    expect(mockStripeCheckoutCreate).toHaveBeenCalledTimes(1)
    const [params] = mockStripeCheckoutCreate.mock.calls[0]
    expect(params.line_items).toEqual([{ price: 'price_mini_usd', quantity: 1 }])
    expect(JSON.stringify(params)).not.toContain('price_mini_krw')
  })
})
