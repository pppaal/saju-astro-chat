// The charge of one counselor answer, from the credit ledger.
//
// A CONSUME row carries the key of the answer it bought (metadata.turnKey), the
// REFUND row the same key (metadata.transactionId). An answer that was written
// to its end leaves a `finished:<turnKey>` row in RequestIdempotencyLog. So the
// database alone says whether a charge is settled: finished, given back, or
// neither because the server stopped in between or the refund did not go
// through. settleTurnCharges gives the last kind back, once per key
// (refundCreditsOnce).

import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { refundCreditsOnce } from './refundOnce'

/** An answer older than this is not being written any more (longest route limit plus a margin). */
export const TURN_OVER_AFTER_MS = 150_000
/** How far back open charges are looked for. */
const LOOK_BACK_MS = 48 * 60 * 60 * 1000
/** The finished mark outlives the look back. */
const FINISHED_TTL_MS = LOOK_BACK_MS + 2 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** Ledger reasons of an answer that was given back. */
export const TURN_REFUND_REASON = {
  /** It broke off after some words. */
  cutOff: 'counselor_cut_off',
  /** The AI service itself stopped it after some words. */
  stopped: 'counselor_stopped',
  /** It never came, or its text is lost. */
  noAnswer: 'counselor_no_answer',
} as const

export const finishedKey = (turnKey: string) => `finished:${turnKey}`

/** Marks an answer as written to its end: its charge is never given back by settleTurnCharges. */
export async function markTurnFinished(turnKey: string, now: Date = new Date()): Promise<boolean> {
  for (let tries = 0; tries < 3; tries += 1) {
    try {
      await prisma.requestIdempotencyLog.create({
        data: {
          scopedKey: finishedKey(turnKey),
          expiresAt: new Date(now.getTime() + FINISHED_TTL_MS),
        },
      })
      return true
    } catch (err) {
      if ((err as { code?: string } | undefined)?.code === 'P2002') return true
      if (tries === 2) logger.error('[turnCharges] finished mark not written', { err })
    }
  }
  return false
}

export interface TurnLedger {
  /** Keys of the answers whose credit went back. */
  givenBack: Set<string>
  /** Keys whose credit should have gone back just now and did not. */
  owed: Set<string>
  /** Answers of the last 24 hours that the AI service itself stopped halfway. */
  stoppedToday: number
}

const readString = (metadata: unknown, field: string): string | null => {
  if (typeof metadata !== 'object' || metadata === null) return null
  const value = (metadata as Record<string, unknown>)[field]
  return typeof value === 'string' && value ? value : null
}

/**
 * Gives back every charge whose answer is over and was never finished — of one
 * member, or of everybody (nightly). `over` names an answer the caller knows to
 * be over, whatever its age.
 */
export async function settleTurnCharges(
  opts: { userId?: string; over?: string; now?: Date } = {}
): Promise<TurnLedger> {
  const now = opts.now ?? new Date()
  const rows = await prisma.creditTransaction.findMany({
    where: {
      ...(opts.userId ? { userId: opts.userId } : {}),
      type: { in: ['CONSUME', 'REFUND'] },
      createdAt: { gte: new Date(now.getTime() - LOOK_BACK_MS) },
    },
    select: {
      userId: true,
      type: true,
      amount: true,
      reason: true,
      metadata: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 10_000,
  })

  const ledger: TurnLedger = { givenBack: new Set(), owed: new Set(), stoppedToday: 0 }
  const charges = new Map<string, { userId: string; amount: number; at: number }>()
  for (const row of rows) {
    if (row.type === 'REFUND') {
      const key = readString(row.metadata, 'transactionId')
      if (key) ledger.givenBack.add(key)
      if (
        row.reason === TURN_REFUND_REASON.stopped &&
        row.createdAt.getTime() > now.getTime() - DAY_MS
      ) {
        ledger.stoppedToday += 1
      }
      continue
    }
    const key = readString(row.metadata, 'turnKey')
    if (!key) continue
    const amount = Math.abs(row.amount) + (charges.get(key)?.amount ?? 0)
    charges.set(key, { userId: row.userId, amount, at: row.createdAt.getTime() })
  }

  const open = [...charges].filter(
    ([key, charge]) =>
      !ledger.givenBack.has(key) &&
      (key === opts.over || now.getTime() - charge.at > TURN_OVER_AFTER_MS)
  )
  if (open.length === 0) return ledger

  const finished = new Set(
    (
      await prisma.requestIdempotencyLog.findMany({
        where: { scopedKey: { in: open.map(([key]) => finishedKey(key)) } },
        select: { scopedKey: true },
      })
    ).map((r) => r.scopedKey)
  )
  for (const [key, charge] of open) {
    if (key !== opts.over && finished.has(finishedKey(key))) continue
    try {
      await refundCreditsOnce(key, {
        userId: charge.userId,
        creditType: 'reading',
        amount: charge.amount,
        reason: TURN_REFUND_REASON.noAnswer,
        transactionId: key,
      })
      ledger.givenBack.add(key)
    } catch (err) {
      ledger.owed.add(key)
      logger.error('[turnCharges] credit not given back yet', { err })
    }
  }
  return ledger
}
