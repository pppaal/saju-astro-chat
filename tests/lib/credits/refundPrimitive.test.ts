/**
 * Shared refund primitive — claimBonusPurchaseForRefund / rollbackBonusPurchaseRefundClaim.
 *
 * me/refund-credit-pack 과 admin/refund-credit-pack 이 복붙해 갖고 있던 "현금 환불
 * 전 원자적 크레딧 회수 + 실패 시 롤백" 로직을 단일 출처로 흡수한 것. 한 군데만
 * 고치면 나머지에 같은 TOCTOU 가 남던 두더지잡기를 끝낸다. 불변식을 직접 단언.
 */

import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

let txMock: {
  bonusCreditPurchase: { updateMany: ReturnType<typeof vi.fn> }
  $executeRaw: ReturnType<typeof vi.fn>
  creditTransaction: { create: ReturnType<typeof vi.fn> }
}

const { updateMany } = vi.hoisted(() => ({ updateMany: vi.fn() }))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    bonusCreditPurchase: { updateMany },
    // 인터랙티브 트랜잭션 — 콜백을 txMock 으로 실행.
    $transaction: vi.fn(async (cb: (tx: typeof txMock) => unknown) => cb(txMock)),
  },
}))

import {
  claimBonusPurchaseForRefund,
  rollbackBonusPurchaseRefundClaim,
  takeOverRefundClaim,
} from '@/lib/credits/creditService'

function setupTx(claimCount = 1) {
  txMock = {
    bonusCreditPurchase: { updateMany: vi.fn().mockResolvedValue({ count: claimCount }) },
    $executeRaw: vi.fn().mockResolvedValue(1),
    creditTransaction: { create: vi.fn().mockResolvedValue({}) },
  }
}

const baseClaim = {
  purchaseId: 'p1',
  ownerUserId: 'user-1',
  amount: 100,
  expectedRemaining: 100,
  reason: 'self_refund',
  initiatedBy: 'self' as const,
  sourceRef: 'pi_1',
}

describe('claimBonusPurchaseForRefund', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setupTx(1)
  })

  it('원자적 claim 성공 — 조건부 updateMany(remaining===expected && !expired) + 회수 + REVOKE', async () => {
    const res = await claimBonusPurchaseForRefund(baseClaim)

    expect(res).toMatchObject({ claimed: true, reclaimed: 100, alreadyUsed: 0 })
    expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'p1',
          userId: 'user-1',
          expired: false,
          remaining: 100,
        }),
        data: expect.objectContaining({ remaining: 0, expired: true }),
      })
    )
    // 잔액 회수(raw UPDATE) + REVOKE 원장.
    expect(txMock.$executeRaw).toHaveBeenCalledTimes(1)
    expect(txMock.creditTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'REVOKE', pool: 'BONUS', amount: -100 }),
      })
    )
  })

  it('잡은 시각을 팩에 적고 돌려준다 — 되돌리거나 이어 갈 때 같은 claim 인지 이걸로 안다', async () => {
    const res = await claimBonusPurchaseForRefund(baseClaim)
    const [{ data }] = txMock.bonusCreditPurchase.updateMany.mock.calls[0]
    expect(res.claimedAt).toBeInstanceOf(Date)
    expect(data.expiresAt).toEqual(res.claimedAt)
  })

  it('원장에 Stripe 환불이 아직 열려 있다고 적는다 — 추천 보상 회수에는 Stripe 환불이 없다', async () => {
    await claimBonusPurchaseForRefund(baseClaim)
    await claimBonusPurchaseForRefund({ ...baseClaim, initiatedBy: 'system' })
    const [self, system] = txMock.creditTransaction.create.mock.calls.map(
      ([{ data }]) => data.metadata
    )
    expect(self).toMatchObject({ stripeRefund: 'open' })
    expect(system).not.toHaveProperty('stripeRefund')
  })

  it('TOCTOU — 그 사이 remaining 변동/이미 만료(count 0) 면 claimed:false, 회수 안 함', async () => {
    setupTx(0)
    const res = await claimBonusPurchaseForRefund(baseClaim)
    expect(res.claimed).toBe(false)
    expect(txMock.$executeRaw).not.toHaveBeenCalled()
    expect(txMock.creditTransaction.create).not.toHaveBeenCalled()
  })

  it('requireSourcePurchase=true 면 where 에 source:purchase 가드 추가(me/)', async () => {
    await claimBonusPurchaseForRefund({ ...baseClaim, requireSourcePurchase: true })
    expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ source: 'purchase' }) })
    )
  })

  it('미지정(admin) 이면 where 에 source 가드 없음', async () => {
    await claimBonusPurchaseForRefund(baseClaim)
    const where = txMock.bonusCreditPurchase.updateMany.mock.calls[0][0].where
    expect(where).not.toHaveProperty('source')
  })

  it('force 로 부분 사용 pack(expectedRemaining<amount) — reclaim/alreadyUsed 분리', async () => {
    const res = await claimBonusPurchaseForRefund({
      ...baseClaim,
      expectedRemaining: 70,
      reason: 'admin_refund',
      initiatedBy: 'admin',
      actorUserId: 'admin-1',
    })
    expect(res).toMatchObject({ claimed: true, reclaimed: 70, alreadyUsed: 30 })
    expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ remaining: 70 }) })
    )
    // admin 메타에 adminUserId.
    const txData = txMock.creditTransaction.create.mock.calls[0][0].data
    expect(txData.metadata).toMatchObject({
      adminUserId: 'admin-1',
      reclaimed: 70,
      alreadyUsed: 30,
    })
  })

  it('expectedRemaining=0(이미 다 쓴 pack force 환불) — pack 만 만료, 잔액/원장 미변경', async () => {
    const res = await claimBonusPurchaseForRefund({ ...baseClaim, expectedRemaining: 0 })
    expect(res).toMatchObject({ claimed: true, reclaimed: 0, alreadyUsed: 100 })
    expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledTimes(1)
    expect(txMock.$executeRaw).not.toHaveBeenCalled()
    expect(txMock.creditTransaction.create).not.toHaveBeenCalled()
  })
})

