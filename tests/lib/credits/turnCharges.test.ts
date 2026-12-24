// settleTurnCharges: which charges of counselor answers go back, and that each
// goes back once. Real charge and refund code over a database in memory.
// Made-up members only.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryDb, memoryPrisma, resetMemoryDb, seedMember } from '../../helpers/memoryDb'

vi.mock('@/lib/db/prisma', () => ({ prisma: memoryPrisma, Prisma: {} }))

import { consumeCredits } from '@/lib/credits/creditService'
import { refundCreditsOnce } from '@/lib/credits/refundOnce'
import {
  isCharged,
  markTurnFinished,
  settleTurnCharges,
  TURN_OVER_AFTER_MS,
  TURN_REFUND_REASON,
} from '@/lib/credits/turnCharges'

const HOUR = 3_600_000
const later = (ms: number) => new Date(Date.now() + ms)
const over = () => later(TURN_OVER_AFTER_MS + 1_000)

const credits = (userId: string) =>
  memoryDb().t.userCredits.find((r) => r.userId === userId)?.bonusCredits as number
const refunds = () => (memoryDb().t.creditTransaction ?? []).filter((r) => r.type === 'REFUND')
const answer = (userId: string, turnKey: string, amount = 1) =>
  consumeCredits(userId, 'reading', amount, { apiRoute: 'counselor/realtime', turnKey })
const giveBack = (userId: string, turnKey: string, reason: string) =>
  refundCreditsOnce(turnKey, {
    userId,
    creditType: 'reading',
    amount: 1,
    reason,
    transactionId: turnKey,
  })

