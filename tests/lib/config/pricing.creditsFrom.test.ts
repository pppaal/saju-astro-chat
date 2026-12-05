// tests/lib/config/pricing.creditsFrom.test.ts
//
// "Credits from $4.99" — 첫구매 한정이 아닌 최저가 팩의 가격. 기대값도 CREDIT_PACKS(SSOT)에서
// 읽는다(리터럴 금지): 팩 표가 바뀌면 라벨이 따라 바뀌어야 한다.

import { describe, it, expect, vi } from 'vitest'
import {
  CREDIT_PACKS,
  cheapestRegularPack,
  creditsFromLabel,
  getAllCreditPackIds,
} from '@/lib/config/pricing'

// 로케일 스위치를 켠 상태(KO_ENABLED=true)로 돈다 — 한국어 재활성화 경로 회귀 테스트(owner decision 20).
// 영어 전용(기본값) 동작은 tests/i18n/enOnly.*.test.ts 가 지킨다.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})

function expectedPack() {
  const regular = getAllCreditPackIds()
    .map((id) => CREDIT_PACKS[id])
    .filter((p) => !p.firstPurchaseOnly)
  return [...regular].sort((a, b) => a.pricing.krw - b.pricing.krw)[0]
}

describe('cheapestRegularPack', () => {
  it('첫구매 한정(starter)을 뺀 최저가 팩 — 오늘의 표에선 mini 12크레딧', () => {
    const p = cheapestRegularPack()
    expect(p.id).toBe(expectedPack().id)
    expect(p.firstPurchaseOnly).not.toBe(true)
    expect(p).toBe(CREDIT_PACKS.mini)
    expect(p.credits).toBe(CREDIT_PACKS.mini.credits)
  })

  it('starter 가 더 싸도 제외된다', () => {
    expect(CREDIT_PACKS.starter.firstPurchaseOnly).toBe(true)
    expect(CREDIT_PACKS.starter.pricing.krw).toBeLessThan(cheapestRegularPack().pricing.krw)
    expect(cheapestRegularPack().id).not.toBe('starter')
  })
})

describe('creditsFromLabel', () => {
  // 통화는 호출자가 넘긴다(서버의 resolveCheckoutCurrency) — 로케일로 추측하지 않는다(A22).
  it("USD = '$' + USD 정가 (오늘 '$4.99')", () => {
    const p = expectedPack()
    expect(creditsFromLabel('en', 'USD')).toBe(`$${p.pricing.usd.toFixed(2)}`)
    expect(creditsFromLabel('en', 'USD')).toBe('$4.99')
  })

  it("KRW = '₩' + KRW 정가 천 단위 쉼표 (오늘 '₩5,900')", () => {
    const p = expectedPack()
    expect(creditsFromLabel('ko', 'KRW')).toBe(`₩${p.pricing.krw.toLocaleString('en-US')}`)
    expect(creditsFromLabel('ko', 'KRW')).toBe('₩5,900')
  })

  it('로케일은 통화를 바꾸지 않는다 — en 이라도 KRW 청구면 ₩, ko 라도 USD 면 $', () => {
    expect(creditsFromLabel('en', 'KRW')).toBe('₩5,900')
    expect(creditsFromLabel('ko', 'USD')).toBe('$4.99')
    expect(creditsFromLabel(undefined, 'USD')).toBe(creditsFromLabel('en', 'USD'))
    expect(creditsFromLabel('ja', 'KRW')).toBe(creditsFromLabel('en', 'KRW'))
  })
})
