import { describe, it, expect } from 'vitest'
import {
  loginContextForApiPath,
  loginPromptCopy,
  loginRequiredNotice,
} from '@/lib/auth/loginPrompt'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import {
  SIGNUP_BONUS_CREDITS,
  SIGNUP_BONUS_VALID_DAYS,
  signupQuestions,
} from '@/lib/config/signupBonus'
import { tarotThemes } from '@/lib/tarot/tarot-spreads-data'

describe('loginContextForApiPath', () => {
  it('maps the routes that save and resume the blocked question', () => {
    expect(loginContextForApiPath('/api/counselor/realtime')).toBe('counselor')
    expect(loginContextForApiPath('/api/compatibility/counselor?x=1')).toBe('compatibility')
    expect(loginContextForApiPath('/api/tarot/prefetch')).toBe('tarot')
  })

  it('falls back to generic everywhere else (no saved-question promise)', () => {
    expect(loginContextForApiPath('/api/tarot/interpret-stream')).toBe('generic')
    expect(loginContextForApiPath('/api/tarot/followup')).toBe('generic')
    expect(loginContextForApiPath('/api/checkout')).toBe('generic')
    expect(loginContextForApiPath('/api/anything')).toBe('generic')
  })
})

describe('loginPromptCopy', () => {
  it('the gift pays for whole questions: two of either counselor, with nothing left over', () => {
    for (const cost of [CREDIT_COSTS.counselorTurn, CREDIT_COSTS.compatibilityTurn]) {
      expect(signupQuestions(cost)).toBe(2)
      expect(SIGNUP_BONUS_CREDITS % cost).toBe(0)
    }
  })

  it('counselor: question saved, bonus as questions for new accounts, question sent after sign-in', () => {
    const en = loginPromptCopy('counselor', 'en')
    expect(en.title).toBe('Your question is saved')
    expect(en.body).toContain(
      `get ${SIGNUP_BONUS_CREDITS} free credits, enough for ${signupQuestions(CREDIT_COSTS.counselorTurn)} questions.`
    )
    expect(en.body).toContain('we’ll send your question for you')
    expect(en.note).toContain(`${SIGNUP_BONUS_VALID_DAYS} days`)
    const ko = loginPromptCopy('counselor', 'ko')
    expect(ko.title).toBe('질문은 저장해 뒀어요')
    expect(ko.body).toContain(
      `${SIGNUP_BONUS_CREDITS} 크레딧을 받아요(질문 ${signupQuestions(CREDIT_COSTS.counselorTurn)}개)`
    )
    expect(ko.note).toContain(`${SIGNUP_BONUS_VALID_DAYS}일`)
  })

  it('compatibility: keeps both people', () => {
    const en = loginPromptCopy('compatibility', 'en')
    expect(en.title).toBe('Your question is saved')
    expect(en.body).toContain(
      `enough for ${signupQuestions(CREDIT_COSTS.compatibilityTurn)} questions.`
    )
    expect(en.body).toContain('both people')
    expect(loginPromptCopy('compatibility', 'ko').body).toContain('두 사람')
  })

  it('tarot: talks in credits (spreads cost 1–2), promises a return to the reading, not an answer', () => {
    const en = loginPromptCopy('tarot', 'en')
    expect(en.body).toContain(`${SIGNUP_BONUS_CREDITS} free credits`)
    expect(en.body).not.toContain('questions')
    expect(en.body).toContain(`1–3 card reading uses ${CREDIT_COSTS.tarotReading.small}`)
    expect(en.body).not.toContain('answer')
    // '1~3장'이 small 요금 구간과 같다 — small 요금 스프레드는 전부 3장 이하.
    const smallSpreadCards = tarotThemes
      .flatMap((t) => t.spreads)
      .map((sp) => sp.cardCount)
      .filter((c) => c < CREDIT_COSTS.tarotReading.largeSpreadMinCards)
    expect(Math.max(...smallSpreadCards)).toBe(3)
  })

  it('generic: no saved-question or instant-answer promise', () => {
    const en = loginPromptCopy('generic', 'en')
    expect(en.title).toBe('Sign in — it’s free')
    expect(en.body).toBe(
      `New accounts get ${SIGNUP_BONUS_CREDITS} free credits. A question to a counselor uses ${CREDIT_COSTS.counselorTurn}.`
    )
    expect(en.body).not.toMatch(/saved|right after/i)
  })

  // 모달은 세션이 만료된 기존 사용자에게도 뜬다 — 보너스는 새 계정 1회(initializeUserCredits)라
  // '가입하면'으로만 말하고, 크레딧 0 인 기존 사용자에게 '바로 답'을 약속하지 않는다.
  it('offers the bonus to new accounts only and never promises an instant answer', () => {
    for (const ctx of ['counselor', 'compatibility', 'tarot', 'generic'] as const) {
      const en = loginPromptCopy(ctx, 'en').body
      const ko = loginPromptCopy(ctx, 'ko').body
      expect(en).toMatch(/^(New here\? Sign up free|New accounts get)/)
      expect(ko).toMatch(/^(처음이면 무료로 가입하고|새로 가입하면)/)
      expect(en).not.toMatch(/Sign in free and|answer appears|right after you sign in/i)
      expect(ko).not.toMatch(/무료로 로그인하면|바로 답이/)
    }
  })

  // FX-01: 비로그인으로 카드를 다 고른 뒤 — '고른 카드는 저장해 뒀어요' + 가입하면 리딩.
  it('tarot_cards: cards saved, sign up free to see the reading, back to the same cards', () => {
    const en = loginPromptCopy('tarot_cards', 'en')
    expect(en.title).toBe('Your cards are saved')
    expect(en.body).toBe(
      `Sign up free to see your reading. New accounts get ${SIGNUP_BONUS_CREDITS} free credits (a 1–3 card reading uses ${CREDIT_COSTS.tarotReading.small}). We’ll bring you right back to your cards.`
    )
    expect(`${en.title} ${en.body} ${en.note}`).not.toMatch(/[\uac00-\ud7a3]/)
    const ko = loginPromptCopy('tarot_cards', 'ko')
    expect(ko.title).toBe('고른 카드는 저장해 뒀어요')
    expect(ko.body).toContain(`${SIGNUP_BONUS_CREDITS} 크레딧`)
    // 보너스는 새 계정 1회 — 기존 사용자에게 약속하지 않는다.
    expect(en.body).toMatch(/New accounts get/)
    expect(ko.body).toMatch(/새 계정엔/)
  })

  it('loginRequiredNotice follows the signup bonus constant (no hard-coded 5)', () => {
    expect(loginRequiredNotice('en')).toBe(
      `Please sign in to continue. New accounts get ${SIGNUP_BONUS_CREDITS} free credits.`
    )
    expect(loginRequiredNotice('ko')).toContain(`${SIGNUP_BONUS_CREDITS} 크레딧`)
    expect(loginRequiredNotice('en')).not.toMatch(/[\uac00-\ud7a3]/)
  })

  it('in-app browsers never promise the saved question (sign-in moves to another browser)', () => {
    for (const ctx of ['counselor', 'compatibility', 'tarot', 'tarot_cards'] as const) {
      expect(loginPromptCopy(ctx, 'en', { inApp: true })).toEqual(loginPromptCopy('generic', 'en'))
      expect(loginPromptCopy(ctx, 'ko', { inApp: true })).toEqual(loginPromptCopy('generic', 'ko'))
    }
  })
})
