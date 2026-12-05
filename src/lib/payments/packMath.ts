// src/lib/payments/packMath.ts
//
// 팩 한 줄(PackRow)이 보여 줄 숫자 — "≈ $0.29 / question", "≈ 70 questions · or 35 five-card
// spreads". 표시 전용 순수 함수다(과금 · 청구 금액에는 쓰지 않는다).
//
// 숫자의 출처는 둘뿐이다:
//   - 팩 크기 · 정가 → pricing.ts(CREDIT_PACKS · packAmount). 여기서 다시 적지 않는다.
//   - 한 번 쓸 때 드는 크레딧 → creditCosts.ts(CREDIT_COSTS). 상담 질문 1 · 5장 이상 스프레드 2.
// 그래서 팩 표나 소모량 정책이 바뀌면 이 함수의 결과도 따라 바뀐다 — 화면에 숫자를 하드코딩하지
// 않는다(결정 22: 표시만 바꾼다, 결정 23: 질문당 가격 표시).
//
// 질문당 가격은 정가를 "질문 한 번에 드는 크레딧" 비율로 나눠 통화의 최소 단위(센트 · 원)에서
// 반올림한다. pricing.ts 에 손으로 적힌 perCreditUsd · perCreditKrw 와 같은 값이 나와야 한다 —
// 테스트(tests/lib/payments/packMath.test.ts)가 모든 팩 × 두 통화에서 맞춰 본다.

import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import {
  CREDIT_PACKS,
  formatPrice,
  packAmount,
  type CreditPackType,
  type Currency,
} from '@/lib/config/pricing'
import { asMinor, toMajor, toMinor, type Major } from './money'

/** 팩 하나의 표시용 숫자(통화별). 금액은 기본 단위(Major)다. */
export interface PackFigures {
  id: CreditPackType
  credits: number
  /** 팩 정가 — packAmount 그대로. */
  amount: Major
  /** 상담 질문 한 번(CREDIT_COSTS.counselorTurn)에 해당하는 가격 — 최소 단위에서 반올림. */
  perQuestion: Major
  /** 이 팩으로 할 수 있는 상담 질문 수 — floor(credits / counselorTurn). */
  questions: number
  /** 5장 이상 타로 스프레드 횟수 — floor(credits / tarotReading.large). */
  largeSpreads: number
  /** 'Recommended' 표지(pricing.ts popular — 현재 Plus). */
  recommended: boolean
  /** 첫 구매 한정(starter) — 일반 그리드에 넣지 않는다. */
  firstPurchaseOnly: boolean
}

/** 표시 문자열까지 붙인 꼴 — PackRow 가 그대로 받는다. */
export interface PackDisplay extends PackFigures {
  /** 'formatPrice(amount)' — '$19.99' · '₩24,900'. */
  price: string
  /** 'formatPrice(perQuestion)' — '$0.29' · '₩356'. */
  perQuestionPrice: string
}

export function packFigures(packId: CreditPackType, currency: Currency): PackFigures {
  const pack = CREDIT_PACKS[packId]
  const amount = packAmount(packId, currency)
  const perTurn = CREDIT_COSTS.counselorTurn
  const perQuestionMinor = Math.round((toMinor(amount, currency) * perTurn) / pack.credits)
  return {
    id: pack.id,
    credits: pack.credits,
    amount,
    perQuestion: toMajor(asMinor(perQuestionMinor), currency),
    questions: Math.floor(pack.credits / perTurn),
    largeSpreads: Math.floor(pack.credits / CREDIT_COSTS.tarotReading.large),
    recommended: pack.popular === true,
    firstPurchaseOnly: pack.firstPurchaseOnly === true,
  }
}

/**
 * 표시용 숫자 + 가격 문자열. currency 는 서버가 확정한 청구 통화(resolveCheckoutCurrency)를
 * 넘긴다 — 표시 통화 == 청구 통화(pricing.ts creditsFromLabel 주석 참고).
 */
export function packDisplay(
  packId: CreditPackType,
  currency: Currency,
  locale: 'ko' | 'en'
): PackDisplay {
  const f = packFigures(packId, currency)
  return {
    ...f,
    price: formatPrice(f.amount, currency, locale),
    perQuestionPrice: formatPrice(f.perQuestion, currency, locale),
  }
}