describe('takeOverRefundClaim', () => {
  const NOW = new Date('2026-12-24T09:00:00.000Z')

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ now: NOW })
    updateMany.mockResolvedValue({ count: 1 })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('내가 본 그 claim 일 때만 넘겨받는다', async () => {
    const seen = new Date('2026-12-24T08:00:00.000Z')
    expect(await takeOverRefundClaim('p1', 'user-1', seen)).toEqual(NOW)
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', userId: 'user-1', expired: true, remaining: 0, expiresAt: seen },
      data: { expiresAt: NOW },
    })
  })

  it('그 사이 다른 요청이 넘겨받았거나 되돌렸으면 null', async () => {
    updateMany.mockResolvedValue({ count: 0 })
    expect(await takeOverRefundClaim('p1', 'user-1', new Date(0))).toBeNull()
  })

  it('같은 순간이거나 서버 시계가 뒤여도 새 시각은 언제나 다르다', async () => {
    const seen = new Date(NOW.getTime() + 5)
    expect(await takeOverRefundClaim('p1', 'user-1', seen)).toEqual(new Date(NOW.getTime() + 6))
    expect(await takeOverRefundClaim('p1', 'user-1', NOW)).toEqual(new Date(NOW.getTime() + 1))
  })
})

describe('rollbackBonusPurchaseRefundClaim', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setupTx(1)
  })

  const claimedAt = new Date('2026-12-24T09:00:00.000Z')
  const baseRollback = {
    purchaseId: 'p1',
    ownerUserId: 'user-1',
    claimedAt,
    reclaimed: 100,
    restoreRemaining: 100,
    restoreExpiresAt: new Date('2026-09-01T00:00:00Z'),
    reason: 'self_refund_rollback',
    initiatedBy: 'self' as const,
    sourceRef: 'pi_1',
  }

  it('pack 복원(remaining/expired/expiresAt) + 잔액 재지급 + GRANT 원장', async () => {
    expect(await rollbackBonusPurchaseRefundClaim(baseRollback)).toBe(true)
    expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'p1',
        userId: 'user-1',
        expired: true,
        remaining: 0,
        expiresAt: claimedAt,
      },
      data: { remaining: 100, expired: false, expiresAt: baseRollback.restoreExpiresAt },
    })
    expect(txMock.$executeRaw).toHaveBeenCalledTimes(1)
    expect(txMock.creditTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'GRANT', pool: 'BONUS', amount: 100 }),
      })
    )
  })

  it('다른 요청이 이 환불을 이어받았으면 아무것도 돌려주지 않는다', async () => {
    setupTx(0)
    expect(await rollbackBonusPurchaseRefundClaim(baseRollback)).toBe(false)
    expect(txMock.$executeRaw).not.toHaveBeenCalled()
    expect(txMock.creditTransaction.create).not.toHaveBeenCalled()
  })

  it('reclaimed=0 이면 pack 만 복원하고 잔액/원장은 안 건드린다', async () => {
    await rollbackBonusPurchaseRefundClaim({
      ...baseRollback,
      reclaimed: 0,
      restoreRemaining: 0,
      reason: 'admin_refund_rollback',
      initiatedBy: 'admin',
    })
    expect(txMock.bonusCreditPurchase.updateMany).toHaveBeenCalledTimes(1)
    expect(txMock.$executeRaw).not.toHaveBeenCalled()
    expect(txMock.creditTransaction.create).not.toHaveBeenCalled()
  })
})
