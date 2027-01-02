/**
 * 결제 목록 대조 — Stripe 가 끝났다고 한 팩 결제마다 크레딧이 들어갔는지. 한 시간이 지나야 말하고,
 * 이미 해결된 것(복구 · 손으로 넣음 · 환불)은 말하지 않으며, 다 읽지 못하면 "다 맞아요"라고 하지 않는다.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  bonusCreditPurchase: { findMany: vi.fn() },
  adminAuditLog: { findMany: vi.fn() },
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: db }))

import { readPaidList } from '@/lib/money/paidList'
import { CREDIT_PACKS } from '@/lib/config/pricing'

const NOW = new Date('2027-01-04T06:00:00.000Z')
const MIN = 60
const seconds = NOW.getTime() / 1000
const ago = (minutes: number) => seconds - minutes * MIN

interface Made {
  id?: string
  minutes?: number
  type?: string
  paid?: string
  refunded?: boolean
  paidMinutes?: number
  userId?: string
}
let n = 0
function payment(made: Made = {}) {
  const id = made.id ?? `${++n}`
  return {
    id: `cs_${id}`,
    created: ago(made.minutes ?? 61),
    payment_status: made.paid ?? 'paid',
    metadata: {
      type: made.type ?? 'credit_pack',
      creditPack: 'mini',
      userId: made.userId ?? `user-${id}`,
    },
    payment_intent: {
      id: `pi_${id}`,
      latest_charge: {
        created: ago(made.paidMinutes ?? made.minutes ?? 61),
        refunded: made.refunded ?? false,
        amount_refunded: 0,
      },
    },
  }
}

const list = vi.fn()
const stripe = { checkout: { sessions: { list } } } as unknown as Parameters<typeof readPaidList>[0]
const answer = (data: unknown[], has_more = false) => ({ data, has_more })
const look = () => readPaidList(stripe, NOW, 5_000)

beforeEach(() => {
  vi.resetAllMocks()
  n = 0
  db.bonusCreditPurchase.findMany.mockResolvedValue([])
  db.adminAuditLog.findMany.mockResolvedValue([])
})

describe('who is missing', () => {
  it('names a payment of 61 minutes without credits, and stays silent at 59', async () => {
    list.mockResolvedValue(
      answer([payment({ id: 'old', minutes: 61 }), payment({ id: 'new', minutes: 59 })])
    )
    expect(await look()).toEqual({ missing: ['pi_old'], read: true })
  })

  it('counts the hour from the payment, not from the opened window', async () => {
    list.mockResolvedValue(answer([payment({ minutes: 300, paidMinutes: 5 })]))
    expect(await look()).toEqual({ missing: [], read: true })
  })

  it('leaves out everything that is no paid credit pack', async () => {
    list.mockResolvedValue(
      answer([payment({ type: 'year_report' }), payment({ paid: 'unpaid' }), payment({ type: '' })])
    )
    expect(await look()).toEqual({ missing: [], read: true })
    expect(db.bonusCreditPurchase.findMany).not.toHaveBeenCalled()
  })

  it('is content when the credits are there', async () => {
    list.mockResolvedValue(answer([payment({ id: 'a' })]))
    db.bonusCreditPurchase.findMany.mockResolvedValue([{ stripePaymentId: 'pi_a' }])
    expect(await look()).toEqual({ missing: [], read: true })
  })
})

describe('what somebody already settled', () => {
  const settle = (row: object) =>
    db.adminAuditLog.findMany.mockResolvedValue([
      { targetId: null, metadata: null, createdAt: new Date(NOW.getTime() - 30 * 60_000), ...row },
    ])

  beforeEach(() => list.mockResolvedValue(answer([payment({ id: 'a', userId: 'anna' })])))

  it('a repair line, by the payment or by its window', async () => {
    settle({ action: 'reconcile_purchase', targetId: 'pi_a' })
    expect((await look()).missing).toEqual([])
    settle({ action: 'reconcile_purchase', targetId: 'pi_x', metadata: { sessionId: 'cs_a' } })
    expect((await look()).missing).toEqual([])
  })

  it('credits given by hand to the same member after the payment', async () => {
    const pack = CREDIT_PACKS.mini.credits
    settle({ action: 'grant_credits', targetId: 'anna', metadata: { amount: pack } })
    expect((await look()).missing).toEqual([])
    settle({ action: 'grant_credits', targetId: 'anna', metadata: { amount: pack - 1 } })
    expect((await look()).missing).toEqual(['pi_a'])
    settle({ action: 'grant_credits', targetId: 'bea', metadata: { amount: pack } })
    expect((await look()).missing).toEqual(['pi_a'])
    settle({
      action: 'grant_credits',
      targetId: 'anna',
      metadata: { amount: pack },
      createdAt: new Date(NOW.getTime() - 3 * 60 * 60_000),
    })
    expect((await look()).missing).toEqual(['pi_a'])
  })

  it('one gift by hand settles one payment, the oldest', async () => {
    const pack = CREDIT_PACKS.mini.credits
    const gift = (minutes: number, amount = pack) => ({
      action: 'grant_credits',
      targetId: 'anna',
      metadata: { amount },
      createdAt: new Date(NOW.getTime() - minutes * 60_000),
    })
    list.mockResolvedValue(
      answer([
        payment({ id: 'late', minutes: 120, userId: 'anna' }),
        payment({ id: 'early', minutes: 300, userId: 'anna' }),
      ])
    )
    db.adminAuditLog.findMany.mockResolvedValue([gift(30)])
    expect((await look()).missing).toEqual(['pi_late'])
    db.adminAuditLog.findMany.mockResolvedValue([gift(200), gift(30)])
    expect((await look()).missing).toEqual([])
    // 이미 크레딧이 있는 결제는 선물을 쓰지 않는다.
    db.bonusCreditPurchase.findMany.mockResolvedValue([{ stripePaymentId: 'pi_early' }])
    db.adminAuditLog.findMany.mockResolvedValue([gift(30)])
    expect((await look()).missing).toEqual([])
  })

  it('a payment that was given back', async () => {
    list.mockResolvedValue(answer([payment({ refunded: true })]))
    expect((await look()).missing).toEqual([])
  })
})

describe('reading honestly', () => {
  it('asks Stripe for finished windows of three days and for nothing else', async () => {
    list.mockResolvedValue(answer([]))
    await look()
    expect(list.mock.calls[0][0]).toMatchObject({
      status: 'complete',
      limit: 100,
      created: { gte: seconds - 3 * 24 * 60 * MIN },
    })
  })

  it('reads on page by page', async () => {
    list
      .mockResolvedValueOnce(answer([payment({ id: 'a' })], true))
      .mockResolvedValueOnce(answer([payment({ id: 'b' })]))
    expect(await look()).toEqual({ missing: ['pi_a', 'pi_b'], read: true })
    expect(list.mock.calls[1][0]).toMatchObject({ starting_after: 'cs_a' })
  })

  it('says so when there are more pages than it reads, and still names what it found', async () => {
    list.mockImplementation(async () => answer([payment()], true))
    const { missing, read } = await look()
    expect(read).toBe(false)
    expect(missing.length).toBeGreaterThan(0)
    expect(list.mock.calls.length).toBeLessThanOrEqual(5)
  })

  it('says "not read" when Stripe fails, hangs or is not set up', async () => {
    list.mockRejectedValue(new Error('No such key: made-up-key'))
    expect(await look()).toEqual({ missing: [], read: false })
    expect(await readPaidList(null, NOW, 5_000)).toEqual({ missing: [], read: false })

    vi.useFakeTimers()
    list.mockReturnValue(new Promise(() => {}))
    const hanging = look()
    await vi.advanceTimersByTimeAsync(5_100)
    expect(await hanging).toEqual({ missing: [], read: false })
    vi.useRealTimers()
  })

  it('accuses nobody when our own table could not be read', async () => {
    list.mockResolvedValue(answer([payment()]))
    db.bonusCreditPurchase.findMany.mockRejectedValue(new Error('away'))
    expect(await look()).toEqual({ missing: [], read: false })
  })

  it('still names a payment when only the log of repairs could not be read', async () => {
    list.mockResolvedValue(answer([payment({ id: 'a' }), payment({ id: 'b' })]))
    db.bonusCreditPurchase.findMany.mockResolvedValue([{ stripePaymentId: 'pi_b' }])
    db.adminAuditLog.findMany.mockRejectedValue(new Error('away'))
    expect(await look()).toEqual({ missing: ['pi_a'], read: false })
  })
})
