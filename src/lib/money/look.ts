// A look at the money, once a day before the credit check: can people pay, did everybody who paid get
// the credits, is there a dispute, was there a first sale, do gifts and AI cost more than comes in, do
// answers break. It reads and it rings (src/lib/admin/adminAlert.ts); it changes and stops nothing.
//
// Every part has its own time and its own "not read", which is never the same as zero. What belongs to the
// payments and stays unread for days rings as well: a watch that sees nothing must not look like quiet days.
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
import { maxSlidingWindowSum } from '@/lib/admin/anomaly'
import { DAY_MS, kstDayKey, kstStartOfDay } from '@/lib/admin/businessDay'
import { findPackRefunds } from '@/lib/admin/packRefunds'
import {
  BAD_KEY,
  runPaymentsConfigCheck,
  type StripeReadOnly,
} from '@/lib/admin/paymentsConfigCheck'
import { realUserWhere } from '@/lib/admin/realUser'
import { cacheGetManyResult, cacheSet } from '@/lib/cache/redis-cache'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { prisma } from '@/lib/db/prisma'
import { TEAM_OF_LABEL, readCost, type CostLabel } from '@/lib/llm/costBook'
import { logger } from '@/lib/logger'
import { readAdmins } from '@/lib/sales/count'
import { inTime, soon } from '@/lib/sales/soon'
import { getStripeOrNull } from '@/lib/stripe/client'
import {
  MONEY_PARTS,
  aiCostsMore,
  manyBroken,
  manyNew,
  type MoneyFinding,
  type MoneyKind,
  type MoneyPart,
} from './kinds'
import { readPaidList } from './paidList'

export const MONEY_LOOK_KEY = 'money:look'
/** The AI answered that the account is empty or the key is refused: `{ at }`, an ISO time. */
export const AI_ACCOUNT_KEY = 'ai:account'

export interface MoneyLook {
  at: string
  /** What is so now, whether it was told before or not. */
  kinds: MoneyKind[]
  /** false: nobody knows whether all payments got their credits. */
  readPaidList: boolean
  unread: MoneyPart[]
  /** Since when a part was not read, look after look (ISO time). */
  unreadSince: Partial<Record<MoneyPart, string>>
}

const LOOK_MS = 25_000
const PART_MS = 5_000
/** Kept back for telling the phone and for keeping the look. */
const RING_MS = 12_000
const STORE_MS = 2_000
const KEEP_SECONDS = 40 * 24 * 60 * 60

const PAYMENT_PARTS: readonly MoneyPart[] = ['setup', 'paid_list', 'disputes']
/** The third daily look in a row. The job does not start at the same minute every day. */
const UNREAD_TOO_LONG_MS = 40 * 60 * 60 * 1000

const FRESH_SALE_MS = 7 * DAY_MS
const DISPUTES_BACK_MS = 120 * DAY_MS
const EVENTS_BACK_MS = 3 * DAY_MS
const EVENT_ARRIVES_MS = 60 * 60 * 1000
const SAME_ANSWER_MS = 5_000
/** A refund ends a pack at once; by itself it lasts three months. */
const SHORT_LIFE_MS = 30 * DAY_MS

/** What one part found. `all: false`: there may be more that it could not read. */
interface Found extends Pick<MoneyFinding, 'cases' | 'toldAs'> {
  all: boolean
}
const found = (cases: string[], all = true): Found => ({ cases, all })

const unix = (ms: number) => Math.floor(ms / 1000)

// ── Stripe ────────────────────────────────────────────────────────────────────

