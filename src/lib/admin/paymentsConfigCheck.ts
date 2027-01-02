// src/lib/admin/paymentsConfigCheck.ts
//
// 어드민 '결제 설정 점검' — 사장님이 Stripe 대시보드를 손으로 대조하던 일을 자동화한다.
// 읽기 전용: prices.retrieve · paymentMethodConfigurations.list 만 부른다(생성·수정 호출 없음).
//
//  1) pricing.ts 의 팩마다 STRIPE_PRICE_CREDIT_* env 가 있는지(값은 끝 몇 글자만 표시)
//  2) 그 Stripe Price 의 통화·금액이 pricing.ts 의 USD 정가와 같은지(KRW Price·금액 불일치·
//     비활성·정기결제 Price·두 팩이 같은 Price 를 가리키는 경우를 문제로 표시)
//  3) Checkout 이 쓰는 기본 결제수단 설정에서 Apple Pay / Google Pay 가 켜져 있는지
//     (API 가 안 되면 'Stripe 대시보드에서 확인' 으로)
//
// 비밀값은 내보내지 않는다: 시크릿 키는 모드(live/test)만, Price id 는 끝 8글자만.
// env 이름 목록은 src/lib/payments/prices.ts 와 같아야 한다(테스트가 대조).

import { CREDIT_PACKS, type CreditPackType } from '@/lib/config/pricing'

/** 팩 → Stripe Price id env 이름(prices.ts 와 동일). */
export const PACK_PRICE_ENV: Record<CreditPackType, string> = {
  starter: 'STRIPE_PRICE_CREDIT_STARTER',
  mini: 'STRIPE_PRICE_CREDIT_MINI',
  standard: 'STRIPE_PRICE_CREDIT_STANDARD',
  plus: 'STRIPE_PRICE_CREDIT_PLUS',
  mega: 'STRIPE_PRICE_CREDIT_MEGA',
  ultimate: 'STRIPE_PRICE_CREDIT_ULTIMATE',
}

/** 고객 화면(/pricing, EN 전용)이 보여주는 통화 — Stripe Price 도 이 통화여야 한다. */
export const EXPECTED_CURRENCY = 'usd' as const

export type PriceIssue =
  | 'missing_env'
  | 'not_found'
  | 'lookup_failed'
  | 'currency_mismatch'
  | 'amount_mismatch'
  | 'inactive'
  | 'not_one_time'
  | 'duplicate_price'

export const PRICE_ISSUE_LABEL: Record<PriceIssue, string> = {
  missing_env: 'env 없음 — 이 팩은 결제 불가',
  not_found: 'Stripe 에 없는 Price id(모드 확인: live/test)',
  lookup_failed: 'Stripe 조회 실패',
  currency_mismatch: '통화가 USD 가 아님',
  amount_mismatch: '금액이 pricing.ts 정가와 다름',
  inactive: 'Price 비활성',
  not_one_time: '일회성(one_time) Price 가 아님',
  duplicate_price: '다른 팩과 같은 Price id',
}

/** Stripe Price 에서 비교에 쓰는 값만. */
export interface PriceSnapshot {
  currency: string
  unitAmount: number | null
  active: boolean
  type: string
}

export type PriceLookup =
  | { kind: 'ok'; price: PriceSnapshot }
  | { kind: 'not_found' }
  | { kind: 'failed' }
  | { kind: 'skipped' }

export interface PackPriceCheck {
  pack: CreditPackType
  credits: number
  envVar: string
  envSet: boolean
  /** Price id 끝 8글자('…AbCd1234') — 대시보드에서 찾을 만큼만. */
  priceRef: string | null
  expected: { currency: typeof EXPECTED_CURRENCY; unitAmount: number }
  actual: PriceSnapshot | null
  issues: PriceIssue[]
  ok: boolean
}

/** pricing.ts USD 정가 → Stripe 최소 단위(센트). */
export function expectedUnitAmount(pack: CreditPackType): number {
  return Math.round(CREDIT_PACKS[pack].pricing.usd * 100)
}

