/**
 * A bought pack can be used for 12 months from the purchase, also when its row still carries an
 * earlier end date. Free credits keep their own, shorter time. Played on a small in-memory table
 * that understands the filters the credit code uses; the clock is fixed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Lot = {
  id: string
  userId: string
  source: string
  stripePaymentId: string | null
  amount: number
  remaining: number
  createdAt: Date
  expiresAt: Date
  expired: boolean
}

const db = vi.hoisted(() => ({
  lots: [] as Lot[],
  counter: 0,
  ledger: [] as Array<{ type: string; amount: number; sourceRef?: string | null }>,
  sql: [] as Array<{ text: string; values: unknown[] }>,
}))

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

vi.mock('@/lib/db/prisma', () => {
  const holds = (value: unknown, rule: unknown): boolean => {
    if (rule === null || typeof rule !== 'object' || rule instanceof Date) return value === rule
    const n = (x: unknown) => (x instanceof Date ? x.getTime() : (x as number))
    return Object.entries(rule as Record<string, unknown>).every(([op, want]) => {
      if (op === 'gt') return n(value) > n(want)
      if (op === 'gte') return n(value) >= n(want)
      if (op === 'lt') return n(value) < n(want)
      if (op === 'lte') return n(value) <= n(want)
      if (op === 'not') return value !== want
      if (op === 'in') return (want as unknown[]).includes(value)
      throw new Error(`filter not known: ${op}`)
    })
  }
  const matches = (lot: Lot, where: Record<string, unknown> = {}): boolean =>
    Object.entries(where).every(([key, rule]) => {
      if (key === 'OR') return (rule as Record<string, unknown>[]).some((w) => matches(lot, w))
      if (key === 'AND') return (rule as Record<string, unknown>[]).every((w) => matches(lot, w))
      if (key === 'NOT') return !matches(lot, rule as Record<string, unknown>)
      return holds(lot[key as keyof Lot], rule)
    })

  const bonusCreditPurchase = {
    findFirst: async (a: { where: Record<string, unknown>; orderBy?: unknown }) =>
      (await bonusCreditPurchase.findMany(a))[0] ?? null,
    findMany: async (a: {
      where: Record<string, unknown>
      orderBy?: unknown
      distinct?: ['userId']
    }) => {
      const found = db.lots
        .filter((l) => matches(l, a.where))
        .filter((l, i, all) => !a.distinct || all.findIndex((o) => o.userId === l.userId) === i)
      const order = [a.orderBy ?? []].flat() as Array<Record<string, 'asc' | 'desc'>>
      return [...found].sort((x, y) => {
        for (const o of order) {
          const [key, dir] = Object.entries(o)[0] as ['expiresAt' | 'createdAt', 'asc' | 'desc']
          const d = x[key].getTime() - y[key].getTime()
          if (d !== 0) return dir === 'asc' ? d : -d
        }
        return 0
      })
    },
    count: async (a: { where: Record<string, unknown> }) =>
      db.lots.filter((l) => matches(l, a.where)).length,
    updateMany: async (a: {
      where: Record<string, unknown>
      data: { remaining?: { decrement?: number; increment?: number }; expired?: boolean }
    }) => {
      const hit = db.lots.filter((l) => matches(l, a.where))
      for (const l of hit) {
        l.remaining += (a.data.remaining?.increment ?? 0) - (a.data.remaining?.decrement ?? 0)
        if (a.data.expired !== undefined) l.expired = a.data.expired
      }
      return { count: hit.length }
    },
  }
  const row = () => ({ userId: 'u1', bonusCredits: db.counter, compatibilityLimit: 0 })
  const client = {
    bonusCreditPurchase,
    userCredits: {
      findUnique: async () => row(),
      update: async (a: {
        data: { bonusCredits?: { decrement?: number; increment?: number } }
      }) => {
        db.counter += (a.data.bonusCredits?.increment ?? 0) - (a.data.bonusCredits?.decrement ?? 0)
        return row()
      },
      updateMany: async (a: { data: { bonusCredits: { decrement: number } } }) => {
        db.counter -= a.data.bonusCredits.decrement
        return { count: 1 }
      },
    },
    creditTransaction: {
      create: async (a: { data: (typeof db.ledger)[number] }) => void db.ledger.push(a.data),
      createMany: async (a: { data: typeof db.ledger }) => void db.ledger.push(...a.data),
    },
    creditRefundLog: { create: async () => ({}) },
    // The locked read of the expiry job: person, now and (when the text asks for it) the moment
    // 12 months ago.
    $queryRaw: async (text: TemplateStringsArray, ...values: unknown[]) => {
      const [uid, now, cutoff] = values as [string, Date, Date | undefined]
      const spares = /"stripePaymentId" IS NULL OR "createdAt" <=/.test(text.join('?'))
      return db.lots
        .filter((l) => l.userId === uid && !l.expired && l.remaining > 0 && l.expiresAt <= now)
        .filter((l) => !spares || !l.stripePaymentId || l.createdAt <= (cutoff as Date))
        .map((l) => ({ id: l.id, remaining: l.remaining }))
    },
    // Two raw writes exist: the counter of the expiry job, and the longer end of bought packs.
    $executeRaw: async (text: TemplateStringsArray, ...values: unknown[]) => {
      const sql = text.join('?')
      db.sql.push({ text: sql, values })
      if (sql.includes('UPDATE "UserCredits"')) {
        db.counter = Math.max(0, db.counter - (values[0] as number))
        return 1
      }
      const months = values[0] as number
      let changed = 0
      for (const l of db.lots) {
        const end = new Date(l.createdAt)
        end.setMonth(end.getMonth() + months)
        if (!l.stripePaymentId || l.expired) continue
        if (l.expiresAt.getTime() >= end.getTime() - 86_400_000) continue
        l.expiresAt = end
        changed++
      }
      return changed
    },
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(client),
  }
  return { prisma: client, Prisma: {} }
})

import { writeFullEndOfBoughtPacks } from '@/lib/credits/lotValidity'
import {
  consumeBonusCreditOnceInTx,
  consumeCredits,
  expireBonusCredits,
  getCreditBalance,
  getValidBonusCredits,
} from '@/lib/credits/creditService'
import { refundCredits } from '@/lib/credits/creditRefund'

const NOW = new Date(2027, 1, 20, 9, 0)
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000)

function lot(source: string, bought: Date, days: number, over: Partial<Lot> = {}): Lot {
  const l: Lot = {
    id: `${source}-${db.lots.length + 1}`,
    userId: 'u1',
    source,
    stripePaymentId: source === 'purchase' ? `pi_${db.lots.length + 1}` : null,
    amount: 5,
    remaining: 5,
    createdAt: bought,
    expiresAt: new Date(bought.getTime() + days * 86_400_000),
    expired: false,
    ...over,
  }
  db.lots.push(l)
  if (!l.expired) db.counter += l.remaining
  return l
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  db.lots.length = 0
  db.ledger.length = 0
  db.sql.length = 0
  db.counter = 0
})
afterEach(() => vi.useRealTimers())

describe('a pack bought before the longer time began', () => {
  it('still counts and can be used after its stored end', async () => {
    const pack = lot('purchase', daysAgo(100), 90)

    expect(await getValidBonusCredits('u1')).toBe(5)
    expect((await getCreditBalance('u1')).remainingCredits).toBe(5)
    expect((await consumeCredits('u1', 'reading', 2)).success).toBe(true)
    expect(await consumeBonusCreditOnceInTx((await import('@/lib/db/prisma')).prisma, 'u1')).toBe(
      true
    )
    expect(pack.remaining).toBe(2)
  })

  it('does not end in the nightly job, with or without the step that writes the longer end', async () => {
    const pack = lot('purchase', daysAgo(100), 90)

    const result = await expireBonusCredits(0)

    expect(result.totalCreditsExpired).toBe(0)
    expect(pack).toMatchObject({ expired: false, remaining: 5 })
    expect(db.counter).toBe(5)
  })

  it('takes back the credit of an answer that failed', async () => {
    const pack = lot('purchase', daysAgo(100), 90, { remaining: 4 })

    await refundCredits({ userId: 'u1', creditType: 'reading', amount: 1, reason: 'test' })

    expect(pack.remaining).toBe(5)
  })

  it('ends after 12 months', async () => {
    const pack = lot('purchase', daysAgo(370), 90)

    expect(await getValidBonusCredits('u1')).toBe(0)
    expect((await consumeCredits('u1', 'reading', 1)).success).toBe(false)
    await expireBonusCredits(0)
    expect(pack.expired).toBe(true)
    expect(db.counter).toBe(0)
  })
})

describe('a failed answer gives its credit back to the lot it came from', () => {
  const giveBack = (amount: number) =>
    refundCredits({ userId: 'u1', creditType: 'reading', amount, reason: 'test' })

  it('a gift that is being used up before a pack that is already open', async () => {
    const pack = lot('purchase', daysAgo(6), 365, { remaining: 4 })
    const gift = lot('gift', daysAgo(1), 90)
    await consumeCredits('u1', 'reading', 1)
    expect([gift.remaining, pack.remaining]).toEqual([4, 4])

    await giveBack(1)

    expect([gift.remaining, pack.remaining]).toEqual([5, 4])
  })

  it('a pack that was opened after the gift was used up', async () => {
    const pack = lot('purchase', daysAgo(6), 365)
    const gift = lot('gift', daysAgo(1), 90)
    await consumeCredits('u1', 'reading', 5)
    await consumeCredits('u1', 'reading', 1)
    expect([gift.remaining, pack.remaining]).toEqual([0, 4])

    await giveBack(1)

    expect([gift.remaining, pack.remaining]).toEqual([0, 5])
  })

  it('an answer that took its credits from both', async () => {
    const pack = lot('purchase', daysAgo(6), 365)
    const gift = lot('gift', daysAgo(1), 90, { remaining: 1 })
    await consumeCredits('u1', 'reading', 2)
    expect([gift.remaining, pack.remaining]).toEqual([0, 4])

    await giveBack(2)

    expect([gift.remaining, pack.remaining]).toEqual([1, 5])
  })
})

describe('free credits keep their time', () => {
  it.each(['signup', 'referral', 'promotion', 'gift'])(
    '%s credits end at their date',
    async (s) => {
      const gift = lot(s, daysAgo(100), 90)

      expect(await getValidBonusCredits('u1')).toBe(0)
      await expireBonusCredits(0)
      expect(gift.expired).toBe(true)
    }
  )

  it('a grant recorded as a purchase without a payment is not a bought pack', async () => {
    const grant = lot('purchase', daysAgo(100), 90, { stripePaymentId: null })

    expect(await getValidBonusCredits('u1')).toBe(0)
    await expireBonusCredits(0)
    expect(grant.expired).toBe(true)
  })

  it('one person with both: only the gift ends', async () => {
    const pack = lot('purchase', daysAgo(100), 90)
    const gift = lot('gift', daysAgo(100), 90)

    const result = await expireBonusCredits(0)

    expect(result.totalCreditsExpired).toBe(5)
    expect([pack.expired, gift.expired]).toEqual([false, true])
    expect(db.counter).toBe(5)
    expect(db.ledger.map((r) => r.sourceRef)).toEqual([gift.id])
  })
})

describe('writeFullEndOfBoughtPacks — the nightly step', () => {
  it('gives packs already sold 12 months from their purchase, once', async () => {
    const pack = lot('purchase', new Date(2026, 11, 1, 10, 0), 90)
    const usedUp = lot('purchase', new Date(2026, 10, 30, 10, 0), 90, { remaining: 0 })

    expect(await writeFullEndOfBoughtPacks(NOW)).toEqual({ extended: 2, endedEarly: 0 })
    expect(pack.expiresAt).toEqual(new Date(2027, 11, 1, 10, 0))
    expect(usedUp.expiresAt).toEqual(new Date(2027, 10, 30, 10, 0))

    expect((await writeFullEndOfBoughtPacks(NOW)).extended).toBe(0)
    expect(pack.expiresAt).toEqual(new Date(2027, 11, 1, 10, 0))
  })

  it('leaves free credits, later dates and packs marked as over alone', async () => {
    const gift = lot('gift', daysAgo(20), 90)
    const long = lot('purchase', daysAgo(20), 400)
    const refunded = lot('purchase', daysAgo(20), 90, { expired: true, remaining: 0 })
    const before = [gift, long, refunded].map((l) => ({ ...l }))

    expect((await writeFullEndOfBoughtPacks(NOW)).extended).toBe(0)
    expect([gift, long, refunded]).toEqual(before)
  })

  it('counts bought packs that ended early with credits left, and changes nothing on them', async () => {
    const ended = lot('purchase', daysAgo(120), 90, { expired: true, remaining: 3 })
    lot('purchase', daysAgo(20), 90, { expired: true, remaining: 0 }) // refunded
    lot('purchase', daysAgo(500), 90, { expired: true, remaining: 3 }) // over anyway

    expect(await writeFullEndOfBoughtPacks(NOW)).toEqual({ extended: 0, endedEarly: 1 })
    expect(ended).toMatchObject({ expired: true, remaining: 3 })
  })

  it('writes dates only: not a flag, not a balance, and only on paid, open rows', async () => {
    await writeFullEndOfBoughtPacks(NOW)
    const { text, values } = db.sql[0]
    expect(text.match(/SET\s+"(\w+)"/)?.[1]).toBe('expiresAt')
    expect(text).toContain('"stripePaymentId" IS NOT NULL')
    expect(text).toContain('"expired" = false')
    expect(values).toEqual([12, 12])
  })
})
