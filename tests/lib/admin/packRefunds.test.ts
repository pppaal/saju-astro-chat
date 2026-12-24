/**
 * findPackRefunds — 크레딧팩 환불 집합(Stripe 대시보드·관리자·셀프, 롤백 제외).
 * 매출 순액이 'stripe_refund' 만 빼던 버그의 회귀 잠금.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    creditTransaction: { findMany: vi.fn() },
    adminAuditLog: { findMany: vi.fn() },
    bonusCreditPurchase: { findMany: vi.fn() },
  },
}))

import { prisma } from '@/lib/db/prisma'
import { findPackRefunds, PACK_REFUND_REASONS } from '@/lib/admin/packRefunds'

const at = (iso: string) => new Date(iso)

// 시드와 같은 모양: TU22 stripe_refund(plus) + 추천 회수, TU35 admin_refund(standard),
// TU58 self_refund(mega), TU64 admin_refund 후 롤백.
const HISTORY = [
  {
    sourceRef: 'pi_22',
    type: 'REVOKE',
    reason: 'stripe_refund',
    amount: -67,
    createdAt: at('2026-12-02T14:39:39Z'),
  },
  {
    sourceRef: 'pi_64',
    type: 'REVOKE',
    reason: 'admin_refund',
    amount: -12,
    createdAt: at('2026-12-04T11:39:39Z'),
  },
  {
    sourceRef: 'pi_64',
    type: 'GRANT',
    reason: 'admin_refund_rollback',
    amount: 12,
    createdAt: at('2026-12-04T11:39:41Z'),
  },
  {
    sourceRef: 'pi_35',
    type: 'REVOKE',
    reason: 'admin_refund',
    amount: -26,
    createdAt: at('2026-12-05T13:39:39Z'),
  },
  {
    sourceRef: 'pi_58',
    type: 'REVOKE',
    reason: 'self_refund',
    amount: -140,
    createdAt: at('2026-12-07T10:39:39Z'),
  },
]

function setup(audits: unknown[] = []) {
  vi.mocked(prisma.creditTransaction.findMany).mockImplementation((async (args: any) => {
    if (args.where.type === 'REVOKE') {
      return HISTORY.filter((h) => h.type === 'REVOKE').map((h) => ({ sourceRef: h.sourceRef }))
    }
    return HISTORY.filter((h) => args.where.sourceRef.in.includes(h.sourceRef))
  }) as any)
  vi.mocked(prisma.adminAuditLog.findMany).mockResolvedValue(audits as any)
  vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
    { stripePaymentId: 'pi_22', amount: 70, userId: 'u22' },
    { stripePaymentId: 'pi_35', amount: 30, userId: 'u35' },
    { stripePaymentId: 'pi_58', amount: 140, userId: 'u58' },
    { stripePaymentId: 'pi_64', amount: 12, userId: 'u64' },
  ] as any)
}

describe('findPackRefunds', () => {
  beforeEach(() => vi.clearAllMocks())

  it('queries every refund reason, not only stripe_refund', async () => {
    setup()
    const since = at('2026-11-10T00:00:00Z')
    await findPackRefunds({ since })
    const first = vi.mocked(prisma.creditTransaction.findMany).mock.calls[0][0] as any
    expect(first.where.type).toBe('REVOKE')
    expect(first.where.reason).toEqual({ in: [...PACK_REFUND_REASONS] })
    expect(first.where.reason.in).toEqual(['stripe_refund', 'admin_refund', 'self_refund'])
    expect(first.where.reason.in).not.toContain('referral_reversed_on_refund')
    expect(first.where.createdAt).toEqual({ gte: since })
    const audit = vi.mocked(prisma.adminAuditLog.findMany).mock.calls[0][0] as any
    expect(audit.where).toMatchObject({ action: 'refund_credit_pack', success: true })
  })

  it('returns stripe, admin and self refunds and drops rolled-back attempts', async () => {
    setup()
    const map = await findPackRefunds({ since: at('2026-11-10T00:00:00Z') })
    expect(Array.from(map.keys()).sort()).toEqual(['pi_22', 'pi_35', 'pi_58'])
    expect(map.get('pi_22')).toMatchObject({
      reason: 'stripe_refund',
      packCredits: 70,
      creditsRevoked: 67,
    })
    expect(map.get('pi_35')).toMatchObject({
      reason: 'admin_refund',
      packCredits: 30,
      userId: 'u35',
    })
    expect(map.get('pi_58')).toMatchObject({ reason: 'self_refund', packCredits: 140 })
    expect(map.has('pi_64')).toBe(false)
  })

  it('attaches the audited real amount to admin refunds', async () => {
    setup([
      {
        targetId: 'pi_35',
        createdAt: at('2026-12-05T13:39:42Z'),
        metadata: { originalAmount: 999, refundAmount: 940, feeWithheld: 59, creditsRevoked: 26 },
      },
    ])
    const map = await findPackRefunds({ since: at('2026-11-10T00:00:00Z') })
    expect(map.get('pi_35')?.actual).toEqual({
      originalAmount: 999,
      refundAmount: 940,
      feeWithheld: 59,
    })
  })

  it('passes the recorded currency on', async () => {
    setup([
      {
        targetId: 'pi_35',
        createdAt: at('2026-12-28T00:00:00Z'),
        metadata: { originalAmount: 5900, refundAmount: 5900, feeWithheld: 0, currency: 'krw' },
      },
    ])
    const map = await findPackRefunds({ since: at('2026-11-10T00:00:00Z') })
    expect(map.get('pi_35')?.actual).toMatchObject({ refundAmount: 5900, currency: 'krw' })
  })

  it('adds an audited admin refund that reclaimed nothing (no REVOKE row)', async () => {
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([] as any)
    vi.mocked(prisma.adminAuditLog.findMany).mockResolvedValue([
      {
        targetId: 'pi_used',
        createdAt: at('2026-12-06T00:00:00Z'),
        metadata: { originalAmount: 1999, refundAmount: 1900, feeWithheld: 99, creditsRevoked: 0 },
      },
    ] as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
      { stripePaymentId: 'pi_used', amount: 70, userId: 'u9' },
    ] as any)
    const map = await findPackRefunds({})
    expect(map.get('pi_used')).toMatchObject({
      reason: 'admin_refund',
      packCredits: 70,
      creditsRevoked: 0,
    })
  })

  it('marks a refund that Stripe has not confirmed yet', async () => {
    const revoke = (sourceRef: string, metadata: unknown, day: string) => ({
      sourceRef,
      type: 'REVOKE',
      reason: 'self_refund',
      amount: -30,
      createdAt: at(day),
      metadata,
    })
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      revoke('pi_wait', { stripeRefund: 'open' }, '2026-12-20T00:00:00Z'),
      revoke('pi_done', { stripeRefund: 're_1' }, '2026-12-20T00:00:00Z'),
      revoke('pi_old', null, '2026-12-01T00:00:00Z'),
    ] as any)
    vi.mocked(prisma.adminAuditLog.findMany).mockResolvedValue([])
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([])
    const map = await findPackRefunds({})
    expect(map.get('pi_wait')?.open).toBe(true)
    expect(map.get('pi_done')?.open).toBe(false)
    expect(map.get('pi_old')?.open).toBe(false)
  })

  it('short-circuits on an empty id list', async () => {
    const map = await findPackRefunds({ paymentIds: [] })
    expect(map.size).toBe(0)
    expect(prisma.creditTransaction.findMany).not.toHaveBeenCalled()
  })
})