export function maskPriceId(id: string): string {
  const v = id.trim()
  return v.length <= 8 ? v : `…${v.slice(-8)}`
}

/** 한 팩의 env + Stripe 조회 결과 → 점검 결과(순수). */
export function comparePackPrice(
  pack: CreditPackType,
  envValue: string | undefined,
  lookup: PriceLookup
): PackPriceCheck {
  const envVar = PACK_PRICE_ENV[pack]
  const id = (envValue ?? '').trim()
  const expected = { currency: EXPECTED_CURRENCY, unitAmount: expectedUnitAmount(pack) }
  const issues: PriceIssue[] = []
  let actual: PriceSnapshot | null = null

  if (!id) {
    issues.push('missing_env')
  } else if (lookup.kind === 'not_found') {
    issues.push('not_found')
  } else if (lookup.kind === 'failed') {
    issues.push('lookup_failed')
  } else if (lookup.kind === 'ok') {
    actual = lookup.price
    if (actual.currency.toLowerCase() !== EXPECTED_CURRENCY) issues.push('currency_mismatch')
    if (actual.unitAmount !== expected.unitAmount) issues.push('amount_mismatch')
    if (!actual.active) issues.push('inactive')
    if (actual.type !== 'one_time') issues.push('not_one_time')
  }

  return {
    pack,
    credits: CREDIT_PACKS[pack].credits,
    envVar,
    envSet: Boolean(id),
    priceRef: id ? maskPriceId(id) : null,
    expected,
    actual,
    issues,
    ok: issues.length === 0 && lookup.kind !== 'skipped',
  }
}

/** 두 팩 이상이 같은 Price id 를 가리키면 그 팩들에 duplicate_price 를 붙인다. */
export function markDuplicatePrices(
  checks: PackPriceCheck[],
  ids: Record<CreditPackType, string>
): PackPriceCheck[] {
  const count = new Map<string, number>()
  for (const c of checks) {
    const id = ids[c.pack]
    if (id) count.set(id, (count.get(id) ?? 0) + 1)
  }
  return checks.map((c) => {
    const id = ids[c.pack]
    if (!id || (count.get(id) ?? 0) < 2) return c
    const issues: PriceIssue[] = [...c.issues, 'duplicate_price']
    return { ...c, issues, ok: false }
  })
}

// ── 지갑(Apple Pay / Google Pay) ──────────────────────────────────────────

export type WalletState = 'on' | 'off' | 'not_available'

export interface WalletStatus {
  /** 'api' = 결제수단 설정을 읽음, 'unknown' = 읽지 못함(대시보드에서 확인). */
  source: 'api' | 'unknown'
  configName: string | null
  applePay: WalletState | null
  googlePay: WalletState | null
}

/** paymentMethodConfigurations.list 의 한 항목에서 쓰는 부분만. */
export interface PaymentMethodConfigLike {
  active: boolean
  is_default: boolean
  name?: string | null
  apple_pay?: { available: boolean; display_preference?: { value?: string | null } | null }
  google_pay?: { available: boolean; display_preference?: { value?: string | null } | null }
}

function walletState(w: PaymentMethodConfigLike['apple_pay']): WalletState {
  if (!w || !w.available) return 'not_available'
  return w.display_preference?.value === 'on' ? 'on' : 'off'
}

/**
 * Checkout 은 payment_method_configuration 을 지정하지 않으므로 계정의 기본(is_default)
 * 설정을 쓴다. 기본 설정이 없거나 목록을 못 읽으면 'unknown'.
 */
export function summarizeWallets(configs: PaymentMethodConfigLike[] | null): WalletStatus {
  const def = configs?.find((c) => c.is_default && c.active) ?? null
  if (!def) return { source: 'unknown', configName: null, applePay: null, googlePay: null }
  return {
    source: 'api',
    configName: def.name ?? null,
    applePay: walletState(def.apple_pay),
    googlePay: walletState(def.google_pay),
  }
}

// ── 실행 ────────────────────────────────────────────────────────────────

