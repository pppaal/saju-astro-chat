// A look at the money, once a day after the credit check: can people pay, did everybody who paid get
// the credits, is there a dispute, was there a first sale, do gifts and AI cost more than comes in, do
// answers break. It reads and it rings (src/lib/admin/adminAlert.ts); it changes and stops nothing.
//
// Every part has its own time and its own "not read", which is never the same as zero.
//
// The first run on the open site must not ring for old things, and it has no memory yet. So each part
// asks only for what is open now:
//   - first sale: rings only if it is at most a week old. An older one is no news.
//   - disputes: only those that still wait for an answer and whose day has not passed.
//   - payments: three days back, and a payment somebody repaired, paid back or made up for by hand is
//     settled (paidList.ts).
//   - several cases of one kind ring once, so a run rings at most once per kind.
import type Stripe from 'stripe'
import { ringMoneyAlerts } from '@/lib/admin/adminAlert'
import { DAY_MS, kstDayKey, kstStartOfDay } from '@/lib/admin/businessDay'
import { findPackRefunds } from '@/lib/admin/packRefunds'
import { runPaymentsConfigCheck, type StripeReadOnly } from '@/lib/admin/paymentsConfigCheck'
import { realUserWhere } from '@/lib/admin/realUser'
import { isDisputeEventType } from '@/lib/admin/stripeEvents'
import { cacheGetResult, cacheSet } from '@/lib/cache/redis-cache'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { prisma } from '@/lib/db/prisma'
import { TEAM_OF_LABEL, readCost, type CostLabel } from '@/lib/llm/costBook'
import { logger } from '@/lib/logger'
import { readAdmins } from '@/lib/sales/count'
import { inTime, soon } from '@/lib/sales/soon'
import { getStripeOrNull } from '@/lib/stripe/client'
import { aiCostsMore, manyBroken, manyNew, type MoneyFinding, type MoneyKind } from './kinds'
import { readPaidList } from './paidList'

export const MONEY_LOOK_KEY = 'money:look'
/** The AI answered that the account is empty or the key is refused: `{ at }`, an ISO time. */
export const AI_ACCOUNT_KEY = 'ai:account'

export type MoneyPart =
  | 'setup'
  | 'paid_list'
  | 'disputes'
  | 'sales'
  | 'members'
  | 'ai_cost'
  | 'answers'
  | 'ai_account'

export interface MoneyLook {
  at: string
  /** What is so now, whether it was told before or not. */
  kinds: MoneyKind[]
  /** false: nobody knows whether all payments got their credits. */
  readPaidList: boolean
  unread: MoneyPart[]
}

const LOOK_MS = 25_000
const PART_MS = 5_000
/** Kept back for telling the phone and for keeping the look. */
const RING_MS = 11_000
const KEEP_SECONDS = 40 * 24 * 60 * 60

const FRESH_SALE_MS = 7 * DAY_MS
const DISPUTES_BACK_MS = 120 * DAY_MS
const EVENTS_BACK_MS = 3 * DAY_MS
const SAME_ANSWER_MS = 5_000

/** What one part found. `all: false`: there may be more that it could not read. */
interface Found {
  cases: string[]
  all: boolean
}
const found = (cases: string[], all = true): Found => ({ cases, all })

const unix = (ms: number) => Math.floor(ms / 1000)

// ── Stripe ────────────────────────────────────────────────────────────────────

async function brokenSetup(stripe: Stripe | null, now: Date): Promise<Found> {
  const report = await runPaymentsConfigCheck({
    env: process.env,
    stripe: stripe as unknown as StripeReadOnly | null,
    now,
  })
  if (!report.stripeConfigured) return found(['no_key'])
  const issues = report.packs.flatMap(({ pack, issues }) =>
    issues
      // The first-purchase pack is not offered while its price is left out. Two packs with the same
      // price show up as a wrong amount anyway.
      .filter((issue) => !(issue === 'missing_env' && CREDIT_PACKS[pack].firstPurchaseOnly))
      .filter((issue) => issue !== 'duplicate_price')
      .map((issue) => ({ pack, issue }))
  )
  const broken = issues.filter(({ issue }) => issue !== 'lookup_failed')
  return found(
    [
      ...(report.mode === 'test' ? ['test_key'] : []),
      ...broken.map(({ pack, issue }) => `${pack}:${issue}`),
    ],
    broken.length === issues.length
  )
}

const WAITS_FOR_US: readonly string[] = ['needs_response', 'warning_needs_response']

