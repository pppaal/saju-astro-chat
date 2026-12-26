/**
 * 비로그인 상담사 안내 문구 — ko/en 짝, 진행 순서(질문 → 정보 → 무료 가입), 가입 보너스 숫자가
 * signupBonus.ts 와 같다.
 */
import { describe, it, expect } from 'vitest'
import { guestIntroCopy } from '@/lib/counselor/guestIntro'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { signupQuestions } from '@/lib/config/signupBonus'

describe('guestIntroCopy', () => {
  it.each(['destiny', 'compat'] as const)('%s: en and ko have the same shape', (kind) => {
    const en = guestIntroCopy(kind, 'en')
    const ko = guestIntroCopy(kind, 'ko')
    expect(en.steps).toHaveLength(3)
    expect(ko.steps).toHaveLength(3)
    expect(en.examples.length).toBe(ko.examples.length)
    expect(Boolean(en.action)).toBe(Boolean(ko.action))
    // 마지막 단계는 언제나 '무료 가입 → 답'.
    expect(en.steps[2]).toMatch(/sign up free/i)
    expect(ko.steps[2]).toContain('무료로 가입')
  })

  it('states the real sign-up bonus, for new accounts only', () => {
    expect(guestIntroCopy('destiny', 'en').note).toContain(
      `New accounts get ${signupQuestions(CREDIT_COSTS.counselorTurn)} questions free`
    )
    expect(guestIntroCopy('compat', 'ko').note).toContain(
      `새로 가입하면 질문 ${signupQuestions(CREDIT_COSTS.compatibilityTurn)}개가 무료`
    )
  })

  it('only the compatibility intro offers the "add two people" action', () => {
    expect(guestIntroCopy('destiny', 'en').action).toBeUndefined()
    expect(guestIntroCopy('compat', 'en').action).toBe('Add the two of you')
  })
})