/** 시크릿 키 접두사 → 모드만(키 자체는 내보내지 않음). */
export function stripeModeFromKey(key: string | undefined): 'live' | 'test' | 'unknown' {
  if (!key) return 'unknown'
  if (/^(sk|rk)_live_/.test(key)) return 'live'
  if (/^(sk|rk)_test_/.test(key)) return 'test'
  return 'unknown'
}

/** 필요한 읽기 전용 Stripe 메서드만 — 테스트가 가짜를 주입한다. */
export interface StripeReadOnly {
  prices: {
    retrieve(id: string): Promise<{
      currency: string
      unit_amount: number | null
      active: boolean
      type: string
    }>
  }
  paymentMethodConfigurations: {
    list(params?: { limit?: number }): Promise<{ data: PaymentMethodConfigLike[] }>
  }
}

export interface PaymentsConfigReport {
  checkedAt: string
  stripeConfigured: boolean
  mode: 'live' | 'test' | 'unknown'
  packs: PackPriceCheck[]
  wallets: WalletStatus
  problems: number
}

function isNotFound(err: unknown): boolean {
  const e = err as { code?: string; statusCode?: number; raw?: { code?: string } } | null
  return (
    e?.code === 'resource_missing' || e?.raw?.code === 'resource_missing' || e?.statusCode === 404
  )
}

/** 만료·폐기되었거나 틀린 시크릿 키(401). 권한이 모자란 키(403)나 일시 장애와 다르다: 아무도 결제할 수 없다. */
export const BAD_KEY = 'bad_key'

/** 조회 오류를 한 낱말로. 오류 원문에는 키 일부가 들어 있을 수 있어 넘기지 않는다. */
function lookupErrorCode(err: unknown): string {
  const e = err as { code?: string; statusCode?: number } | null
  return e?.statusCode === 401 ? BAD_KEY : String(e?.code ?? 'error')
}

export async function runPaymentsConfigCheck(deps: {
  env: Record<string, string | undefined>
  stripe: StripeReadOnly | null
  now?: Date
  onLookupError?: (pack: CreditPackType | 'wallets', code: string) => void
}): Promise<PaymentsConfigReport> {
  const { env, stripe } = deps
  const now = deps.now ?? new Date()
  const packs = Object.keys(CREDIT_PACKS) as CreditPackType[]
  const ids = Object.fromEntries(
    packs.map((p) => [p, (env[PACK_PRICE_ENV[p]] ?? '').trim()])
  ) as Record<CreditPackType, string>

  const checks = await Promise.all(
    packs.map(async (pack): Promise<PackPriceCheck> => {
      const id = ids[pack]
      if (!id) return comparePackPrice(pack, id, { kind: 'skipped' })
      if (!stripe) return comparePackPrice(pack, id, { kind: 'skipped' })
      try {
        const price = await stripe.prices.retrieve(id)
        return comparePackPrice(pack, id, {
          kind: 'ok',
          price: {
            currency: price.currency,
            unitAmount: price.unit_amount,
            active: price.active,
            type: price.type,
          },
        })
      } catch (err) {
        const notFound = isNotFound(err)
        deps.onLookupError?.(pack, notFound ? 'resource_missing' : lookupErrorCode(err))
        return comparePackPrice(pack, id, { kind: notFound ? 'not_found' : 'failed' })
      }
    })
  )

  let wallets: WalletStatus = summarizeWallets(null)
  if (stripe) {
    try {
      const list = await stripe.paymentMethodConfigurations.list({ limit: 20 })
      wallets = summarizeWallets(list.data)
    } catch (err) {
      deps.onLookupError?.('wallets', lookupErrorCode(err))
    }
  }

  const finalChecks = markDuplicatePrices(checks, ids)
  return {
    checkedAt: now.toISOString(),
    stripeConfigured: Boolean(stripe),
    mode: stripeModeFromKey(env.STRIPE_SECRET_KEY),
    packs: finalChecks,
    wallets,
    problems:
      finalChecks.filter((c) => c.issues.length > 0).length +
      (wallets.source === 'api' && (wallets.applePay !== 'on' || wallets.googlePay !== 'on')
        ? 1
        : 0),
  }
}
