/**
 * Tests for Admin User Detail API
 * GET /api/admin/users/[id] — drill-down on a single user.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 59,
    reset: Date.now() + 60000,
    limit: 60,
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
    user: { findUnique: vi.fn() },
    userCredits: { findUnique: vi.fn() },
    bonusCreditPurchase: {
      count: vi.fn(),
      findMany: vi.fn(),
      aggregate: vi.fn(),
      findFirst: vi.fn(),
    },
    tarotReading: { count: vi.fn(), findMany: vi.fn() },
    counselorChatSession: { count: vi.fn(), findMany: vi.fn() },
    creditTransaction: { findMany: vi.fn(), aggregate: vi.fn() },
  },
}))
vi.mock('@/lib/admin/packRefunds', () => ({
  findPackRefunds: vi.fn(async () => new Map()),
  PACK_REFUND_REASON_LABEL: {
    stripe_refund: 'Stripe 대시보드 환불',
    admin_refund: '관리자 환불',
    self_refund: '고객 셀프 환불',
  },
}))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/users/[id]/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'
import { findPackRefunds } from '@/lib/admin/packRefunds'

const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }

function call(id: string) {
  const req = new NextRequest(new URL(`http://localhost:3000/api/admin/users/${id}`))
  return GET(req, { params: Promise.resolve({ id }) })
}

// 원장 findMany 는 두 번 불린다: 소비 외 행(type: { not: 'CONSUME' })과 CONSUME 행.
function mockLedger(other: unknown[], consumes: unknown[]) {
  vi.mocked(prisma.creditTransaction.findMany).mockImplementation(async (args: any) =>
    args?.where?.type === 'CONSUME' ? (consumes as any) : (other as any)
  )
}

function setupHappyPath() {
  vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
  vi.mocked(isAdminUser).mockResolvedValue(true)
  vi.mocked(prisma.user.findUnique).mockResolvedValue({
    id: 'u1',
    email: 'a@b.com',
    name: 'Alice',
    role: 'user',
    image: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    passwordHash: null,
    accounts: [{ provider: 'google' }],
  } as any)
  vi.mocked(prisma.userCredits.findUnique).mockResolvedValue({
    plan: 'free',
    monthlyCredits: 10,
    usedCredits: 4,
    bonusCredits: 120,
    totalBonusReceived: 200,
  } as any)
  vi.mocked(prisma.bonusCreditPurchase.count).mockResolvedValue(3)
  vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
    {
      amount: 100,
      remaining: 80,
      source: 'purchase',
      expired: false,
      createdAt: new Date('2026-05-01T00:00:00Z'),
      stripePaymentId: 'pi_1',
    },
  ] as any)
  vi.mocked(prisma.tarotReading.count).mockResolvedValue(5)
  vi.mocked(prisma.counselorChatSession.count).mockResolvedValue(2)
  // 타임라인용 최근 활동
  vi.mocked(prisma.tarotReading.findMany).mockResolvedValue([
    { createdAt: new Date('2026-05-20T10:00:00Z') },
  ] as any)
  vi.mocked(prisma.counselorChatSession.findMany).mockResolvedValue([
    {
      id: 's1',
      createdAt: new Date('2026-05-25T10:00:00Z'),
      lastMessageAt: new Date('2026-05-25T10:00:00Z'),
      type: 'compat',
    },
  ] as any)
  mockLedger(
    [
      {
        createdAt: new Date('2026-06-01T08:00:00Z'),
        amount: 2,
        reason: 'counselor_stream_empty',
        type: 'REFUND',
      },
    ],
    [
      {
        createdAt: new Date('2026-06-01T09:00:00Z'),
        amount: -1,
        metadata: { apiRoute: 'counselor/realtime', activityRef: 'old-session' },
      },
    ]
  )
  // 신규: 구매·소비 집계 + 첫 결제 시각.
  // aggregate 2회: 실결제 구매 합(_sum.amount), 지금 차감 가능한 lot 합(_sum.remaining).
  vi.mocked(prisma.bonusCreditPurchase.aggregate).mockImplementation(async (args: any) =>
    args?._sum?.remaining
      ? ({ _sum: { remaining: 150 } } as any)
      : ({ _sum: { amount: 100 } } as any)
  )
  vi.mocked(prisma.creditTransaction.aggregate).mockResolvedValue({
    _sum: { amount: -7 },
  } as any)
  vi.mocked(prisma.bonusCreditPurchase.findFirst).mockResolvedValue({
    createdAt: new Date('2026-05-01T00:00:00Z'),
  } as any)
}

describe('GET /api/admin/users/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.ADMIN_EMAILS = 'admin@example.com'
  })
  afterEach(() => {
    delete process.env.ADMIN_EMAILS
  })

  it('rejects unauthenticated requests', async () => {
    vi.mocked(getServerSession).mockResolvedValue(null)
    expect((await call('u1')).status).toBe(401)
  })

  it('rejects non-admin users', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await call('u1')).status).toBe(403)
  })

  it('returns 404 when the user does not exist', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null)
    const res = await call('ghost')
    expect(res.status).toBe(404)
    expect((await res.json()).error.message).toBe('user_not_found')
  })

  it('returns full drill-down: profile, credits, activity, purchases', async () => {
    setupHappyPath()
    const res = await call('u1')
    const data = (await res.json()).data

    expect(res.status).toBe(200)
    expect(data.user).toMatchObject({
      id: 'u1',
      email: 'a@b.com',
      role: 'user',
      hasPassword: false,
      providers: ['google'],
    })
    expect(data.credits).toMatchObject({
      usable: 120, // bonus-only — frozen monthly(10)/used(4) 무시
      bonusCredits: 120,
      totalBonusReceived: 200,
    })
    expect(data.activity).toMatchObject({ tarot: 5, counselor: 2, total: 7 })
    expect(data.purchases.paidCount).toBe(3)
    expect(data.purchases.recent[0]).toMatchObject({
      amount: 100,
      remaining: 80,
      source: 'purchase',
    })
  })

  it('returns a merged timeline sorted by time desc', async () => {
    setupHappyPath()
    const data = (await (await call('u1')).json()).data
    // tarot/counselor/purchase/credit 가 모두 섞여 들어온다 (Reading 모델 제거됨)
    const types = data.timeline.map((e: { type: string }) => e.type)
    expect(types).toContain('tarot')
    expect(types).toContain('counselor')
    expect(types).toContain('purchase')
    expect(types).toContain('credit')
    // 시간 내림차순
    const ats = data.timeline.map((e: { at: string }) => e.at)
    expect([...ats]).toEqual([...ats].sort().reverse())
    // 궁합 상담 라벨 매핑 확인
    expect(data.timeline.find((e: { type: string }) => e.type === 'counselor').label).toBe(
      '궁합 상담'
    )
  })

  it('usable balance is the smaller of the ledger counter and the spendable lots', async () => {
    setupHappyPath()
    // 만료 시각이 지났지만 만료 크론 전인 lot 30 → 카운터 120 이지만 쓸 수 있는 건 90.
    vi.mocked(prisma.bonusCreditPurchase.aggregate).mockImplementation(async (args: any) =>
      args?._sum?.remaining
        ? ({ _sum: { remaining: 90 } } as any)
        : ({ _sum: { amount: 100 } } as any)
    )
    const data = (await (await call('u1')).json()).data
    expect(data.credits).toMatchObject({ usable: 90, bonusCredits: 120 })
    const validWhere = vi
      .mocked(prisma.bonusCreditPurchase.aggregate)
      .mock.calls.map((c) => c[0] as any)
      .find((a) => a._sum.remaining)
    // The filter that spending uses (src/lib/credits/lotValidity.ts).
    expect(validWhere.where).toMatchObject({
      userId: 'u1',
      expired: false,
      OR: [
        { expiresAt: { gt: expect.any(Date) } },
        { stripePaymentId: { not: null }, createdAt: { gt: expect.any(Date) } },
      ],
    })
  })

  it('marks refunded packs and labels refund ledger rows as refunds, not accruals', async () => {
    setupHappyPath()
    vi.mocked(findPackRefunds).mockResolvedValueOnce(
      new Map([
        ['pi_1', { paymentId: 'pi_1', reason: 'admin_refund', userId: 'u1', packCredits: 100 }],
        [
          'pi_other',
          { paymentId: 'pi_other', reason: 'self_refund', userId: 'someone-else', packCredits: 30 },
        ],
      ]) as any
    )
    mockLedger(
      [
        {
          createdAt: new Date('2026-06-02T09:00:00Z'),
          amount: -80,
          reason: 'admin_refund',
          type: 'REVOKE',
        },
        {
          createdAt: new Date('2026-06-01T09:00:00Z'),
          amount: 2,
          reason: 'counselor_stream_empty',
          type: 'REFUND',
        },
      ],
      []
    )
    const data = (await (await call('u1')).json()).data
    expect(data.purchases.recent[0]).toMatchObject({
      stripePaymentId: 'pi_1',
      refunded: true,
      refundReason: '관리자 환불',
    })
    expect(data.spend).toMatchObject({ refundedCount: 1, refundedCredits: 100 })
    const labels = data.timeline.map((e: any) => e.label)
    expect(labels).toContain('회수·환불')
    expect(labels).toContain('오류 환급')
    const revoke = data.timeline.find((e: any) => e.type === 'refund')
    expect(revoke).toMatchObject({ label: '회수·환불', detail: '-80 · 관리자 환불' })
    // 환불 조회는 이 유저의 결제로 한정
    expect(vi.mocked(findPackRefunds).mock.calls[0][0]).toEqual({ paymentIds: ['pi_1'] })
  })

  it('shows each event once and groups consumption per session with Korean reasons', async () => {
    setupHappyPath()
    vi.mocked(prisma.counselorChatSession.findMany).mockResolvedValue([
      {
        id: 's-long',
        createdAt: new Date('2026-06-01T00:00:00Z'),
        lastMessageAt: new Date('2026-06-03T12:00:00Z'),
        type: 'destiny',
      },
    ] as any)
    vi.mocked(prisma.tarotReading.findMany).mockResolvedValue([
      { id: 'r1', createdAt: new Date('2026-06-02T10:00:00Z') },
    ] as any)
    const turns = Array.from({ length: 95 }, (_, i) => ({
      createdAt: new Date(Date.UTC(2026, 5, 3, 10, i)),
      amount: -1,
      metadata: { apiRoute: 'counselor/realtime', activityRef: 's-long' },
    }))
    mockLedger(
      [
        {
          createdAt: new Date('2026-06-02T11:00:00Z'),
          amount: 1,
          reason: 'tarot_claude_error',
          type: 'REFUND',
        },
      ],
      [
        ...turns,
        {
          createdAt: new Date('2026-06-02T10:00:30Z'),
          amount: -2,
          metadata: { apiRoute: 'tarot/interpret-stream', activityRef: 'r1' },
        },
        {
          createdAt: new Date('2026-06-02T10:05:00Z'),
          amount: -1,
          metadata: { apiRoute: 'tarot/followup', activityRef: 'r1' },
        },
        {
          createdAt: new Date('2026-05-01T10:00:00Z'),
          amount: -3,
          metadata: { apiRoute: 'compatibility/counselor', activityRef: 'gone' },
        },
        {
          createdAt: new Date('2026-04-01T10:00:00Z'),
          amount: -25,
          metadata: { apiRoute: 'year-report', activityRef: 'yr1' },
        },
      ]
    )
    const data = (await (await call('u1')).json()).data
    const tl = data.timeline as any[]

    // 상담 1개 = 한 줄, 95턴이 묶여 붙고 마지막 메시지 시각에 놓인다
    const session = tl.filter((e) => e.type === 'counselor')
    expect(session).toHaveLength(1)
    expect(session[0]).toMatchObject({
      label: '사주 상담',
      detail: '−95 크레딧 · 95회 차감',
      at: '2026-06-03T12:00:00.000Z',
      startedAt: '2026-06-01T00:00:00.000Z',
    })
    // 타로 리딩 + 후속 질문이 리딩 행에 묶임
    expect(tl.find((e) => e.type === 'tarot').detail).toBe('−3 크레딧 · 2회 차감')
    // 화면에 없는 세션의 소비는 따로 한 줄
    expect(tl.find((e) => e.type === 'consume')).toMatchObject({
      label: '궁합 상담 소비',
      detail: '−3 크레딧 · 1회 차감',
    })
    // 신년 리포트 차감은 '기타'가 아니라 이름이 붙는다
    expect(tl.find((e) => e.label === '2027 신년 리포트 소비')).toMatchObject({
      detail: '−25 크레딧 · 1회 차감',
    })
    // 개별 −1 소비 행은 없다
    expect(tl.filter((e) => e.label === '크레딧 소비')).toHaveLength(0)
    // 원장 reason 은 한국어
    expect(tl.find((e) => e.label === '오류 환급').detail).toBe('+1 · 타로 AI 오류 → 환급')

    // lot 을 만드는 GRANT 는 원장 쪽에서 빠진다(lot 행과 중복)
    const otherWhere = vi
      .mocked(prisma.creditTransaction.findMany)
      .mock.calls.map((c) => c[0] as any)
      .find((a) => a.where.type?.not === 'CONSUME')
    expect(otherWhere.where.NOT.reason.in).toEqual(
      expect.arrayContaining(['grant_purchase', 'signup_bonus', 'grant_referral'])
    )
    expect(otherWhere.where.NOT.reason.in).not.toContain('admin_refund_rollback')

    // 마지막 활동 = 이어서 대화한 세션의 마지막 메시지
    expect(data.activity.lastActiveAt).toBe('2026-06-03T12:00:00.000Z')
    const sessionArgs = vi.mocked(prisma.counselorChatSession.findMany).mock.calls[0][0] as any
    expect(sessionArgs.orderBy).toEqual({ lastMessageAt: 'desc' })
  })

  it('says when the purchase list is cut and how many lots exist', async () => {
    setupHappyPath()
    vi.mocked(prisma.bonusCreditPurchase.count).mockImplementation(async (args: any) =>
      args?.where?.stripePaymentId ? (12 as any) : (13 as any)
    )
    const data = (await (await call('u1')).json()).data
    expect(data.purchases).toMatchObject({ paidCount: 12, totalLots: 13 })
    const listArgs = vi
      .mocked(prisma.bonusCreditPurchase.findMany)
      .mock.calls.map((c) => c[0] as any)
      .find((a) => a.take)
    expect(listArgs.take).toBe(50)
  })

  it('handles a user with no credits row', async () => {
    setupHappyPath()
    vi.mocked(prisma.userCredits.findUnique).mockResolvedValue(null)
    const data = (await (await call('u1')).json()).data
    expect(data.credits).toBeNull()
  })

  it('returns 500 on db error', async () => {
    vi.mocked(getServerSession).mockResolvedValue(adminSession as any)
    vi.mocked(isAdminUser).mockResolvedValue(true)
    vi.mocked(prisma.user.findUnique).mockRejectedValue(new Error('boom'))
    expect((await call('u1')).status).toBe(500)
  })
})
