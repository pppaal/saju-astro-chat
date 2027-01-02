// Did everybody who paid for a pack get the credits? Stripe's own list of finished payment windows is
// held against our table, so a payment whose message never reached us is found as well. Reads only.
//
// Settled is: credits in the table, a repair from 결제 점검·복구, credits given by hand to the same
// member after the payment, or money given back. The webhook and the repair page write these lines; the
// repair page has the same rules in one piece with its writing, so they cannot be shared from there.
import type Stripe from 'stripe'
import { PAID_NO_CREDIT_AFTER_MS } from '@/lib/admin/stripeEvents'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { prisma } from '@/lib/db/prisma'
import { inTime, soon } from '@/lib/sales/soon'

export interface PaidList {
  /** Payment numbers (pi_…) without credits. */
  missing: string[]
  /** false: not everything could be read, so "none missing" is not known. */
  read: boolean
}

/** Only the one question this file asks. */
export interface PaidListStripe {
  checkout: { sessions: Pick<Stripe['checkout']['sessions'], 'list'> }
}

const DAY_MS = 24 * 60 * 60 * 1000
const LOOK_BACK_MS = 3 * DAY_MS
const PAGE = 100
const MAX_PAGES = 5

interface Payment {
  id: string
  sessionId: string
  userId?: string
  /** What the member should have got. */
  credits: number
  paidAt: number
}

type Session = Stripe.Checkout.Session

function paymentOf(session: Session): (Payment & { refunded: boolean }) | null {
  const meta = session.metadata ?? {}
  if (meta.type !== 'credit_pack' || session.payment_status !== 'paid') return null
  const intent = session.payment_intent
  const charge = intent && typeof intent === 'object' ? intent.latest_charge : null
  const paid = charge && typeof charge === 'object' ? charge : null
  const pack = Object.entries(CREDIT_PACKS).find(([name]) => name === meta.creditPack)?.[1]
  return {
    id: (typeof intent === 'string' ? intent : intent?.id) ?? session.id,
    sessionId: session.id,
    userId: meta.userId,
    credits: pack?.credits ?? 1,
    paidAt: (paid?.created ?? session.created) * 1000,
    refunded: paid?.refunded === true || (paid?.amount_refunded ?? 0) > 0,
  }
}

/** Newest first, like Stripe gives them. */
async function readPayments(stripe: PaidListStripe, now: Date, end: number) {
  const sessions: Session[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const left = end - Date.now()
    const answer =
      left > 0
        ? await soon(
            stripe.checkout.sessions.list(
              {
                status: 'complete',
                created: { gte: Math.floor((now.getTime() - LOOK_BACK_MS) / 1000) },
                limit: PAGE,
                expand: ['data.payment_intent.latest_charge'],
                ...(sessions.length > 0
                  ? { starting_after: sessions[sessions.length - 1].id }
                  : {}),
              },
              { timeout: left, maxNetworkRetries: 0 }
            ),
            left
          )
        : null
    if (!answer) return { sessions, read: false }
    sessions.push(...answer.data)
    if (!answer.has_more || answer.data.length === 0) return { sessions, read: true }
  }
  return { sessions, read: false }
}

const field = (meta: unknown, key: string): unknown =>
  meta && typeof meta === 'object' ? (meta as Record<string, unknown>)[key] : undefined

async function withoutCredits(payments: Payment[], now: Date): Promise<string[]> {
  const rows = await prisma.bonusCreditPurchase.findMany({
    where: { stripePaymentId: { in: payments.map((p) => p.id) } },
    select: { stripePaymentId: true },
  })
  const lines = await prisma.adminAuditLog.findMany({
    where: {
      action: { in: ['reconcile_purchase', 'grant_credits'] },
      success: true,
      createdAt: { gte: new Date(now.getTime() - LOOK_BACK_MS) },
    },
    select: { action: true, targetId: true, metadata: true, createdAt: true },
  })
  const settled = new Set<unknown>(rows.map((r) => r.stripePaymentId))
  for (const line of lines) {
    if (line.action !== 'reconcile_purchase') continue
    settled.add(line.targetId)
    settled.add(field(line.metadata, 'sessionId'))
  }
  const byHand = (p: Payment) =>
    lines.some(
      (line) =>
        line.action === 'grant_credits' &&
        line.targetId === p.userId &&
        line.createdAt.getTime() >= p.paidAt &&
        Number(field(line.metadata, 'amount')) >= p.credits
    )
  return payments
    .filter((p) => !settled.has(p.id) && !settled.has(p.sessionId) && !byHand(p))
    .map((p) => p.id)
}

/** Never throws. `ms`: for Stripe's pages and our table together. */
export async function readPaidList(
  stripe: PaidListStripe | null,
  now: Date,
  ms: number
): Promise<PaidList> {
  if (!stripe) return { missing: [], read: false }
  const end = Date.now() + ms
  try {
    const { sessions, read } = await readPayments(stripe, now, end)
    const due = sessions
      .map(paymentOf)
      .filter((p) => p !== null)
      .filter((p) => !p.refunded && now.getTime() - p.paidAt > PAID_NO_CREDIT_AFTER_MS)
    if (due.length === 0) return { missing: [], read }
    return { missing: await inTime(withoutCredits(due, now), Math.max(1, end - Date.now())), read }
  } catch {
    return { missing: [], read: false }
  }
}
