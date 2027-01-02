/**
 * 어드민 결제 설정 점검 — 순수 비교(통화·금액·활성·일회성·중복·env 누락), 지갑 요약,
 * 읽기 전용 실행(가짜 Stripe 에 읽기 메서드만), 비밀값 비노출, env 이름이 prices.ts 와 같은지.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi } from 'vitest'
import {
  PACK_PRICE_ENV,
  comparePackPrice,
  expectedUnitAmount,
  markDuplicatePrices,
  maskPriceId,
  BAD_KEY,
  runPaymentsConfigCheck,
  stripeModeFromKey,
  summarizeWallets,
  type StripeReadOnly,
} from '@/lib/admin/paymentsConfigCheck'
import { CREDIT_PACKS, type CreditPackType } from '@/lib/config/pricing'

const okPrice = (pack: CreditPackType) => ({
  kind: 'ok' as const,
  price: { currency: 'usd', unitAmount: expectedUnitAmount(pack), active: true, type: 'one_time' },
})

describe('comparePackPrice', () => {
  it('expected amount is the pricing.ts USD price in cents', () => {
    expect(expectedUnitAmount('standard')).toBe(Math.round(CREDIT_PACKS.standard.pricing.usd * 100))
    expect(expectedUnitAmount('starter')).toBe(199)
  })

  it('passes a matching one-time USD price', () => {
    const c = comparePackPrice('mini', 'price_1AAAAAAAAAAAAAAAAminiX1', okPrice('mini'))
    expect(c).toMatchObject({ ok: true, issues: [], envSet: true, priceRef: '…AAminiX1' })
  })

  it('flags a KRW price (currency and amount)', () => {
    const c = comparePackPrice('mini', 'price_x', {
      kind: 'ok',
      price: { currency: 'krw', unitAmount: 5900, active: true, type: 'one_time' },
    })
    expect(c.ok).toBe(false)
    expect(c.issues).toEqual(['currency_mismatch', 'amount_mismatch'])
  })

  it('flags a wrong USD amount, an inactive price and a recurring price', () => {
    const c = comparePackPrice('plus', 'price_x', {
      kind: 'ok',
      price: { currency: 'usd', unitAmount: 1999 + 100, active: false, type: 'recurring' },
    })
    expect(c.issues).toEqual(['amount_mismatch', 'inactive', 'not_one_time'])
  })

  it('flags a missing env (e.g. starter not configured)', () => {
    const c = comparePackPrice('starter', undefined, { kind: 'skipped' })
    expect(c).toMatchObject({ ok: false, envSet: false, priceRef: null, issues: ['missing_env'] })
  })

  it('distinguishes not found from a failed lookup', () => {
    expect(comparePackPrice('mega', 'price_x', { kind: 'not_found' }).issues).toEqual(['not_found'])
    expect(comparePackPrice('mega', 'price_x', { kind: 'failed' }).issues).toEqual([
      'lookup_failed',
    ])
  })

  it('a skipped lookup (no Stripe key) is neither ok nor an issue', () => {
    const c = comparePackPrice('mega', 'price_x', { kind: 'skipped' })
    expect(c.ok).toBe(false)
    expect(c.issues).toEqual([])
  })
})

describe('markDuplicatePrices', () => {
  it('marks packs that share one Price id', () => {
    const ids = {
      starter: '',
      mini: 'price_same',
      standard: 'price_same',
      plus: 'price_p',
      mega: 'price_m',
      ultimate: 'price_u',
    } as Record<CreditPackType, string>
    const checks = (Object.keys(ids) as CreditPackType[]).map((p) =>
      comparePackPrice(p, ids[p], ids[p] ? okPrice(p) : { kind: 'skipped' })
    )
    const out = markDuplicatePrices(checks, ids)
    expect(out.find((c) => c.pack === 'mini')?.issues).toContain('duplicate_price')
    expect(out.find((c) => c.pack === 'standard')?.issues).toContain('duplicate_price')
    expect(out.find((c) => c.pack === 'plus')?.issues).not.toContain('duplicate_price')
  })
})

describe('summarizeWallets', () => {
  it('reads Apple Pay / Google Pay from the active default configuration', () => {
    const w = summarizeWallets([
      { active: true, is_default: false, name: 'Other', apple_pay: { available: true } },
      {
        active: true,
        is_default: true,
        name: 'Default',
        apple_pay: { available: true, display_preference: { value: 'on' } },
        google_pay: { available: true, display_preference: { value: 'off' } },
      },
    ])
    expect(w).toEqual({ source: 'api', configName: 'Default', applePay: 'on', googlePay: 'off' })
  })

  it('reports not_available when the wallet is unavailable for the account', () => {
    const w = summarizeWallets([
      { active: true, is_default: true, apple_pay: { available: false }, google_pay: undefined },
    ])
    expect(w.applePay).toBe('not_available')
    expect(w.googlePay).toBe('not_available')
  })

  it('falls back to unknown (check the dashboard) without a readable default', () => {
    expect(summarizeWallets(null).source).toBe('unknown')
    expect(summarizeWallets([]).source).toBe('unknown')
  })
})

describe('stripeModeFromKey / maskPriceId', () => {
  it('derives only the mode from the secret key', () => {
    expect(stripeModeFromKey('sk_live_abc')).toBe('live')
    expect(stripeModeFromKey('rk_test_abc')).toBe('test')
    expect(stripeModeFromKey('whatever')).toBe('unknown')
    expect(stripeModeFromKey(undefined)).toBe('unknown')
  })

  it('keeps only the last 8 characters of a Price id', () => {
    expect(maskPriceId('price_1QxYzAbCdEfGh12345678')).toBe('…12345678')
    expect(maskPriceId('short')).toBe('short')
  })
})

describe('runPaymentsConfigCheck (read-only)', () => {
  const SECRET = 'sk_live_SUPERSECRETKEYVALUE'
  const env: Record<string, string | undefined> = {
    STRIPE_SECRET_KEY: SECRET,
    STRIPE_PRICE_CREDIT_STARTER: '',
    STRIPE_PRICE_CREDIT_MINI: 'price_MINI00000000000001',
    STRIPE_PRICE_CREDIT_STANDARD: 'price_STD000000000000002',
    STRIPE_PRICE_CREDIT_PLUS: 'price_PLUS00000000000003',
    STRIPE_PRICE_CREDIT_MEGA: 'price_MEGA00000000000004',
    STRIPE_PRICE_CREDIT_ULTIMATE: 'price_GONE00000000000005',
  }

  function fakeStripe() {
    const byId: Record<
      string,
      { currency: string; unit_amount: number; active: boolean; type: string }
    > = {
      price_MINI00000000000001: {
        currency: 'usd',
        unit_amount: 499,
        active: true,
        type: 'one_time',
      },
      price_STD000000000000002: {
        currency: 'krw',
        unit_amount: 12900,
        active: true,
        type: 'one_time',
      },
      price_PLUS00000000000003: {
        currency: 'usd',
        unit_amount: 1999,
        active: true,
        type: 'one_time',
      },
      price_MEGA00000000000004: {
        currency: 'usd',
        unit_amount: 3499,
        active: true,
        type: 'one_time',
      },
    }
    const retrieve = vi.fn(async (id: string) => {
      const p = byId[id]
      if (!p) throw Object.assign(new Error('No such price'), { code: 'resource_missing' })
      return p
    })
    const list = vi.fn(async () => ({
      data: [
        {
          active: true,
          is_default: true,
          name: 'Default',
          apple_pay: { available: true, display_preference: { value: 'on' } },
          google_pay: { available: true, display_preference: { value: 'on' } },
        },
      ],
    }))
    // 읽기 메서드만 — create/update 는 존재하지 않아 호출되면 즉시 TypeError.
    const stripe: StripeReadOnly = { prices: { retrieve }, paymentMethodConfigurations: { list } }
    return { stripe, retrieve, list }
  }

  it('reports each pack, flags KRW / missing / not found, and never leaks secrets', async () => {
    const { stripe, retrieve, list } = fakeStripe()
    const onLookupError = vi.fn()
    const r = await runPaymentsConfigCheck({
      env,
      stripe,
      now: new Date('2026-12-10T12:00:00Z'),
      onLookupError,
    })
    expect(r.mode).toBe('live')
    expect(r.checkedAt).toBe('2026-12-10T12:00:00.000Z')
    const by = Object.fromEntries(r.packs.map((p) => [p.pack, p]))
    expect(by.starter.issues).toEqual(['missing_env'])
    expect(by.mini.ok).toBe(true)
    expect(by.standard.issues).toEqual(['currency_mismatch', 'amount_mismatch'])
    expect(by.ultimate.issues).toEqual(['not_found'])
    expect(r.wallets).toMatchObject({ source: 'api', applePay: 'on', googlePay: 'on' })
    expect(r.problems).toBe(3)
    // 조회는 env 가 있는 팩만, 한 번씩.
    expect(retrieve).toHaveBeenCalledTimes(5)
    expect(list).toHaveBeenCalledTimes(1)
    expect(onLookupError).toHaveBeenCalledWith('ultimate', 'resource_missing')

    const json = JSON.stringify(r)
    expect(json).not.toContain(SECRET)
    expect(json).not.toContain('price_MINI00000000000001')
  })

  it('says that the key itself is refused, and passes on no text of the error', async () => {
    const codesFor = async (err: object) => {
      const { stripe, retrieve, list } = fakeStripe()
      retrieve.mockRejectedValue(err)
      list.mockRejectedValue(err)
      const onLookupError = vi.fn()
      await runPaymentsConfigCheck({ env, stripe, onLookupError })
      return new Set(onLookupError.mock.calls.map(([, code]) => code))
    }
    const expired = { statusCode: 401, code: 'api_key_expired', message: `Expired: ${SECRET}` }
    expect(await codesFor(expired)).toEqual(new Set([BAD_KEY]))
    expect(await codesFor({ statusCode: 401 })).toEqual(new Set([BAD_KEY]))
    // 권한이 모자란 키와 잠깐의 장애로는 아무도 결제할 수 없다고 말하지 않는다.
    expect(await codesFor({ statusCode: 403, code: 'more_permissions_required' })).toEqual(
      new Set(['more_permissions_required'])
    )
    expect(await codesFor({ statusCode: 503 })).toEqual(new Set(['error']))
  })

  it('without a Stripe key it still reports env presence and skips lookups', async () => {
    const r = await runPaymentsConfigCheck({ env: { ...env, STRIPE_SECRET_KEY: '' }, stripe: null })
    expect(r.stripeConfigured).toBe(false)
    expect(r.mode).toBe('unknown')
    expect(r.wallets.source).toBe('unknown')
    expect(r.packs.find((p) => p.pack === 'mini')).toMatchObject({
      envSet: true,
      ok: false,
      issues: [],
    })
  })

  it('wallet lookup failure falls back to "check the dashboard"', async () => {
    const { stripe } = fakeStripe()
    stripe.paymentMethodConfigurations.list = vi.fn(async () => {
      throw Object.assign(new Error('forbidden'), { code: 'permission_denied' })
    })
    const r = await runPaymentsConfigCheck({ env, stripe })
    expect(r.wallets.source).toBe('unknown')
  })
})

describe('env names match src/lib/payments/prices.ts', () => {
  it('same STRIPE_PRICE_CREDIT_* per pack', () => {
    const src = readFileSync(path.join(process.cwd(), 'src/lib/payments/prices.ts'), 'utf8')
    for (const [pack, envVar] of Object.entries(PACK_PRICE_ENV)) {
      const re = new RegExp(`process\\.env\\.${envVar}[^\\n]*\\n\\s*pack: '${pack}'`)
      expect(src).toMatch(re)
    }
    expect(Object.keys(PACK_PRICE_ENV).sort()).toEqual(Object.keys(CREDIT_PACKS).sort())
  })

  it('the check module never calls a Stripe write method', () => {
    const src = readFileSync(
      path.join(process.cwd(), 'src/lib/admin/paymentsConfigCheck.ts'),
      'utf8'
    )
    expect(src).not.toMatch(/\.(create|update|del|archive)\(/)
    const route = readFileSync(
      path.join(process.cwd(), 'src/app/api/admin/payments-config/route.ts'),
      'utf8'
    )
    expect(route).not.toMatch(/\.(create|update|del|archive)\(/)
    expect(route).toMatch(/createAdminGuard\(/)
  })
})
