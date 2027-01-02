// Can people pay, and what became of the payment windows they opened? Asks the payment provider with our own key,
// only `retrieve` and `list`. Only words and numbers leave this file: no id, no name, no address.
import {
  runPaymentsConfigCheck,
  type PriceIssue,
  type StripeReadOnly,
} from '@/lib/admin/paymentsConfigCheck'
import { cacheGetManyResult, cacheSetNx } from '@/lib/cache/redis-cache'
import { getStripeOrNull } from '@/lib/stripe/client'
import { PAY_FAULTS, type PayFault, type PayReport, type Span } from './types'

// ── Kept for a while, because the page is opened often ────────────────────────

const SETUP_KEY = 'sales:pay:setup:v1'
const windowsKey = (span: Span) => `sales:pay:windows:v1:${span.from}:${span.to}`
const HOUR = 60 * 60
/** Looked at about once a day. A fault is looked at again soon, so that the page says when it is repaired. */
const OK_SECONDS = 20 * HOUR
const FAULT_SECONDS = HOUR
const WINDOWS_SECONDS = HOUR

async function keptValue(key: string): Promise<unknown> {
  const { data } = await cacheGetManyResult<unknown>([key])
  const value = data?.[0]
  if (typeof value !== 'string') return null
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}
const keep = (key: string, value: unknown, seconds: number) =>
  cacheSetNx(key, JSON.stringify(value), seconds)

// ── Is everything set up right? ───────────────────────────────────────────────

type Setup = PayReport['setup']

const FAULT_OF: Record<Exclude<PriceIssue, 'lookup_failed'>, PayFault> = {
  missing_env: 'price_missing',
  not_found: 'price_missing',
  currency_mismatch: 'currency',
  amount_mismatch: 'amount',
  duplicate_price: 'amount',
  inactive: 'price_off',
  not_one_time: 'price_off',
}

/** The same check as the card on the sales page of the admin. A wallet that we may not look at is no fault. */
async function lookAtSetup(now: Date): Promise<Setup> {
  const stripe = getStripeOrNull()
  if (!stripe) return { state: 'unread' }
  const found = await runPaymentsConfigCheck({
    env: process.env,
    stripe: stripe as unknown as StripeReadOnly,
    now,
  })
  const issues = found.packs.flatMap((pack) => pack.issues)
  const wrong = new Set<PayFault>()
  for (const issue of issues) if (issue !== 'lookup_failed') wrong.add(FAULT_OF[issue])
  if (found.mode === 'test') wrong.add('test_mode')
  const { applePay, googlePay } = found.wallets
  if (applePay === 'off' || googlePay === 'off') wrong.add('wallet_off')
  if (wrong.size > 0) return { state: 'fault', faults: PAY_FAULTS.filter((one) => wrong.has(one)) }
  return { state: issues.includes('lookup_failed') ? 'unread' : 'ok' }
}

function keptSetup(value: unknown): Setup | null {
  const { state, faults } = (value ?? {}) as { state?: unknown; faults?: unknown }
  if (state === 'ok') return { state }
  const words = Array.isArray(faults) ? PAY_FAULTS.filter((one) => faults.includes(one)) : []
  return state === 'fault' && words.length > 0 ? { state, faults: words } : null
}

export async function readPaySetup(now: Date): Promise<Setup> {
  const kept = keptSetup(await keptValue(SETUP_KEY))
  if (kept) return kept
  const setup = await lookAtSetup(now)
  if (setup.state !== 'unread') {
    await keep(SETUP_KEY, setup, setup.state === 'ok' ? OK_SECONDS : FAULT_SECONDS)
  }
  return setup
}

// ── What became of the payment windows ───────────────────────────────────────

type PayWindows = PayReport['windows']

const PAGES = 10
const ASK = { timeout: 8_000, maxNetworkRetries: 0 }

interface OneWindow {
  paid: boolean
  expired: boolean
  /** null: we may not look at the payment behind it. */
  refused: boolean | null
}

/** Our own windows for credit packs, without those of the admins. */
async function listWindows(
  span: Span,
  adminIds: readonly string[],
  withPayment: boolean
): Promise<OneWindow[]> {
  const stripe = getStripeOrNull()
  if (!stripe) throw new Error('no key')
  const second = (iso: string) => Math.floor(Date.parse(iso) / 1000)
  const all: OneWindow[] = []
  let after: string | undefined
  for (let page = 0; page < PAGES; page++) {
    const { data, has_more } = await stripe.checkout.sessions.list(
      {
        created: { gte: second(span.from), lt: second(span.to) },
        limit: 100,
        ...(after ? { starting_after: after } : {}),
        ...(withPayment ? { expand: ['data.payment_intent'] } : {}),
      },
      ASK
    )
    for (const { metadata, payment_status, status, payment_intent } of data) {
      if (metadata?.type !== 'credit_pack' || adminIds.includes(metadata.userId ?? '')) continue
      const paid = payment_status === 'paid'
      const payment = typeof payment_intent === 'object' ? payment_intent : undefined
      all.push({
        paid,
        expired: status === 'expired',
        refused: withPayment ? !paid && Boolean(payment?.last_payment_error) : null,
      })
    }
    after = data[data.length - 1]?.id
    if (!has_more || !after) return all
  }
  throw new Error('too many')
}

const mayNotLook = (err: unknown) => (err as { statusCode?: unknown } | null)?.statusCode === 403

/** Throws when our key may not list them. Without the payments behind them only `refused` is not known. */
export async function readPayWindows(span: Span, adminIds: readonly string[]): Promise<PayWindows> {
  const key = windowsKey(span)
  const kept = (await keptValue(key)) as Partial<PayWindows> | null
  const isCount = (n: unknown) => typeof n === 'number' || n === 'unread'
  if (kept && [kept.opened, kept.paid, kept.expired, kept.refused].every(isCount)) {
    return kept as PayWindows
  }
  const windows = await listWindows(span, adminIds, true).catch((err) => {
    if (mayNotLook(err)) return listWindows(span, adminIds, false)
    throw err
  })
  const count = (is: (one: OneWindow) => boolean) => windows.filter(is).length
  const counted: PayWindows = {
    opened: windows.length,
    paid: count((one) => one.paid),
    expired: count((one) => one.expired),
    refused: windows.some((one) => one.refused === null)
      ? 'unread'
      : count((one) => one.refused === true),
  }
  await keep(key, counted, WINDOWS_SECONDS)
  return counted
}
