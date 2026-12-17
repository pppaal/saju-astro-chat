import { describe, expect, it } from 'vitest'
import {
  classifyAnalyzeFallbackReason,
  classifyTarotDrawError,
  isAnalyzeFallbackReason,
} from '@/app/tarot/utils/errorHandling'

describe('tarot error handling utils', () => {
  it('maps 401 to auth_failed for analyze fallback reason', () => {
    expect(classifyAnalyzeFallbackReason(401)).toBe('auth_failed')
  })

  it('validates fallback reason values', () => {
    expect(isAnalyzeFallbackReason('no_candidate')).toBe(true)
    expect(isAnalyzeFallbackReason('not_a_reason')).toBe(false)
  })

  it('separates draw credit errors (402) from auth errors (401)', () => {
    const creditError = classifyTarotDrawError(402, { error: 'No credits' }, true)
    const authError = classifyTarotDrawError(401, { error: 'Unauthorized' }, true)

    expect(creditError.code).toBe('credit_exhausted')
    expect(authError.code).toBe('auth_failed')
    expect(creditError.code).not.toBe(authError.code)
  })

  // FX-01: 서버 원문(한국어일 수도 있음)은 화면 문구로 쓰지 않는다 — 항상 ko/en 문구.
  it('never shows the raw server message; English copy when KO is off', () => {
    const raw = { error: { message: '인증이 필요합니다' } }
    for (const status of [401, 402, 403, 429, 500, 400]) {
      const err = classifyTarotDrawError(status, raw, false)
      expect(err.message).not.toMatch(/[\uac00-\ud7a3]/)
      expect(err.message.length).toBeGreaterThan(10)
      expect(err.detail).toBe('인증이 필요합니다')
    }
    expect(classifyTarotDrawError(401, raw, false).message).toBe(
      'Your sign-in has expired. Sign in again to continue your reading.'
    )
    expect(classifyTarotDrawError(429, {}, false).message).toMatch(/Too many requests/)
    expect(classifyTarotDrawError(500, { error: 'Invalid spread' }, false).message).toBe(
      'Something went wrong while drawing your cards. Please try again in a moment.'
    )
  })

  it('keeps the Korean copy for KO mode', () => {
    expect(classifyTarotDrawError(402, {}, true).message).toMatch(/크레딧이 부족해요/)
    expect(classifyTarotDrawError(500, {}, true).message).toMatch(/다시 시도해 주세요/)
  })
})
