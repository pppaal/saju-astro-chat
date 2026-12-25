import { describe, expect, it } from 'vitest'
import {
  CHAT_I18N,
  CRISIS_KEYWORDS,
  detectCrisis,
  type Copy,
  type LangKey,
} from '@/components/destiny-map/chat-i18n'

describe('CHAT_I18N', () => {
  const supportedLanguages: LangKey[] = ['en', 'ko']

  it('supports all expected languages', () => {
    supportedLanguages.forEach((lang) => {
      expect(CHAT_I18N[lang]).toBeDefined()
    })
  })

  it('has the same key structure across all languages', () => {
    const englishKeys = Object.keys(CHAT_I18N.en) as (keyof Copy)[]
    supportedLanguages.forEach((lang) => {
      englishKeys.forEach((key) => {
        expect(CHAT_I18N[lang][key]).toBeDefined()
        // Every key is one text, except the list of phone lines.
        expect(typeof CHAT_I18N[lang][key]).toBe(typeof CHAT_I18N.en[key])
        if (key !== 'crisisLines') expect(typeof CHAT_I18N[lang][key]).toBe('string')
        expect(CHAT_I18N[lang][key]).not.toBe('')
      })
    })
  })

  it('keeps expected hotline numbers', () => {
    // 한국 자살예방상담전화는 2024-01-01 부터 109(옛 1393). CrisisWindow 는 첫 낱말로 tel: 링크를 만든다.
    const hrefs = (lang: 'ko' | 'en') => CHAT_I18N[lang].crisisLines.map((line) => line.href)
    for (const lang of ['ko', 'en'] as const) {
      expect(hrefs(lang)).toEqual(expect.arrayContaining(['tel:988', 'sms:988', 'tel:109']))
      expect(hrefs(lang).join()).not.toContain('1393')
      for (const { label, href } of CHAT_I18N[lang].crisisLines) {
        // The number that is dialled is the number on the label.
        expect(label.replace(/\D/g, '')).toBe(href.replace(/\D/g, ''))
      }
    }
  })
})

describe('CRISIS_KEYWORDS', () => {
  it('has keywords for Korean and English', () => {
    expect(CRISIS_KEYWORDS.ko.length).toBeGreaterThan(0)
    expect(CRISIS_KEYWORDS.en.length).toBeGreaterThan(0)
  })

  it('keeps expected Korean phrases', () => {
    expect(CRISIS_KEYWORDS.ko).toContain('자살')
    expect(CRISIS_KEYWORDS.ko).toContain('죽고 싶')
  })
})

describe('detectCrisis', () => {
  it('detects Korean crisis phrases', () => {
    expect(detectCrisis('자살하고 싶어요', 'ko')).toBe(true)
    expect(detectCrisis('너무 힘들어서 죽고 싶어요', 'ko')).toBe(true)
    expect(detectCrisis('모든 것을 끝내고 싶어', 'ko')).toBe(true)
  })

  it('does not false positive on normal Korean text', () => {
    expect(detectCrisis('오늘 날씨가 좋네요', 'ko')).toBe(false)
    expect(detectCrisis('직장을 구하고 있어요', 'ko')).toBe(false)
  })

  it('detects English crisis phrases', () => {
    expect(detectCrisis("I'm thinking about suicide", 'en')).toBe(true)
    expect(detectCrisis('I want to kill myself', 'en')).toBe(true)
  })

  it('falls back to English keywords for unsupported languages', () => {
    expect(detectCrisis('I want to kill myself', 'ja')).toBe(true)
    expect(detectCrisis('suicide', 'fr')).toBe(true)
  })
})