async function openDisputes(stripe: Stripe | null, now: Date): Promise<Found> {
  if (!stripe) throw new Error('no key')
  const list = await stripe.disputes.list(
    { limit: 100, created: { gte: unix(now.getTime() - DISPUTES_BACK_MS) } },
    { timeout: PART_MS, maxNetworkRetries: 0 }
  )
  return found(
    list.data
      .filter((d) => WAITS_FOR_US.includes(d.status))
      .filter(
        (d) => !d.evidence_details?.due_by || d.evidence_details.due_by >= unix(now.getTime())
      )
      .map((d) => d.id),
    !list.has_more
  )
}

/** Only when Stripe's own list was not read. Which of these messages Stripe sends us is a setting there. */
async function disputeMessages(now: Date): Promise<string[]> {
  const rows = await prisma.stripeEventLog.findMany({
    where: {
      type: { startsWith: 'charge.dispute.' },
      processedAt: { gte: new Date(now.getTime() - EVENTS_BACK_MS) },
    },
    select: { eventId: true, type: true },
  })
  return rows
    .filter((r) => isDisputeEventType(r.type) && !/closed|reinstated/.test(r.type))
    .map((r) => r.eventId)
}

// ── Our own tables ────────────────────────────────────────────────────────────

const CENTS = new Map(
  Object.values(CREDIT_PACKS).map((p) => [p.credits, Math.round(p.pricing.usd * 100)])
)

/** Packs somebody paid for and kept, oldest first. What an admin buys is a test, not a sale. */
async function keptSales(admins: string[], where: { createdAt?: object }, take?: number) {
  const rows = await prisma.bonusCreditPurchase.findMany({
    where: {
      source: 'purchase',
      stripePaymentId: { not: null },
      userId: { notIn: admins },
      ...where,
    },
    select: { stripePaymentId: true, createdAt: true, amount: true },
    orderBy: { createdAt: 'asc' },
    take,
  })
  const refunds = await findPackRefunds({
    paymentIds: rows.flatMap((r) => r.stripePaymentId ?? []),
  })
  return rows.filter((r) => !refunds.has(r.stripePaymentId ?? ''))
}

async function firstSale(admins: string[], now: Date): Promise<Found> {
  const [first] = await keptSales(admins, {}, 100)
  const fresh = first && now.getTime() - first.createdAt.getTime() <= FRESH_SALE_MS
  return found(fresh ? ['first'] : [])
}

async function memberRush(admins: string[], now: Date): Promise<Found> {
  const members = await prisma.user.count({
    where: {
      AND: [
        realUserWhere,
        { createdAt: { gte: new Date(now.getTime() - DAY_MS) } },
        { id: { notIn: admins } },
      ],
    },
  })
  return found(manyNew(members) ? ['members'] : [])
}

/** Today so far and the whole of yesterday, each against the money of the same Korean day. */
async function costRush(admins: string[] | undefined, now: Date): Promise<Found> {
  const days = [now, new Date(now.getTime() - DAY_MS)]
  const cases: string[] = []
  for (const day of days) {
    const cost = await readCost(day, day)
    if (cost === 'unread') throw new Error('cost book away')
    const customers = Object.entries(cost)
      .filter(([label]) => TEAM_OF_LABEL[label as CostLabel] === 'customers')
      .reduce((sum, [, { usdMicro }]) => sum + usdMicro, 0)
    if (!aiCostsMore(customers, 0)) continue
    // Without the admins nobody knows which payment is a sale.
    if (!admins) throw new Error('admins not read')
    const start = kstStartOfDay(day)
    const sold = await keptSales(admins, {
      createdAt: { gte: start, lt: new Date(start.getTime() + DAY_MS) },
    })
    const income = sold.reduce((sum, { amount }) => sum + (CENTS.get(amount) ?? 0), 0)
    if (aiCostsMore(customers, income)) cases.push(`cost:${kstDayKey(day)}`)
  }
  return found(cases)
}

