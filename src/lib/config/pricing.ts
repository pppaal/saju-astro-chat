// src/lib/config/pricing.ts
// Centralized pricing configuration - Single source of truth for all pricing-related constants

// ============================================================================
// CURRENCY & LOCALE
// ============================================================================

import { asMajor, type Major } from '@/lib/payments/money'
import { enabledLocale } from '@/i18n/localeSwitch'

const CURRENCIES = {
  KRW: 'KRW',
  USD: 'USD',
} as const

export type Currency = keyof typeof CURRENCIES

// ============================================================================
// CREDIT PACKS (One-time purchases)
// ============================================================================

export type CreditPackType = 'starter' | 'mini' | 'standard' | 'plus' | 'mega' | 'ultimate'

export interface CreditPack {
  id: CreditPackType
  credits: number
  pricing: {
    krw: number
    usd: number
  }
  /** Per-credit price in KRW (for display and calculations) */
  perCreditKrw: number
  /** Per-credit price in USD */
  perCreditUsd: number
  popular?: boolean
  /**
   * First-purchase-only impulse pack. Eligibility (no prior purchase) is
   * enforced server-side at checkout creation; this pack is excluded from the
   * regular /pricing grid and surfaced only in the credit-depleted modal.
   */
  firstPurchaseOnly?: boolean
}

// 가치기반(value-based) 가격 — 2026-06 개편(B안, ~3배 인상). 시장 앵커: 오프라인
// 사주 ₩30,000~100,000/회, 포스텔러 프리미엄 리딩 ₩10,000~22,000/건, 헬로우봇
// 구독 ₩26,000/월. 엔진 실비는 reading당 ₩15~19(Haiku+캐시, 마진 86~90%)라
// 인상 후에도 여유가 큼. per-credit 위계: 큰 팩일수록 쌈(mini→ultimate 단조감소).
// starter 는 첫구매 1회 한정 미끼(grid 미노출, 모달 전용).
export const CREDIT_PACKS: Record<CreditPackType, CreditPack> = {
  starter: {
    id: 'starter',
    credits: 8,
    pricing: { krw: 2900, usd: 1.99 },
    perCreditKrw: 363,
    perCreditUsd: 0.25,
    firstPurchaseOnly: true,
  },
  mini: {
    id: 'mini',
    credits: 12,
    pricing: { krw: 5900, usd: 4.99 },
    perCreditKrw: 492,
    perCreditUsd: 0.42,
  },
  standard: {
    id: 'standard',
    credits: 30,
    pricing: { krw: 12900, usd: 9.99 },
    perCreditKrw: 430,
    perCreditUsd: 0.33,
  },
  plus: {
    id: 'plus',
    credits: 70,
    pricing: { krw: 24900, usd: 19.99 },
    perCreditKrw: 356,
    perCreditUsd: 0.29,
    popular: true,
  },
  mega: {
    id: 'mega',
    credits: 140,
    pricing: { krw: 44900, usd: 34.99 },
    perCreditKrw: 321,
    perCreditUsd: 0.25,
  },
  ultimate: {
    id: 'ultimate',
    credits: 280,
    pricing: { krw: 79900, usd: 59.99 },
    perCreditKrw: 285,
    perCreditUsd: 0.21,
  },
} as const

/**
 * Base per-credit price for display + admin revenue estimates (mini pack rate).
 * 실제 환불은 원결제액 기준이라 이 값을 쓰지 않음 — 표시/추정 전용.
 * 2026-06 가치기반 개편으로 mini 단가 ₩190 → ₩492.
 */
export const BASE_CREDIT_PRICE_KRW = 492

// ============================================================================
// CURRENCY RESOLUTION (SSOT — 표시 통화 == 청구 통화)
// ============================================================================

/**
 * 결제 기본 통화. 통화별 Stripe Price 가 없으면 여기로 폴백한다.
 */
export const DEFAULT_CURRENCY: Currency = 'KRW'

/**
 * 로케일 → 통화. **표시와 청구가 반드시 이 함수 하나만 보게 한다.**
 *
 * 예전 버그: /pricing 은 `locale === 'ko' ? krw : usd` 로 표시했는데
 * /api/checkout 은 팩당 Stripe Price ID 를 하나만 넘겼다. Stripe Price 는 통화가
 * 하나뿐이라, 영어 방문자가 `$9.99` 를 보고 결제창에서 `₩12,900` 을 받았다
 * (국경 간 디지털재 장바구니 이탈의 최대 원인). 표시·청구가 같은 함수를
 * 거치게 해서 구조적으로 어긋날 수 없게 한다 — 실제 청구 통화는
 * `resolveCheckoutCurrency`(prices.ts)가 Price 설정 여부까지 보고 확정한다.
 */
export function currencyForLocale(locale: string | null | undefined): Currency {
  // 로케일은 스위치(enabledLocale)를 거친다 — 영어 전용(KO_ENABLED=false) 중엔 'ko' 가 와도
  // USD. 클라이언트가 locale 쿠키·헤더로 KRW 청구를 고를 수 없다(통화 쇼핑 방지).
  return enabledLocale(locale) === 'ko' ? 'KRW' : 'USD'
}

