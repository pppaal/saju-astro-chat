/**
 * Tests for Admin Webhook/Payment-event Monitor API
 * GET /api/admin/webhook-events?days=N
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    stripeEventLog: { count: vi.fn(), groupBy: vi.fn(), findMany: vi.fn() },
    pendingCreditRevocation: { findMany: vi.fn() },
    bonusCreditPurchase: { findMany: vi.fn() },
    adminAuditLog: { findMany: vi.fn() },
    $queryRaw: vi.fn(),
  },
}))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/webhook-events/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function req(days?: string): NextRequest {
  const url = new URL('http://localhost:3000/api/admin/webhook-events')
  if (days !== undefined) url.searchParams.set('days', days)
  return new NextRequest(url)
}

// stripeEventLog.findMany 는 두 번 불린다: 결제 완료 실패 후보(where.type.in 있음)와
// 최근 실패 목록. 인자로 갈라 돌려준다.
function mockEventRows(recent: unknown[], candidates: unknown[] = []) {
  vi.mocked(prisma.stripeEventLog.findMany).mockImplementation((async (args: any) =>
    args?.where?.type?.in ? candidates : recent) as any)
}

function setupAdmin() {
  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)
  vi.mocked(prisma.stripeEventLog.count)
    .mockResolvedValueOnce(100) // total
    .mockResolvedValueOnce(3) // failed
  vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
  vi.mocked(prisma.adminAuditLog.findMany).mockResolvedValue([] as any)
  vi.mocked(prisma.$queryRaw).mockResolvedValue([{ n: 0n }] as any)
  vi.mocked(prisma.pendingCreditRevocation.findMany).mockResolvedValue([] as any)
  vi.mocked(prisma.stripeEventLog.groupBy).mockResolvedValue([
    { type: 'checkout.session.completed', success: true, _count: { id: 90 } },
    { type: 'checkout.session.completed', success: false, _count: { id: 2 } },
    { type: 'payment_intent.payment_failed', success: false, _count: { id: 1 } },
    { type: 'invoice.paid', success: true, _count: { id: 7 } },
  ] as any)
  mockEventRows([
    {
      id: 'l1',
      eventId: 'evt_1',
      type: 'payment_intent.payment_failed',
      processedAt: new Date('2026-06-01T10:00:00Z'),
      errorMsg: 'card_declined',
    },
  ])
}

describe('GET /api/admin/webhook-events', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.ADMIN_EMAILS = 'admin@example.com'
  })
  afterEach(() => {
    delete process.env.ADMIN_EMAILS
  })

  it('rejects unauthenticated requests', async () => {
    vi.mocked(getServerSession).mockResolvedValue(null)
    expect((await GET(req())).status).toBe(401)
  })

  it('rejects non-admin users', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await GET(req())).status).toBe(403)
  })

  it('returns totals, success rate and per-type breakdown', async () => {
    setupAdmin()
    const data = (await (await GET(req('7'))).json()).data
    expect(data.total).toBe(100)
    expect(data.failed).toBe(3)
    expect(data.successRate).toBe(97) // (100-3)/100
    // checkout.session.completed: 92 total, 2 failed
    const checkout = data.byType.find((t: any) => t.type === 'checkout.session.completed')
    expect(checkout).toMatchObject({
      type: 'checkout.session.completed',
      total: 92,
      failed: 2,
      handled: true,
    })
    // sorted by failed desc → first has the most failures
    expect(data.byType[0].failed).toBeGreaterThanOrEqual(data.byType[1].failed)
    expect(data.recentFailures[0]).toMatchObject({ eventId: 'evt_1', errorMsg: 'card_declined' })
  })

  it('computes the success rate on handled types only and counts ignored events', async () => {
    setupAdmin()
    const data = (await (await GET(req('7'))).json()).data
    // 처리 대상(checkout.session.completed) 92건 중 2건 실패 → 97.8%
    expect(data.handledTotal).toBe(92)
    expect(data.handledFailed).toBe(2)
    expect(data.handledSuccessRate).toBe(97.8)
    // payment_intent.payment_failed 1 + invoice.paid 7 = 처리 안 하는 타입 8건
    expect(data.ignored).toBe(8)
    const ignoredRow = data.byType.find((t: any) => t.type === 'invoice.paid')
    expect(ignoredRow.handled).toBe(false)
  })

  it('surfaces disputes, retried-OK events and paid-but-uncredited candidates', async () => {
    const now = Date.now()
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.stripeEventLog.count).mockResolvedValueOnce(40).mockResolvedValueOnce(3)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
    vi.mocked(prisma.adminAuditLog.findMany).mockResolvedValue([] as any)
    vi.mocked(prisma.stripeEventLog.groupBy).mockResolvedValue([
      { type: 'checkout.session.completed', success: true, _count: { id: 35 } },
      { type: 'checkout.session.completed', success: false, _count: { id: 1 } },
      { type: 'charge.refunded', success: false, _count: { id: 2 } },
      { type: 'charge.dispute.created', success: true, _count: { id: 1 } },
      { type: 'customer.created', success: true, _count: { id: 1 } },
    ] as any)
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ n: 5n }] as any)
    vi.mocked(prisma.pendingCreditRevocation.findMany).mockResolvedValue([
      {
        stripePaymentIntentId: 'pi_test_pending',
        refundAmountCents: 999,
        currency: 'usd',
        createdAt: new Date(now - 2 * 60 * 60 * 1000),
      },
    ] as any)
    mockEventRows(
      [
        {
          id: 'f1',
          eventId: 'evt_checkout_fail',
          type: 'checkout.session.completed',
          processedAt: new Date(now - 3 * 60 * 60 * 1000),
          errorMsg: "P1001: Can't reach database server",
        },
        {
          id: 'f2',
          eventId: 'evt_refund_stuck',
          type: 'charge.refunded',
          processedAt: new Date(now - 26 * 60 * 60 * 1000),
          errorMsg: null,
        },
        {
          id: 'f3',
          eventId: 'evt_refund_now',
          type: 'charge.refunded',
          processedAt: new Date(now - 30 * 1000),
          errorMsg: null,
        },
      ],
      // 결제 ID 기록 전의 옛 실패 — 복구 여부를 확인할 수 없어 후보로 남는다.
      [{ eventId: 'evt_checkout_fail', metadata: { livemode: true, error: 'P1001' } }]
    )

    const data = (await (await GET(req('30'))).json()).data
    expect(data.disputes).toBe(1)
    expect(data.byType[0]).toMatchObject({ type: 'charge.dispute.created', dispute: true })
    expect(data.retriedOk).toBe(5)
    expect(data.attention.paidNoCredit).toBe(1)
    expect(data.attention.paidNoCreditUnverified).toBe(1)
    expect(data.attention.paidNoCreditResolved).toBe(0)
    expect(data.attention.pendingRevocations).toEqual([
      expect.objectContaining({
        paymentIntentId: 'pi_test_pending',
        refundAmountMinor: 999,
        currency: 'usd',
      }),
    ])
    const [f1, f2, f3] = data.recentFailures
    expect(f1).toMatchObject({ status: 'failed', needsReconcile: true })
    expect(f1.reason).toContain('연결되지 않았어요')
    expect(f2).toMatchObject({ status: 'stuck', needsReconcile: false, reason: null })
    expect(f3).toMatchObject({ status: 'processing' })

    // 재시도 복구 집계는 metadata.error 가 남은 성공 행을 센다.
    const sql = (vi.mocked(prisma.$queryRaw).mock.calls[0][0] as unknown as string[]).join('?')
    expect(sql).toContain(`"success" = true`)
    expect(sql).toContain(`("metadata" ->> 'error') IS NOT NULL`)
    // 결제 완료 실패 후보는 1시간 이전 + checkout 타입 + 실패만
    const paidNoCreditWhere = vi
      .mocked(prisma.stripeEventLog.findMany)
      .mock.calls.map((c) => c[0] as any)
      .find((a) => a.where.type)
    expect(paidNoCreditWhere.where.type.in).toContain('checkout.session.completed')
    expect(paidNoCreditWhere.where.processedAt.lt).toBeInstanceOf(Date)
    expect(paidNoCreditWhere.where.success).toBe(false)
  })

  it('drops paid-no-credit candidates whose payment was credited later', async () => {
    const now = Date.now()
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.stripeEventLog.count).mockResolvedValueOnce(10).mockResolvedValueOnce(5)
    vi.mocked(prisma.stripeEventLog.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ n: 0n }] as any)
    vi.mocked(prisma.pendingCreditRevocation.findMany).mockResolvedValue([] as any)
    const checkoutFail = (eventId: string) => ({
      id: eventId,
      eventId,
      type: 'checkout.session.completed',
      processedAt: new Date(now - 5 * 60 * 60 * 1000),
      errorMsg: 'P2024 pool timeout',
    })
    mockEventRows(
      [checkoutFail('evt_a'), checkoutFail('evt_d')],
      [
        // Stripe 재시도(다른 이벤트 id)가 같은 결제로 구매 행을 만들었다 → 복구됨
        { eventId: 'evt_a', metadata: { sessionId: 'cs_test_a', paymentIntentId: 'pi_test_a' } },
        // 어드민 결제 복구(감사 targetId=pi) → 복구됨
        { eventId: 'evt_b', metadata: { sessionId: 'cs_test_b', paymentIntentId: 'pi_test_b' } },
        // payment intent 없이 session 만 — 결제 복구 감사의 sessionId 로 복구됨
        { eventId: 'evt_c', metadata: { sessionId: 'cs_test_c' } },
        // 아직 크레딧 없음 → 후보
        { eventId: 'evt_d', metadata: { sessionId: 'cs_test_d', paymentIntentId: 'pi_test_d' } },
        // 식별자 없는 옛 실패 → 확인 불가, 후보로 남김
        { eventId: 'evt_e', metadata: { livemode: true, error: 'P1001' } },
      ]
    )
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
      { stripePaymentId: 'pi_test_a' },
    ] as any)
    vi.mocked(prisma.adminAuditLog.findMany).mockResolvedValue([
      { targetId: 'pi_test_b', metadata: { sessionId: 'cs_test_b', userId: 'user81' } },
      { targetId: 'pi_test_other', metadata: { sessionId: 'cs_test_c', userId: 'user82' } },
    ] as any)

    const data = (await (await GET(req('30'))).json()).data
    expect(data.attention).toMatchObject({
      paidNoCredit: 2,
      paidNoCreditUnverified: 1,
      paidNoCreditResolved: 3,
    })
    const byId = Object.fromEntries(data.recentFailures.map((f: any) => [f.eventId, f]))
    expect(byId.evt_a).toMatchObject({ needsReconcile: false, resolved: true })
    expect(byId.evt_d).toMatchObject({ needsReconcile: true, resolved: false })
    // 구매 행은 후보의 payment intent 로만 찾는다
    const purchaseWhere = (vi.mocked(prisma.bonusCreditPurchase.findMany).mock.calls[0][0] as any)
      .where
    expect(purchaseWhere.stripePaymentId.in.sort()).toEqual(['pi_test_a', 'pi_test_b', 'pi_test_d'])
    const auditWhere = (vi.mocked(prisma.adminAuditLog.findMany).mock.calls[0][0] as any).where
    expect(auditWhere).toMatchObject({ action: 'reconcile_purchase', success: true })
  })

  it('defaults to 7 days', async () => {
    setupAdmin()
    expect((await (await GET(req())).json()).data.rangeDays).toBe(7)
  })

  // zod 검증 도입 후: 잘못된 days 는 silent clamp(→7) 대신 422 거부.
  // 오타가 기본값으로 흡수되면 운영자가 잘못된 기간을 보고 있는 걸 모른다.
  // setupAdmin() 은 mockResolvedValueOnce 큐를 쌓는데 422 는 DB 도달 전에
  // 끊겨 큐가 다음 테스트로 새므로, 여기선 세션/어드민 mock 만 직접 세팅.
  it.each(['999', '0', 'abc'])('rejects invalid days=%s with 422', async (days) => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    const res = await GET(req(days))
    expect(res.status).toBe(422)
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
  })

  it('answers no rate at all when no event has arrived', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.stripeEventLog.count).mockResolvedValue(0)
    vi.mocked(prisma.stripeEventLog.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.stripeEventLog.findMany).mockResolvedValue([] as any)
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ n: 0n }] as any)
    vi.mocked(prisma.pendingCreditRevocation.findMany).mockResolvedValue([] as any)
    const data = (await (await GET(req())).json()).data
    expect(data.total).toBe(0)
    expect(data.successRate).toBeNull()
    expect(data.handledSuccessRate).toBeNull()
    expect(data.recentFailures).toEqual([])
  })

  it('gives no rate for the handled types when only other types arrived', async () => {
    setupAdmin()
    vi.mocked(prisma.stripeEventLog.groupBy).mockResolvedValue([
      { type: 'invoice.paid', success: true, _count: { id: 100 } },
    ] as any)
    const data = (await (await GET(req())).json()).data
    expect(data.handledTotal).toBe(0)
    expect(data.handledSuccessRate).toBeNull()
    expect(data.successRate).toBe(97)
  })

  it('returns 500 on db error', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.stripeEventLog.count).mockRejectedValue(new Error('boom'))
    expect((await GET(req())).status).toBe(500)
  })
})