async function brokenSetup(stripe: Stripe | null, now: Date): Promise<Found> {
  let badKey = false
  const report = await runPaymentsConfigCheck({
    env: process.env,
    stripe: stripe as unknown as StripeReadOnly | null,
    now,
    onLookupError: (_pack, code) => {
      if (code === BAD_KEY) badKey = true
    },
  })
  if (!report.stripeConfigured) return found(['no_key'])
  if (badKey) return found([BAD_KEY])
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

const isMessage = (id: string) => id.startsWith('evt_')

async function openDisputes(stripe: Stripe | null, now: Date): Promise<Found> {
  if (!stripe) throw new Error('no key')
  const list = await stripe.disputes.list(
    { limit: 100, created: { gte: unix(now.getTime() - DISPUTES_BACK_MS) } },
    { timeout: PART_MS, maxNetworkRetries: 0 }
  )
  const open = list.data
    .filter((d) => WAITS_FOR_US.includes(d.status))
    .filter((d) => !d.evidence_details?.due_by || d.evidence_details.due_by >= unix(now.getTime()))
  const madeAt = new Map(open.map((d) => [d.id, d.created * 1000]))
  return {
    ...found(
      open.map((d) => d.id),
      !list.has_more
    ),
    // A look without the list told every message of the last days, this dispute's as well.
    toldAs: (id, line) => {
      const age = line.at - (madeAt.get(id) ?? 0)
      return line.cases.some(isMessage) && age >= EVENT_ARRIVES_MS && age <= EVENTS_BACK_MS
    },
  }
}

/**
 * Only when Stripe's own list was not read: the messages about new disputes, less those a later message
 * closed. Stripe's other messages about the same dispute are no news.
 */
async function disputeMessages(now: Date): Promise<Found> {
  const rows = await prisma.stripeEventLog.findMany({
    where: {
      type: { in: ['charge.dispute.created', 'charge.dispute.closed'] },
      processedAt: { gte: new Date(now.getTime() - DISPUTES_BACK_MS) },
    },
    select: { eventId: true, type: true, processedAt: true },
    orderBy: { processedAt: 'asc' },
  })
  const open: { id: string; at: number }[] = []
  for (const row of rows) {
    // The log does not say which dispute was closed, so it is the oldest one.
    if (row.type === 'charge.dispute.closed') open.shift()
    else open.push({ id: row.eventId, at: row.processedAt.getTime() })
  }
  const fresh = open.filter(({ at }) => now.getTime() - at <= EVENTS_BACK_MS)
  const cameAt = new Map(fresh.map(({ id, at }) => [id, at]))
  return {
    ...found([...cameAt.keys()]),
    // A look with the list that ran after the message came has told it under the dispute's own number.
    toldAs: (id, line) =>
      line.cases.some((one) => !isMessage(one)) && line.at >= (cameAt.get(id) ?? Infinity),
  }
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
    select: {
      stripePaymentId: true,
      createdAt: true,
      amount: true,
      expired: true,
      expiresAt: true,
    },
    orderBy: { createdAt: 'asc' },
    take,
  })
  const refunds = await findPackRefunds({
    paymentIds: rows.flatMap((r) => r.stripePaymentId ?? []),
  })
  // The lines about a refund go with a deleted account; the pack itself still shows it.
  const takenBack = (r: (typeof rows)[number]) =>
    r.expired && r.expiresAt.getTime() - r.createdAt.getTime() < SHORT_LIFE_MS
  return rows.filter((r) => !refunds.has(r.stripePaymentId ?? '') && !takenBack(r))
}

async function firstSale(admins: string[], now: Date): Promise<Found> {
  const [first] = await keptSales(admins, {}, 100)
  const fresh = first && now.getTime() - first.createdAt.getTime() <= FRESH_SALE_MS
  return found(fresh ? ['first'] : [])
}

