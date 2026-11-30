/**
 * packMath — 팩 한 줄의 표시 숫자(질문당 가격 · 질문 수 · 5장 스프레드 수)가 pricing.ts 와
 * creditCosts.ts 에서만 나오는지, 모든 팩 × 두 통화에서 확인한다.
 */
import { describe, it, expect } from 'vitest'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import {
  CREDIT_PACKS,
  formatPrice,
  getAllCreditPackIds,
  packAmount,
  packPerCredit,
  type Currency,
} from '@/lib/config/pricing'
import { packDisplay, packFigures } from '@/lib/payments/packMath'

const CURRENCIES: Currency[] = ['USD', 'KRW']
const CASES = getAllCreditPackIds().flatMap((id) => CURRENCIES.map((c) => [id, c] as const))

describe('packFigures', () => {
  it('팩이 하나 이상 있다', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(12)
  })

  it.each(CASES)('%s · %s — 크레딧 · 정가는 pricing.ts 그대로', (id, currency) => {
    const f = packFigures(id, currency)
    expect(f.id).toBe(id)
    expect(f.credits).toBe(CREDIT_PACKS[id].credits)
    expect(f.amount).toBe(packAmount(id, currency))
  })

  it.each(CASES)('%s · %s — 질문당 가격 = pricing.ts 의 크레딧당 단가', (id, currency) => {
    // 상담 질문 한 번 = 1크레딧(counselorTurn)이라 질문당 = 크레딧당. 손으로 적힌 perCredit* 와
    // 정가 ÷ 크레딧(최소 단위 반올림)이 같아야 한다 — 어긋나면 표가 틀린 것.
    expect(CREDIT_COSTS.counselorTurn).toBe(1)
    expect(packFigures(id, currency).perQuestion).toBe(packPerCredit(id, currency))
  })

  it.each(CASES)('%s · %s — 질문 수 · 5장 스프레드 수는 creditCosts 로 나눈 몫', (id, currency) => {
    const f = packFigures(id, currency)
    const credits = CREDIT_PACKS[id].credits
    expect(f.questions).toBe(Math.floor(credits / CREDIT_COSTS.counselorTurn))
    expect(f.largeSpreads).toBe(Math.floor(credits / CREDIT_COSTS.tarotReading.large))
    expect(f.largeSpreads).toBe(Math.floor(credits / 2))
  })

  it('Recommended 는 popular 팩(Plus)만, 첫 구매 한정은 starter 만', () => {
    const ids = getAllCreditPackIds()
    expect(ids.filter((id) => packFigures(id, 'USD').recommended)).toEqual(['plus'])
    expect(ids.filter((id) => packFigures(id, 'USD').firstPurchaseOnly)).toEqual(['starter'])
  })

  it('큰 팩일수록 질문당 가격이 내려간다(mini → ultimate)', () => {
    const grid = getAllCreditPackIds().filter((id) => !CREDIT_PACKS[id].firstPurchaseOnly)
    for (const currency of CURRENCIES) {
      const rates = grid.map((id) => packFigures(id, currency).perQuestion)
      for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeLessThan(rates[i - 1])
    }
  })
})

describe('packDisplay', () => {
  it.each(CASES)('%s · %s — 가격 문자열은 formatPrice 를 거친다', (id, currency) => {
    const d = packDisplay(id, currency, 'en')
    expect(d.price).toBe(formatPrice(packAmount(id, currency), currency, 'en'))
    expect(d.perQuestionPrice).toBe(formatPrice(packPerCredit(id, currency), currency, 'en'))
  })

  // 시안(Pricing9 · TopUp9)과 브리프 §3.1 · §3.5 의 USD 문구 — 팩 표가 바뀌면 여기서 깨져 시안과
  // 화면이 함께 다시 맞춰져야 함을 알린다.
  it.each([
    ['starter', '$1.99', '$0.25', 8, 4],
    ['mini', '$4.99', '$0.42', 12, 6],
    ['standard', '$9.99', '$0.33', 30, 15],
    ['plus', '$19.99', '$0.29', 70, 35],
    ['mega', '$34.99', '$0.25', 140, 70],
    ['ultimate', '$59.99', '$0.21', 280, 140],
  ] as const)('%s — %s · ≈ %s / question · %d questions · %d spreads', (id, price, perQ, q, s) => {
    const d = packDisplay(id, 'USD', 'en')
    expect(d.price).toBe(price)
    expect(d.perQuestionPrice).toBe(perQ)
    expect(d.questions).toBe(q)
    expect(d.largeSpreads).toBe(s)
  })

  it('KRW — 원 단위 반올림(Plus ₩24,900 ÷ 70 = ₩356)', () => {
    const d = packDisplay('plus', 'KRW', 'ko')
    expect(d.price).toBe('₩24,900')
    expect(d.perQuestionPrice).toBe('₩356')
  })
})