/** Credits that went back because an answer did not come. One answer can go back in several rows at once. */
async function brokenAnswers(now: Date): Promise<Found> {
  const rows = await prisma.creditTransaction.findMany({
    where: { type: 'REFUND', createdAt: { gte: new Date(now.getTime() - DAY_MS) } },
    select: { userId: true, reason: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })
  const last = new Map<string, number>()
  let answers = 0
  for (const row of rows) {
    const who = `${row.userId} ${row.reason}`
    const at = row.createdAt.getTime()
    if (at - (last.get(who) ?? -Infinity) > SAME_ANSWER_MS) answers += 1
    last.set(who, at)
  }
  return found(manyBroken(answers) ? ['answers'] : [])
}

async function aiAccount(now: Date): Promise<Found> {
  const mark = await cacheGetResult<{ at?: unknown }>(AI_ACCOUNT_KEY)
  if (!mark.hit && mark.error) throw mark.error
  const at = Date.parse(String(mark.data?.at))
  return found(now.getTime() - at < DAY_MS ? ['account'] : [])
}

// ── The look ──────────────────────────────────────────────────────────────────

async function look(now: Date, budgetMs: number): Promise<MoneyLook> {
  const partsEnd = Date.now() + budgetMs - RING_MS
  const unread = new Set<MoneyPart>()
  const left = () => Math.min(PART_MS, partsEnd - Date.now())

  /** An error can carry a key or an address, so only its code is written down. */
  const ask = async <T>(part: MoneyPart, read: () => Promise<T>): Promise<T | undefined> => {
    const ms = left()
    try {
      if (ms <= 0) throw new Error('no time left')
      return await inTime(read(), ms)
    } catch (err) {
      const code = (err as { code?: unknown } | null)?.code
      logger.warn('[money] not read', { part, code: typeof code === 'string' ? code : undefined })
      unread.add(part)
      return undefined
    }
  }
  const casesOf = async (part: MoneyPart, read: () => Promise<Found>): Promise<string[]> => {
    const answer = await ask(part, read)
    if (answer && !answer.all) unread.add(part)
    return answer?.cases ?? []
  }

  const stripe = getStripeOrNull()
  const setup = casesOf('setup', () => brokenSetup(stripe, now))
  const disputes = casesOf('disputes', () => openDisputes(stripe, now)).then((cases) =>
    unread.has('disputes') && cases.length === 0
      ? ask('disputes', () => disputeMessages(now)).then((rows) => rows ?? [])
      : cases
  )
  const paid = readPaidList(stripe, now, Math.max(1, left()))

  // Our own database is asked one question after the other. Visitors use it too.
  const ours = async () => {
    const admins = await ask('sales', () => readAdmins(prisma))
    const whoIsNoAdmin = (part: MoneyPart, read: (ids: string[]) => Promise<Found>) => {
      if (admins) return casesOf(part, () => read(admins))
      unread.add(part)
      return []
    }
    return {
      first: await whoIsNoAdmin('sales', (ids) => firstSale(ids, now)),
      members: await whoIsNoAdmin('members', (ids) => memberRush(ids, now)),
      costs: await casesOf('ai_cost', () => costRush(admins, now)),
      answers: await casesOf('answers', () => brokenAnswers(now)),
      account: await casesOf('ai_account', () => aiAccount(now)),
    }
  }

  const [setupCases, disputeCases, paidList, own] = await Promise.all([
    setup,
    disputes,
    paid,
    ours(),
  ])
  if (!paidList.read) {
    unread.add('paid_list')
    logger.warn('[money] not read', { part: 'paid_list' })
  }

  const all: MoneyFinding[] = [
    { kind: 'cannot_pay', cases: setupCases },
    { kind: 'paid_no_credit', cases: paidList.missing },
    { kind: 'dispute', cases: disputeCases },
    { kind: 'first_sale', cases: own.first },
    { kind: 'gift_rush', cases: [...own.members, ...own.costs] },
    { kind: 'broken_answers', cases: own.answers },
    { kind: 'ai_account', cases: own.account },
  ]
  const findings = all.filter(({ cases }) => cases.length > 0)
  const seen: MoneyLook = {
    at: now.toISOString(),
    kinds: findings.map(({ kind }) => kind),
    readPaidList: paidList.read,
    unread: [...unread],
  }
  await Promise.all([
    soon(cacheSet(MONEY_LOOK_KEY, seen, KEEP_SECONDS), 2_000),
    ringMoneyAlerts(findings, now),
  ])
  return seen
}

/** Never throws and never takes longer than `budgetMs`. */
export async function lookAtMoney(
  now: Date = new Date(),
  budgetMs: number = LOOK_MS
): Promise<MoneyLook> {
  try {
    return await inTime(look(now, budgetMs), budgetMs)
  } catch {
    logger.warn('[money] the look was given up')
    return {
      at: now.toISOString(),
      kinds: [],
      readPaidList: false,
      unread: [
        'setup',
        'paid_list',
        'disputes',
        'sales',
        'members',
        'ai_cost',
        'answers',
        'ai_account',
      ],
    }
  }
}