describe('settleTurnCharges', () => {
  beforeEach(() => {
    resetMemoryDb()
    seedMember('ann', 10)
    seedMember('ben', 10)
  })

  it('gives back an answer that is over and was never finished, once', async () => {
    await answer('ann', 'k1')
    expect(credits('ann')).toBe(9)

    const first = await settleTurnCharges({ userId: 'ann', now: over() })
    const second = await settleTurnCharges({ userId: 'ann', now: over() })

    expect(credits('ann')).toBe(10)
    expect(refunds()).toHaveLength(1)
    expect(refunds()[0]).toMatchObject({ amount: 1, reason: TURN_REFUND_REASON.noAnswer })
    expect([...first.givenBack]).toEqual(['k1'])
    expect([...second.givenBack]).toEqual(['k1'])
  })

  it('leaves an answer alone that may still be written', async () => {
    await answer('ann', 'k1')
    await settleTurnCharges({ userId: 'ann', now: later(TURN_OVER_AFTER_MS - 5_000) })
    expect(credits('ann')).toBe(9)
  })

  it('leaves a finished answer alone, also after two days', async () => {
    await answer('ann', 'k1')
    expect(await markTurnFinished('k1')).toBe(true)
    for (const hours of [1, 24, 47, 49, 60]) {
      await settleTurnCharges({ userId: 'ann', now: later(hours * HOUR) })
    }
    expect(credits('ann')).toBe(9)
    expect(refunds()).toHaveLength(0)
  })

  it('gives back the full amount of a charge that was split over two lots', async () => {
    memoryDb().t.bonusCreditPurchase = [2, 3].map((remaining, i) => ({
      id: `lot-${i}`,
      userId: 'ann',
      amount: remaining,
      remaining,
      expired: false,
      source: 'purchase',
      expiresAt: later((i + 1) * 24 * HOUR),
      createdAt: new Date(),
    }))
    memoryDb().t.userCredits[0].bonusCredits = 5
    await answer('ann', 'k1', 4)
    expect(credits('ann')).toBe(1)
    await settleTurnCharges({ userId: 'ann', now: over() })
    expect(credits('ann')).toBe(5)
  })

  it('does not touch charges that bought something else', async () => {
    await consumeCredits('ann', 'reading', 3, { apiRoute: 'tarot/interpret-stream' })
    await settleTurnCharges({ userId: 'ann', now: over() })
    expect(credits('ann')).toBe(7)
  })

  it('asks for one member only, and for everybody without a name', async () => {
    await answer('ann', 'k1')
    await answer('ben', 'k2')
    await settleTurnCharges({ userId: 'ann', now: over() })
    expect([credits('ann'), credits('ben')]).toEqual([10, 9])
    await settleTurnCharges({ now: over() })
    expect([credits('ann'), credits('ben')]).toEqual([10, 10])
  })

  it('believes the caller that a named answer is over', async () => {
    await answer('ann', 'k1')
    await markTurnFinished('k1')
    await answer('ann', 'k2')
    const ledger = await settleTurnCharges({ userId: 'ann', over: 'k1' })
    expect([...ledger.givenBack]).toEqual(['k1'])
    expect(credits('ann')).toBe(9)
  })

  it('names a refund that did not go through, and does it the next time', async () => {
    await answer('ann', 'k1')
    memoryDb().fail['userCredits.updateMany'] = 1
    memoryDb().fail['userCredits.update'] = 1
    const first = await settleTurnCharges({ userId: 'ann', now: over() })
    expect([...first.owed]).toEqual(['k1'])
    expect(first.givenBack.size).toBe(0)
    expect(credits('ann')).toBe(9)

    memoryDb().fail['userCredits.updateMany'] = 0
    memoryDb().fail['userCredits.update'] = 0
    const second = await settleTurnCharges({ userId: 'ann', now: over() })
    expect(second.owed.size).toBe(0)
    expect(credits('ann')).toBe(10)
    expect(refunds()).toHaveLength(1)
  })

  it('two at the same moment give back once', async () => {
    await answer('ann', 'k1')
    await Promise.all([
      settleTurnCharges({ userId: 'ann', now: over() }),
      settleTurnCharges({ now: over() }),
      giveBack('ann', 'k1', TURN_REFUND_REASON.cutOff),
    ])
    expect(credits('ann')).toBe(10)
    expect(refunds()).toHaveLength(1)
  })

  it('counts the long parts of the last day that cost nothing, and no outage', async () => {
    for (const [key, reason] of [
      ['a', TURN_REFUND_REASON.stopped],
      ['b', TURN_REFUND_REASON.timeUp],
      ['c', TURN_REFUND_REASON.cutOff],
      ['d', 'counselor_stream_empty'],
    ]) {
      await answer('ann', key)
      await giveBack('ann', key, reason)
    }
    expect((await settleTurnCharges({ userId: 'ann' })).freePartsToday).toBe(2)
    expect((await settleTurnCharges({ userId: 'ann', now: later(25 * HOUR) })).freePartsToday).toBe(
      0
    )
  })

  it('names the charges without a refund', async () => {
    await answer('ann', 'k1')
    await answer('ann', 'k2')
    await giveBack('ann', 'k1', TURN_REFUND_REASON.cutOff)
    expect([...(await settleTurnCharges({ userId: 'ann' })).open]).toEqual(['k2'])
  })

  it('does a refund that was claimed and never written, once, and leaves a fresh claim alone', async () => {
    await answer('ann', 'k1')
    const claim = {
      scopedKey: 'refund:k1',
      createdAt: new Date(),
      expiresAt: later(24 * HOUR),
    }
    memoryDb().t.requestIdempotencyLog = [claim]
    const early = await settleTurnCharges({ userId: 'ann', now: over() })
    expect(early.givenBack.size).toBe(0)
    expect(credits('ann')).toBe(9)

    claim.createdAt = later(-TURN_OVER_AFTER_MS - 1_000)
    await Promise.all([
      settleTurnCharges({ userId: 'ann', now: over() }),
      settleTurnCharges({ now: over() }),
    ])
    await settleTurnCharges({ userId: 'ann', now: over() })
    expect(credits('ann')).toBe(10)
    expect(refunds()).toHaveLength(1)
  })
})

describe('isCharged', () => {
  beforeEach(() => {
    resetMemoryDb()
    seedMember('ann', 10)
    seedMember('ben', 10)
  })

  it('finds the charge of this member and this answer', async () => {
    await answer('ann', 'k1')
    expect(await isCharged('ann', 'k1')).toBe(true)
    expect(await isCharged('ann', 'k2')).toBe(false)
    expect(await isCharged('ben', 'k1')).toBe(false)
  })

  it('says so when the ledger cannot be read', async () => {
    memoryDb().fail['creditTransaction.findMany'] = 1
    expect(await isCharged('ann', 'k1')).toBeNull()
  })
})
