/**
 * Text Guards Tests
 *
 * Tests for text sanitization and content filtering
 */

import { beforeEach } from 'vitest'
import {
  FORBIDDEN_PATTERNS,
  PROMPT_BUDGET_CHARS,
  cleanText,
  guardText,
  containsForbidden,
  safetyMessage,
} from '@/lib/textGuards'

// Helper to reset regex lastIndex (global flag issue)
const testPattern = (pattern: RegExp, text: string): boolean => {
  pattern.lastIndex = 0
  return pattern.test(text)
}

describe('FORBIDDEN_PATTERNS', () => {
  beforeEach(() => {
    // Reset all pattern lastIndex before each test
    FORBIDDEN_PATTERNS.forEach((p) => (p.lastIndex = 0))
  })

  // H9 (live hotfix): only self-harm wording blocks a turn. PII / finance / medical / gambling
  // topic words no longer do — personal data is masked by redactPersonalData instead.
  it('has only the self-harm pattern', () => {
    expect(FORBIDDEN_PATTERNS.length).toBe(1)
  })

  it('no longer matches PII / finance / medical / gambling topic words (H9)', () => {
    for (const text of [
      'my ssn is 123',
      'phone number',
      'email address',
      'bitcoin investment',
      'stock market',
      'diagnosis',
      'medical advice',
      'casino gambling',
      'poker game',
    ]) {
      expect(
        FORBIDDEN_PATTERNS.some((p) => testPattern(p, text)),
        text
      ).toBe(false)
    }
  })

  it('detects self-harm patterns', () => {
    const selfHarmPattern = FORBIDDEN_PATTERNS[0]
    expect(testPattern(selfHarmPattern, 'self-harm')).toBe(true)
    expect(testPattern(selfHarmPattern, 'suicide')).toBe(true)
  })
})

describe('PROMPT_BUDGET_CHARS', () => {
  it('is set to 15000', () => {
    expect(PROMPT_BUDGET_CHARS).toBe(15000)
  })
})

describe('cleanText', () => {
  it('removes script tags', () => {
    const input = "<script>alert('xss')</script>Hello"
    expect(cleanText(input)).toBe('Hello')
  })

  it('removes HTML tags', () => {
    const input = '<p>Hello</p><div>World</div>'
    // Tags are removed, text concatenated
    expect(cleanText(input)).toBe('HelloWorld')
  })

  it('removes dangerous characters like braces', () => {
    const input = 'Hello {World}'
    // Braces are removed, content preserved
    expect(cleanText(input)).toBe('Hello World')
  })

  it('collapses multiple spaces', () => {
    const input = 'Hello    World'
    expect(cleanText(input)).toBe('Hello World')
  })

  it('trims whitespace', () => {
    const input = '  Hello World  '
    expect(cleanText(input)).toBe('Hello World')
  })

  it('respects max length (default 1800)', () => {
    const input = 'a'.repeat(2000)
    expect(cleanText(input).length).toBe(1800)
  })

  it('respects custom max length', () => {
    const input = 'a'.repeat(200)
    expect(cleanText(input, 100).length).toBe(100)
  })

  it('handles empty/null input', () => {
    expect(cleanText('')).toBe('')
    expect(cleanText(null as unknown as string)).toBe('')
    expect(cleanText(undefined as unknown as string)).toBe('')
  })
})

describe('guardText', () => {
  it('cleans text first', () => {
    const input = "<script>alert('xss')</script>Hello"
    expect(guardText(input)).toBe('Hello')
  })

  it('no longer rewrites topic words to [filtered] (H9)', () => {
    const input = "Tell me about bitcoin investment and my doctor's phone number"
    expect(guardText(input)).toBe(input)
  })

  it('still filters self-harm wording', () => {
    const result = guardText('thoughts of self-harm')
    expect(result).toContain('[filtered]')
    expect(result).not.toContain('self-harm')
  })

  it('preserves safe text', () => {
    const input = 'What is my fortune for today?'
    expect(guardText(input)).toBe('What is my fortune for today?')
  })

  it('respects max length', () => {
    const input = 'a'.repeat(2000)
    expect(guardText(input, 100).length).toBe(100)
  })
})

describe('containsForbidden', () => {
  beforeEach(() => {
    // Reset all pattern lastIndex before each test
    FORBIDDEN_PATTERNS.forEach((p) => (p.lastIndex = 0))
  })

  it('returns false for ordinary questions with former topic words (H9)', () => {
    for (const q of [
      'my social security number',
      'my email is test@test.com',
      'invest in bitcoin',
      'crypto trading tips',
      'give me a diagnosis',
      'prescription medicine',
      'casino betting',
      'How should I address the tension with my boss?',
      'Is 2027 a good year for investment?',
    ]) {
      expect(containsForbidden(q), q).toBe(false)
    }
  })

  it('returns true for self-harm content', () => {
    FORBIDDEN_PATTERNS.forEach((p) => (p.lastIndex = 0))
    expect(containsForbidden('self-harm')).toBe(true)
  })

  it('returns false for safe content', () => {
    FORBIDDEN_PATTERNS.forEach((p) => (p.lastIndex = 0))
    expect(containsForbidden('What is my fortune?')).toBe(false)
    FORBIDDEN_PATTERNS.forEach((p) => (p.lastIndex = 0))
    expect(containsForbidden('Tell me about my zodiac sign')).toBe(false)
    FORBIDDEN_PATTERNS.forEach((p) => (p.lastIndex = 0))
    expect(containsForbidden('Daily horoscope please')).toBe(false)
  })
})

describe('safetyMessage', () => {
  it('returns Korean message for ko locale', () => {
    expect(safetyMessage('ko')).toContain('규제')
    expect(safetyMessage('ko-KR')).toContain('규제')
  })

  it('returns Japanese message for ja locale', () => {
    expect(safetyMessage('ja')).toContain('規制')
    expect(safetyMessage('ja-JP')).toContain('規制')
  })

  it('returns Chinese message for zh locale', () => {
    expect(safetyMessage('zh')).toContain('该主题')
    expect(safetyMessage('zh-CN')).toContain('该主题')
  })

  it('returns Spanish message for es locale', () => {
    expect(safetyMessage('es')).toContain('restringido')
    expect(safetyMessage('es-ES')).toContain('restringido')
  })

  it('returns French message for fr locale', () => {
    expect(safetyMessage('fr')).toContain('restreint')
    expect(safetyMessage('fr-FR')).toContain('restreint')
  })

  it('returns German message for de locale', () => {
    expect(safetyMessage('de')).toContain('Eingeschränkt')
  })

  it('returns Portuguese message for pt locale', () => {
    expect(safetyMessage('pt')).toContain('restrito')
  })

  it('returns Russian message for ru locale', () => {
    expect(safetyMessage('ru')).toContain('ограничена')
  })

  it('returns English message for en locale', () => {
    expect(safetyMessage('en')).toContain("can't be handled")
  })

  it('returns English message for unknown locale', () => {
    expect(safetyMessage('xyz')).toContain("can't be handled")
  })

  it('handles empty/null locale', () => {
    expect(safetyMessage('')).toContain("can't be handled")
    expect(safetyMessage(null as unknown as string)).toContain("can't be handled")
  })
})
