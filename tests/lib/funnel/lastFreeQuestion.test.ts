/**
 * '무료 질문 1개 남음' 안내 — 판정 조건과 문구. 숫자(크레딧·가격)는 pricing.ts 의
 * 스타터팩(서버가 내려주는 값)에서만 오고, 남은 크레딧으로 할 수 있는 질문이 딱 1개일 때만 말한다.
 */

import { describe, it, expect } from 'vitest'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import {
  formatStarterPrice,
  lastFreeQuestionCopy,
  readRemainingCredits,
  readStarterOffer,
  shouldShowLastFreeQuestion,
} from '@/lib/funnel/lastFreeQuestion'

const starter = {
  credits: CREDIT_PACKS.starter.credits,
  usd: CREDIT_PACKS.starter.pricing.usd,
  krw: CREDIT_PACKS.starter.pricing.krw,
}

describe('shouldShowLastFreeQuestion', () => {
  it.each([
    ['the counselor', CREDIT_COSTS.counselorTurn],
    ['the couple counselor', CREDIT_COSTS.compatibilityTurn],
  ])('%s: shows while the credits pay for exactly one more question', (_label, cost) => {
    const shown = [0, 1, 2, 3, 4, 5, 6, 7].filter((n) =>
      shouldShowLastFreeQuestion(n, starter, cost)
    )
    expect(shown).toEqual([3, 4, 5])
  })

  it.each([
    ['no credits left', 0, starter, 3],
    ['the credits do not pay for a question', 2, starter, 3],
    ['the credits pay for two questions', 6, starter, 3],
    ['unknown balance', null, starter, 3],
    ['not eligible (already purchased or starter not on sale)', 3, null, 3],
    ['an empty pack', 3, { ...starter, credits: 0 }, 3],
  ])('hides when %s', (_label, remaining, offer, cost) => {
    expect(shouldShowLastFreeQuestion(remaining as number | null, offer, cost)).toBe(false)
  })
})

describe('copy', () => {
  it('reads the pack size and price from pricing.ts (en: USD)', () => {
    const c = lastFreeQuestionCopy(starter, 'en')
    expect(c.lead).toBe('1 free question left')
    expect(c.offer).toBe(
      `first purchase: ${CREDIT_PACKS.starter.credits} credits for $${CREDIT_PACKS.starter.pricing.usd.toFixed(2)}`
    )
  })

  it('has a Korean pair priced in KRW', () => {
    const c = lastFreeQuestionCopy(starter, 'ko')
    expect(c.lead).toBe('무료 질문 1개 남았어요')
    expect(c.offer).toContain(`${CREDIT_PACKS.starter.credits}크레딧`)
    expect(formatStarterPrice(starter, 'ko')).toBe(
      `₩${CREDIT_PACKS.starter.pricing.krw.toLocaleString('ko-KR')}`
    )
  })

  it('has no countdown or deadline language', () => {
    for (const lang of ['en', 'ko'] as const) {
      const c = lastFreeQuestionCopy(starter, lang)
      expect(`${c.lead} ${c.offer}`).not.toMatch(/hurry|only today|expires|ends|마감|오늘만|서두/i)
    }
  })
})

describe('response readers', () => {
  it('reads the balance from the API envelope or a bare body', () => {
    expect(readRemainingCredits({ success: true, data: { credits: { remaining: 1 } } })).toBe(1)
    expect(readRemainingCredits({ credits: { remaining: 3 } })).toBe(3)
    expect(readRemainingCredits(null)).toBeNull()
    expect(readRemainingCredits({ data: { credits: { remaining: '1' } } })).toBeNull()
  })

  it('reads the starter pack, null when not eligible or malformed', () => {
    expect(
      readStarterOffer({ data: { eligible: true, pack: { id: 'starter', ...starter } } })
    ).toEqual(starter)
    expect(readStarterOffer({ data: { eligible: false, pack: null } })).toBeNull()
    expect(readStarterOffer({ data: { pack: { credits: 8 } } })).toBeNull()
  })
})
