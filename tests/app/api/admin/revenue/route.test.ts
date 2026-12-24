/**
 * Tests for Admin Revenue & Credit-economy API
 * GET /api/admin/revenue?days=N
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
    bonusCreditPurchase: { findMany: vi.fn(), aggregate: vi.fn() },
    creditTransaction: { aggregate: vi.fn(), findMany: vi.fn() },
  },
}))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/admin/packRefunds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/packRefunds')>()),
  findPackRefunds: vi.fn(),
}))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/revenue/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'
import { findPackRefunds, type PackRefund } from '@/lib/admin/packRefunds'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function req(days?: string): NextRequest {
  const url = new URL('http://localhost:3000/api/admin/revenue')
  if (days !== undefined) url.searchParams.set('days', days)
  return new NextRequest(url)
}

function setupAdmin() {
  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)
  // 2건: plus 팩(70크레딧=₩24,900) 1건(오늘) + mega(140=₩44,900) 1건
  vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
    { amount: 70, createdAt: new Date() },
    { amount: 140, createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) },
  ] as any)
  vi.mocked(prisma.bonusCreditPurchase.aggregate)
    .mockResolvedValueOnce({ _sum: { amount: 1000 } } as any) // issuedPaid
    .mockResolvedValueOnce({ _sum: { amount: 300 } } as any) // issuedFree
    .mockResolvedValueOnce({ _sum: { remaining: 400 } } as any) // outstandingPaid
    .mockResolvedValueOnce({ _sum: { remaining: 70 } } as any) // outstandingFree
    .mockResolvedValueOnce({ _sum: { remaining: 50 } } as any) // expiredLost
  // CONSUME −620, 서비스 오류 환급(REFUND) +13
  vi.mocked(prisma.creditTransaction.aggregate).mockImplementation((async (args: any) =>
    args.where.type === 'REFUND' ? { _sum: { amount: 13 } } : { _sum: { amount: -620 } }) as any)
  // 기본: 기간 내 환불 없음
  vi.mocked(findPackRefunds).mockResolvedValue(new Map())
}

// The filter that spending uses (src/lib/credits/lotValidity.ts).
const LIVE_LOT = {
  expired: false,
  OR: [
    { expiresAt: { gt: expect.any(Date) } },
    { stripePaymentId: { not: null }, createdAt: { gt: expect.any(Date) } },
  ],
}

describe('GET /api/admin/revenue', () => {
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

  // zod 검증 도입 후: 잘못된 days 는 silent clamp(→30) 대신 422 거부.
  // setupAdmin() 은 mockResolvedValueOnce 큐를 쌓는데 422 는 DB 도달 전에
  // 끊겨 큐가 다음 테스트로 새므로, 여기선 세션/어드민 mock 만 직접 세팅.
  it.each(['999', '0', 'abc'])('rejects invalid days=%s with 422', async (days) => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    const res = await GET(req(days))
    expect(res.status).toBe(422)
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR')
  })

  it('maps credit packs to KRW and sums window/today revenue', async () => {
    setupAdmin()
    const data = (await (await GET(req('30'))).json()).data
    expect(data.revenue.windowKrw).toBe(24900 + 44900)
    expect(data.revenue.todayKrw).toBe(24900) // only the plus pack is today
    // USD 정가(센트) — 고객 가격표 기준 주 지표: plus $19.99 + mega $34.99
    expect(data.revenue.windowUsdCents).toBe(1999 + 3499)
    expect(data.revenue.todayUsdCents).toBe(1999)
    expect(data.revenue.unmatchedCount).toBe(0)
    expect(data.revenue.purchaseCount).toBe(2)
    // byPack sorted by krw desc → mega first
    expect(data.revenue.byPack[0]).toMatchObject({ credits: 140, count: 1, krw: 44900 })
    // daily array has one entry per day
    expect(data.revenue.daily).toHaveLength(30)
    // R1 회귀: 마지막 버킷은 *오늘* 이어야 하고 오늘 매출이 거기 담겨야 한다.
    // (직전엔 버킷이 어제에서 끝나 오늘 매출이 차트에서 통째로 누락됐다.)
    const todayKey = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10) // KST
    const last = data.revenue.daily[data.revenue.daily.length - 1]
    expect(last.date).toBe(todayKey)
    expect(last.krw).toBe(24900)
    // 환불 없음 → 순매출 = 총매출, 환불액 0
    expect(data.revenue.netKrw).toBe(24900 + 44900)
    expect(data.revenue.refundedKrw).toBe(0)
  })

  it('subtracts stripe, admin and self refunds from net revenue', async () => {
    setupAdmin()
    // 30일 시드와 같은 3건: plus(stripe_refund) + standard(admin_refund) + mega(self_refund).
    const r = (
      paymentId: string,
      reason: PackRefund['reason'],
      packCredits: number,
      creditsRevoked: number,
      extra = {}
    ) =>
      [
        paymentId,
        {
          paymentId,
          reason,
          packCredits,
          creditsRevoked,
          userId: 'u',
          refundedAt: new Date(),
          ...extra,
        },
      ] as const
    vi.mocked(findPackRefunds).mockResolvedValue(
      new Map<string, PackRefund>([
        r('pi_plus', 'stripe_refund', 70, 67),
        r('pi_std', 'admin_refund', 30, 26, {
          actual: { originalAmount: 999, refundAmount: 940, feeWithheld: 59 },
        }),
        r('pi_mega', 'self_refund', 140, 140),
      ])
    )
    const data = (await (await GET(req('30'))).json()).data
    // 환불 집합은 기간 시작 이후로 조회
    expect(vi.mocked(findPackRefunds).mock.calls[0][0]).toHaveProperty('since')
    expect(data.revenue.windowKrw).toBe(24900 + 44900) // 총매출 불변
    // 관리자 환불은 실제 환불액: 원결제 999 = standard USD 정가 → USD 결제로 보고 940
    // 센트를 그대로 뺀다. 원화는 같은 비율(940/999)을 원화 정가에 적용 → ₩12,138.
    const adminKrw = Math.round((12900 * 940) / 999)
    expect(data.revenue.refundedKrw).toBe(24900 + adminKrw + 44900)
    expect(data.revenue.netKrw).toBe(24900 + 44900 - (24900 + adminKrw + 44900))
    // USD: plus 1999(정가) + standard 940(실제) + mega 3499(정가)
    expect(data.revenue.refundedUsdCents).toBe(1999 + 940 + 3499)
    expect(data.revenue.netUsdCents).toBe(1999 + 3499 - (1999 + 940 + 3499))
    // 실제 금액이 없는 Stripe 대시보드·셀프 환불 2건은 정가 추정
    expect(data.revenue.refundedUsdCentsEstimated).toBe(2)
    expect(data.refunds).toMatchObject({
      count: 3,
      krw: 24900 + adminKrw + 44900,
      usdCents: 1999 + 940 + 3499,
      usdEstimatedCount: 2,
      creditsRefunded: 67 + 26 + 140,
    })
    const admin = data.refunds.items.find((i: any) => i.reason === 'admin_refund')
    expect(admin).toMatchObject({
      reasonLabel: '관리자 환불',
      usdCents: 940,
      usdEstimated: false,
      listUsdCents: 999,
      krw: adminKrw,
    })
    expect(admin.actual).toEqual({ originalAmount: 999, refundAmount: 940, feeWithheld: 59 })
    const self = data.refunds.items.find((i: any) => i.reason === 'self_refund')
    expect(self).toMatchObject({ usdCents: 3499, usdEstimated: true, krw: 44900 })
  })

  it('uses the refunded share when the charge was not the USD list price', async () => {
    setupAdmin()
    // 원결제 12,900 = standard 원화 정가 → 원화 결제로 보고 원화는 실제 12,200,
    // USD 는 환불 비율(12200/12900)을 USD 정가 999 에 적용한 추정.
    vi.mocked(findPackRefunds).mockResolvedValue(
      new Map<string, PackRefund>([
        [
          'pi_std_krw',
          {
            paymentId: 'pi_std_krw',
            reason: 'admin_refund',
            packCredits: 30,
            creditsRevoked: 30,
            userId: 'u',
            refundedAt: new Date(),
            actual: { originalAmount: 12900, refundAmount: 12200, feeWithheld: 700 },
          },
        ],
      ])
    )
    const data = (await (await GET(req('30'))).json()).data
    expect(data.revenue.refundedKrw).toBe(12200)
    expect(data.revenue.refundedUsdCents).toBe(Math.round((999 * 12200) / 12900))
    expect(data.revenue.refundedUsdCentsEstimated).toBe(1)
    expect(data.refunds.items[0]).toMatchObject({ usdEstimated: true, listUsdCents: 999 })
  })

  it('uses Korea-time days: today starts at KST midnight and the chart sums to the window', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // 2026-12-09 20:47 KST
    vi.setSystemTime(new Date('2026-12-09T11:47:00Z'))
    try {
      setupAdmin()
      vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
        { amount: 8, createdAt: new Date('2026-12-08T15:40:00Z') }, // 00:40 KST today
        { amount: 70, createdAt: new Date('2026-12-09T10:00:00Z') }, // 19:00 KST today
        { amount: 30, createdAt: new Date('2026-12-02T22:30:00Z') }, // 12-03 07:30 KST (first day)
        { amount: 30, createdAt: new Date('2026-12-02T23:06:00Z') }, // 12-03 08:06 KST (first day)
      ] as any)
      const data = (await (await GET(req('7'))).json()).data
      // 윈도 시작 = 6일 전 KST 자정
      const where = vi.mocked(prisma.bonusCreditPurchase.findMany).mock.calls[0][0] as any
      expect(new Date(where.where.createdAt.gte).toISOString()).toBe('2026-12-02T15:00:00.000Z')
      expect(data.timeZone).toBe('한국시간')
      expect(data.revenue.todayKrw).toBe(2900 + 24900)
      expect(data.revenue.daily.map((d: any) => d.date)).toEqual([
        '2026-12-03',
        '2026-12-04',
        '2026-12-05',
        '2026-12-06',
        '2026-12-07',
        '2026-12-08',
        '2026-12-09',
      ])
      expect(data.revenue.daily[0]).toMatchObject({ krw: 12900 * 2, count: 2 })
      const sumKrw = data.revenue.daily.reduce((s: number, d: any) => s + d.krw, 0)
      const sumCount = data.revenue.daily.reduce((s: number, d: any) => s + d.count, 0)
      expect(sumKrw).toBe(data.revenue.windowKrw)
      expect(sumCount).toBe(data.revenue.purchaseCount)
    } finally {
      vi.useRealTimers()
    }
  })

  it('flags purchases whose credit count matches no current pack', async () => {
    setupAdmin()
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
      { amount: 12, createdAt: new Date() }, // mini
      { amount: 40, createdAt: new Date() }, // 옛 팩 크기
    ] as any)
    const data = (await (await GET(req('30'))).json()).data
    expect(data.revenue.unmatchedCount).toBe(1)
    expect(data.revenue.windowUsdCents).toBe(499 + Math.round((40 * 499) / 12))
    expect(data.revenue.byPack.find((p: any) => p.credits === 40).pack).toBe('기타 (40)')
  })

  it('reports credit economy, consumed as absolute value', async () => {
    setupAdmin()
    const data = (await (await GET(req())).json()).data
    expect(data.credits).toEqual({
      issuedPaid: 1000,
      issuedFree: 300,
      consumed: 607, // 순소비 = 620 − 오류 환급 13
      consumedGross: 620,
      serviceRefunded: 13,
      outstanding: 470,
      outstandingPaid: 400,
      outstandingFree: 70,
      expiredLost: 50,
    })
    // 미사용 잔여는 유료/무료로 나누고, 만료시각이 지난 lot 은 뺀다.
    const aggCalls = vi
      .mocked(prisma.bonusCreditPurchase.aggregate)
      .mock.calls.map((c) => (c[0] as any).where)
    expect(aggCalls[2]).toMatchObject({
      stripePaymentId: { not: null },
      ...LIVE_LOT,
    })
    expect(aggCalls[3]).toMatchObject({ stripePaymentId: null, ...LIVE_LOT })
    // refunds 통계는 @/lib/admin/packRefunds(Stripe·관리자·셀프 환불) 기준.
    expect(data.refunds).toEqual({
      count: 0,
      krw: 0,
      usdCents: 0,
      usdEstimatedCount: 0,
      creditsRefunded: 0,
      items: [],
    })
  })

  it('returns 500 on db error', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockRejectedValue(new Error('boom'))
    expect((await GET(req())).status).toBe(500)
  })
})