/** Any 24 hours of the last two days, so that a rush around the time of the look is seen whole. */
async function memberRush(admins: string[], now: Date): Promise<Found> {
  const members = await prisma.user.findMany({
    where: {
      AND: [
        realUserWhere,
        { createdAt: { gte: new Date(now.getTime() - 2 * DAY_MS) } },
        { id: { notIn: admins } },
      ],
    },
    select: { createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })
  const { max } = maxSlidingWindowSum(
    members.map(({ createdAt }) => ({ at: createdAt, value: 1 })),
    DAY_MS
  )
  return found(manyNew(max) ? ['members'] : [])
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

/**
 * Credits that went back because an answer did not come. One answer can go back in several rows at once.
 * Each answer is its own case, by its time, so the next look does not tell the same ones again.
 */
async function brokenAnswers(admins: string[] | undefined, now: Date): Promise<Found> {
  const rows = await prisma.creditTransaction.findMany({
    where: {
      type: 'REFUND',
      createdAt: { gte: new Date(now.getTime() - DAY_MS) },
      ...(admins ? { userId: { notIn: admins } } : {}),
    },
    select: { userId: true, reason: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })
  const last = new Map<string, number>()
  const answers: string[] = []
  for (const row of rows) {
    const who = `${row.userId} ${row.reason}`
    const at = row.createdAt.getTime()
    if (at - (last.get(who) ?? -Infinity) > SAME_ANSWER_MS)
      answers.push(row.createdAt.toISOString())
    last.set(who, at)
  }
  return found(manyBroken(answers.length) ? answers : [])
}

/** One value of the store. Throws when the store is away or not set up: that is not "nothing there". */
async function stored(key: string): Promise<unknown> {
  const answer = await cacheGetManyResult<unknown>([key])
  if (!answer.hit || !answer.data) throw answer.error ?? new Error('store away')
  return answer.data[0]
}

async function aiAccount(now: Date): Promise<Found> {
  const mark = (await stored(AI_ACCOUNT_KEY)) as { at?: unknown } | null
  const at = Date.parse(String(mark?.at))
  return found(now.getTime() - at < DAY_MS ? ['account'] : [])
}

// ── The look ──────────────────────────────────────────────────────────────────

/** 'none': no look in the last forty days. 'unread': the store did not answer. */
export async function readLastLook(): Promise<MoneyLook | 'none' | 'unread'> {
  const answer = await soon(
    stored(MONEY_LOOK_KEY).then((value) => ({ value: value as Partial<MoneyLook> | null })),
    STORE_MS
  )
  if (!answer) return 'unread'
  const { value } = answer
  if (!value) return 'none'
  const sound =
    Number.isFinite(Date.parse(String(value.at))) &&
    Array.isArray(value.kinds) &&
    Array.isArray(value.unread)
  return sound ? ({ unreadSince: {}, ...value } as MoneyLook) : 'unread'
}

/** The parts of the payments that nobody could read for days. */
function unreadForDays({ at, unreadSince }: MoneyLook): string[] {
  return PAYMENT_PARTS.filter((part) => {
    const since = unreadSince[part]
    return since !== undefined && Date.parse(at) - Date.parse(since) >= UNREAD_TOO_LONG_MS
  })
}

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
  const findingOf = async (part: MoneyPart, read: () => Promise<Found>): Promise<Found> => {
    const answer = await ask(part, read)
    if (answer && !answer.all) unread.add(part)
    return answer ?? found([], false)
  }

  const before = readLastLook()
  const stripe = getStripeOrNull()
  const setup = findingOf('setup', () => brokenSetup(stripe, now))
  const disputes = findingOf('disputes', () => openDisputes(stripe, now)).then((list) =>
    list.all || list.cases.length > 0 ? list : findingOf('disputes', () => disputeMessages(now))
  )
  const paid = readPaidList(stripe, now, Math.max(1, left()))

  // Our own database is asked one question after the other. Visitors use it too.
  const ours = async () => {
    const admins = await ask('sales', () => readAdmins(prisma))
    const withAdmins = (part: MoneyPart, read: (ids: string[]) => Promise<Found>) => {
      if (admins) return findingOf(part, () => read(admins))
      unread.add(part)
      return found([], false)
    }
    return {
      first: await withAdmins('sales', (ids) => firstSale(ids, now)),
      members: await withAdmins('members', (ids) => memberRush(ids, now)),
      costs: await findingOf('ai_cost', () => costRush(admins, now)),
      answers: await findingOf('answers', () => brokenAnswers(admins, now)),
      account: await findingOf('ai_account', () => aiAccount(now)),
    }
  }

  const [broken, dispute, paidList, own, last] = await Promise.all([
    setup,
    disputes,
    paid,
    ours(),
    before,
  ])
  if (!paidList.read) {
    unread.add('paid_list')
    logger.warn('[money] not read', { part: 'paid_list' })
  }
  const since = typeof last === 'string' ? {} : last.unreadSince
  const seen: MoneyLook = {
    at: now.toISOString(),
    kinds: [],
    readPaidList: paidList.read,
    unread: [...unread],
    unreadSince: Object.fromEntries(
      [...unread].map((part) => [part, since[part] ?? now.toISOString()])
    ),
  }
  // A key that is refused leaves everything unread. That is told once, as "nobody can pay".
  const keyIsBad = broken.cases.some((one) => !one.includes(':'))
  const unreadParts = keyIsBad ? [] : unreadForDays(seen)

  const all: MoneyFinding[] = [
    { kind: 'cannot_pay', ...broken },
    { kind: 'paid_no_credit', cases: paidList.missing },
    { kind: 'dispute', ...dispute },
    { kind: 'ai_account', ...own.account },
    { kind: 'broken_answers', ...own.answers },
    { kind: 'gift_rush', ...own.members },
    { kind: 'ai_cost_rush', ...own.costs },
    { kind: 'payments_unread', cases: unreadParts },
    { kind: 'first_sale', ...own.first },
  ]
  const findings = all.filter(({ cases }) => cases.length > 0)
  seen.kinds = findings.map(({ kind }) => kind)
  await Promise.all([
    soon(cacheSet(MONEY_LOOK_KEY, seen, KEEP_SECONDS), STORE_MS),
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
      unread: Object.keys(MONEY_PARTS) as MoneyPart[],
      unreadSince: {},
    }
  }
}