/**
 * 팩 정가 — 통화별. 표시와 청구가 같은 값을 읽는다.
 *
 * **반환은 기본 단위(Major)다.** KRW 12900(=₩12,900), USD 9.99(=$9.99).
 * Stripe 금액·환불 수수료는 최소 단위(Minor)라 섞으면 100배 틀린다 —
 * 타입으로 막는다(money.ts). 최소 단위가 필요하면 `toMinor(...)` 를 거친다.
 */
export function packAmount(packId: CreditPackType, currency: Currency): Major {
  const p = CREDIT_PACKS[packId].pricing
  return asMajor(currency === 'KRW' ? p.krw : p.usd)
}

/** 크레딧당 단가 — 통화별, 기본 단위(그리드의 "1크레딧 ≈" 표시용). */
export function packPerCredit(packId: CreditPackType, currency: Currency): Major {
  const p = CREDIT_PACKS[packId]
  return asMajor(currency === 'KRW' ? p.perCreditKrw : p.perCreditUsd)
}

/**
 * Bonus credit expiration period in months
 */
export const BONUS_CREDIT_EXPIRATION_MONTHS = 3

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Get credit pack discount percentage compared to mini pack
 */
export function getCreditPackDiscount(packId: CreditPackType): number {
  const pack = CREDIT_PACKS[packId]
  const miniRate = CREDIT_PACKS.mini.perCreditKrw
  return Math.round((1 - pack.perCreditKrw / miniRate) * 100)
}

/**
 * Get all credit pack IDs
 */
export function getAllCreditPackIds(): CreditPackType[] {
  return Object.keys(CREDIT_PACKS) as CreditPackType[]
}

/**
 * 가격 표기 — 숫자 모양은 'en-US' 묶음(쉼표 천 단위)으로 고정한다: KRW '₩5,900', USD '$4.99'.
 * 실행 환경의 기본 로케일을 읽지 않는다(G14) — 예전엔 toLocaleString() 을 로케일 없이 불러,
 * 서버 렌더한 PriceLine 이 de-DE 브라우저에서 '₩5.900' 으로 하이드레이트돼 달라졌다.
 * ko/en 화면 모두 같은 숫자 모양(한국어도 쉼표 묶음)이고, locale 은 0원의 '무료'/'Free' 만 고른다.
 */
const KRW_DIGITS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const USD_DIGITS = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatPrice(
  amount: number,
  currency: Currency,
  locale: 'ko' | 'en' = 'ko'
): string {
  if (amount === 0) {
    return locale === 'ko' ? '무료' : 'Free'
  }

  if (currency === 'KRW') {
    return `₩${KRW_DIGITS.format(amount)}`
  }
  return `$${USD_DIGITS.format(amount)}`
}

// ============================================================================
// "CREDITS FROM" — 홈·Explore·상담사 CTA 의 최저가 표기
// ============================================================================

/**
 * 첫구매 한정이 아닌 팩 중 가장 싼 팩 — "Credits from $4.99" 의 기준.
 * starter(firstPurchaseOnly)는 아무나 살 수 없으므로 "부터" 가격에서 뺀다.
 * 가격(정가 KRW) 오름차순 첫째 — 표가 바뀌어도 이 함수가 기준을 다시 고른다.
 */
export function cheapestRegularPack(): CreditPack {
  const regular = getAllCreditPackIds()
    .map((id) => CREDIT_PACKS[id])
    .filter((p) => !p.firstPurchaseOnly)
  return regular.reduce((min, p) => (p.pricing.krw < min.pricing.krw ? p : min), regular[0])
}

/**
 * 최저가 라벨 — USD '$4.99' · KRW '₩5,900'. 금액은 packAmount, 표기는 formatPrice 를 그대로
 * 거친다. locale 은 문구(0원의 '무료'/'Free')만 고르고 통화를 정하지 않는다.
 *
 * **currency 는 서버가 resolveCheckoutCurrency(locale)(prices.ts)로 확정한 실제 청구 통화다.**
 * 예전엔 여기서 currencyForLocale(locale) 로 정해, 영어 전용(오너 결정 20)에선 늘 '$' 를
 * 그렸다 — 그런데 USD Stripe Price(STRIPE_PRICE_CREDIT_*_USD)가 여섯 팩 전부에 없으면
 * /pricing 과 /api/checkout 은 KRW 로 폴백하므로, 홈·인생 흐름·캘린더는 '$4.99',
 * 요금제와 결제창은 '₩5,900' 이 됐다(PR 본문 A22). 환경변수는 서버만 보므로 이 모듈이
 * 직접 판정하지 않고(prices.ts 가 이 모듈을 가져오므로 순환도 생긴다), 호출부가 서버에서
 * 받은 통화를 넘긴다. 기본값을 두지 않는다 — 기본값이 바로 그 불일치였다.
 */
export function creditsFromLabel(locale: string | null | undefined, currency: Currency): string {
  const pack = cheapestRegularPack()
  return formatPrice(packAmount(pack.id, currency), currency, enabledLocale(locale))
}
