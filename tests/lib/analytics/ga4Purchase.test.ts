/**
 * /success → GA4 'purchase' — 성공 페이지가 가진 값(?session_id=, ?pack= → pricing.ts USD
 * 정가)만으로 만들고, 세션 id 당 1회, gtag 가 없으면(동의 없음·스크립트 전) once 를 소모하지
 * 않는다. 개인정보(이메일·이름·사용자 id)는 싣지 않는다.
 */
import { describe, it, expect, vi } from 'vitest'
import {
  buildGa4Purchase,
  findRecentPurchaseRowId,
  ga4PurchaseOnceKey,
  ga4PurchaseRowOnceKey,
  sendGa4PurchaseOnce,
  GA4_PURCHASE_CURRENCY,
  GA4_PURCHASE_ROW_MAX_AGE_MS,
} from '@/lib/analytics/ga4Purchase'
import { CREDIT_PACKS } from '@/lib/config/pricing'

const SID = 'cs_test_a1B2c3D4e5F6g7H8'

describe('buildGa4Purchase', () => {
  it('uses the pack list price in USD from pricing.ts', () => {
    const p = buildGa4Purchase(SID, 'standard')
    expect(p).toEqual({
      transaction_id: SID,
      value: CREDIT_PACKS.standard.pricing.usd,
      currency: 'USD',
      items: [
        {
          item_id: 'standard',
          item_name: `${CREDIT_PACKS.standard.credits} credits`,
          item_category: 'credit_pack',
          price: CREDIT_PACKS.standard.pricing.usd,
          quantity: 1,
        },
      ],
    })
    expect(GA4_PURCHASE_CURRENCY).toBe('USD')
  })

  it('covers every pack, starter included', () => {
    for (const id of Object.keys(CREDIT_PACKS)) {
      expect(buildGa4Purchase(SID, id)?.value).toBe(
        CREDIT_PACKS[id as keyof typeof CREDIT_PACKS].pricing.usd
      )
    }
  })

  it('rejects unknown packs and anything that is not a Checkout session id', () => {
    expect(buildGa4Purchase(SID, 'gold')).toBeNull()
    expect(buildGa4Purchase(SID, '__proto__')).toBeNull()
    expect(buildGa4Purchase(SID, null)).toBeNull()
    expect(buildGa4Purchase(null, 'mini')).toBeNull()
    expect(buildGa4Purchase('{CHECKOUT_SESSION_ID}', 'mini')).toBeNull()
    expect(buildGa4Purchase('cs_live_short', 'mini')).toBeNull()
    expect(buildGa4Purchase('pi_123456789012', 'mini')).toBeNull()
  })

  it('carries no personal data', () => {
    const json = JSON.stringify(buildGa4Purchase(SID, 'mini'))
    expect(json).not.toMatch(/email|user|"name"/i)
  })
})

describe('sendGa4PurchaseOnce', () => {
  it('sends once per transaction id', () => {
    const params = buildGa4Purchase(SID, 'mini')!
    const gtag = vi.fn()
    const seen = new Set<string>()
    const claim = (k: string) => (seen.has(k) ? false : (seen.add(k), true))
    expect(sendGa4PurchaseOnce(params, { gtag, claim })).toBe('sent')
    expect(sendGa4PurchaseOnce(params, { gtag, claim })).toBe('duplicate')
    expect(gtag).toHaveBeenCalledTimes(1)
    expect(gtag).toHaveBeenCalledWith('event', 'purchase', params)
    expect(seen.has(ga4PurchaseOnceKey(SID))).toBe(true)
  })

  it('does not burn the once-key while gtag is missing', () => {
    const params = buildGa4Purchase(SID, 'mini')!
    const claim = vi.fn(() => true)
    expect(sendGa4PurchaseOnce(params, { gtag: undefined, claim })).toBe('no-gtag')
    expect(claim).not.toHaveBeenCalled()
  })
})

describe('findRecentPurchaseRowId', () => {
  const now = new Date('2026-12-10T15:00:00.000Z')
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()
  const std = CREDIT_PACKS.standard.credits

  it('picks the newest fresh purchase row of this pack (enveloped or bare response)', () => {
    const purchases = [
      { id: 'a', createdAt: ago(60_000), amount: std, source: 'purchase' },
      { id: 'b', createdAt: ago(5_000), amount: std, source: 'purchase' },
    ]
    expect(findRecentPurchaseRowId({ data: { purchases } }, 'standard', now)).toBe('b')
    expect(findRecentPurchaseRowId({ purchases }, 'standard', now)).toBe('b')
  })

  it('ignores old rows, other packs, non-purchase grants and junk', () => {
    const purchases = [
      {
        id: 'old',
        createdAt: ago(GA4_PURCHASE_ROW_MAX_AGE_MS + 1),
        amount: std,
        source: 'purchase',
      },
      { id: 'mini', createdAt: ago(1_000), amount: CREDIT_PACKS.mini.credits, source: 'purchase' },
      { id: 'ref', createdAt: ago(1_000), amount: std, source: 'referral' },
      { id: 'future', createdAt: ago(-3600_000), amount: std, source: 'purchase' },
      { id: 'bad', createdAt: 'not-a-date', amount: std, source: 'purchase' },
      null,
    ]
    expect(findRecentPurchaseRowId({ data: { purchases } }, 'standard', now)).toBeNull()
    expect(findRecentPurchaseRowId({ data: { purchases: [] } }, 'standard', now)).toBeNull()
    expect(findRecentPurchaseRowId(null, 'standard', now)).toBeNull()
    expect(findRecentPurchaseRowId({ data: { purchases } }, 'gold', now)).toBeNull()
  })

  it('has its own once-key per purchase row', () => {
    expect(ga4PurchaseRowOnceKey('bcp_1')).not.toBe(ga4PurchaseOnceKey('bcp_1'))
  })
})
