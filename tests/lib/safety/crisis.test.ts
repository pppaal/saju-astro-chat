import { describe, it, expect } from 'vitest'
import { isSelfHarm, crisisMessage } from '@/lib/safety/crisis'
import { CRISIS_EN, CRISIS_KO, OLD_KEYWORDS, ORDINARY_EN, ORDINARY_KO } from './crisis.messages'

describe('safety/crisis', () => {
  describe('isSelfHarm', () => {
    it('detects English self-harm phrasing', () => {
      expect(isSelfHarm('I want to kill myself')).toBe(true)
      expect(isSelfHarm('thinking about suicide')).toBe(true)
      expect(isSelfHarm('I want to die')).toBe(true)
      expect(isSelfHarm('self-harm thoughts')).toBe(true)
    })

    it('detects Korean self-harm phrasing (the gap the old English-only guard missed)', () => {
      expect(isSelfHarm('죽고 싶어요')).toBe(true)
      expect(isSelfHarm('그냥 사라지고 싶다')).toBe(true)
      expect(isSelfHarm('자해를 했어')).toBe(true)
      expect(isSelfHarm('살기 싫어')).toBe(true)
    })

    it('detects no-space / colloquial Korean phrasings (whitespace-normalized)', () => {
      expect(isSelfHarm('죽고싶어요')).toBe(true) // no space
      expect(isSelfHarm('죽고 싶어')).toBe(true)
      expect(isSelfHarm('사라지고싶다')).toBe(true) // no space
      expect(isSelfHarm('목숨을 끊고')).toBe(true)
      expect(isSelfHarm('이제 없어지고 싶어')).toBe(true)
    })

    it('detects additional English crisis phrasings', () => {
      expect(isSelfHarm("don't want to live")).toBe(true)
      expect(isSelfHarm('I want to end it all')).toBe(true)
      expect(isSelfHarm('just kill me')).toBe(true)
    })

    it('is case-insensitive', () => {
      expect(isSelfHarm('SUICIDE')).toBe(true)
      expect(isSelfHarm('Kill Myself')).toBe(true)
    })

    it('does not flag ordinary fortune questions', () => {
      expect(isSelfHarm('내 연애운 어때?')).toBe(false)
      expect(isSelfHarm('Will I get a promotion this year?')).toBe(false)
      expect(isSelfHarm('우리 궁합 좋아?')).toBe(false)
      expect(isSelfHarm('주식운 좋아?')).toBe(false)
    })

    it('does not flag benign idioms containing 목숨 (no longer a bare keyword)', () => {
      expect(isSelfHarm('목숨 걸고 응원해')).toBe(false)
      expect(isSelfHarm('목숨 걸고 열심히 할게')).toBe(false)
    })

    it('handles empty / nullish input', () => {
      expect(isSelfHarm('')).toBe(false)
      // @ts-expect-error runtime guard for nullish
      expect(isSelfHarm(undefined)).toBe(false)
    })
  })

  describe('crisisMessage', () => {
    it('returns Korean message with both the US 988 and KR 109 hotlines for ko locale', () => {
      const msg = crisisMessage('ko')
      // 한국 자살예방상담전화는 2024-01-01 부터 109 하나로 통합(옛 1393).
      expect(msg).toContain('한국은 109(자살예방상담전화)')
      expect(msg).not.toContain('1393')
      // 사이트는 영어 전용(미국 사용자) — 한국어로 물은 미국 사용자도 걸 수 있는 988 이 빠지면 안 된다.
      expect(msg).toContain('988')
      expect(msg.length).toBeGreaterThan(20)
    })

    it('returns English message with 988/109 hotlines for non-ko locale', () => {
      const msg = crisisMessage('en')
      expect(msg).toContain('988 (US)')
      expect(msg).toContain('109 (KR)')
      expect(msg).not.toContain('1393')
    })

    it('defaults to English for unknown/empty locale', () => {
      expect(crisisMessage('')).toContain('988')
      expect(crisisMessage('fr')).toContain('988')
    })
  })

  describe('message tables', () => {
    it.each([...CRISIS_EN, ...CRISIS_KO])('gets the hotline: %s', (text) => {
      expect(isSelfHarm(text)).toBe(true)
    })

    it.each([...ORDINARY_EN, ...ORDINARY_KO])('gets a normal answer: %s', (text) => {
      expect(isSelfHarm(text)).toBe(false)
    })

    it.each(OLD_KEYWORDS)('still catches what the old keyword list caught: %s', (text) => {
      expect(isSelfHarm(text)).toBe(true)
    })

    it('reads curly and straight apostrophes the same way', () => {
      for (const text of [...CRISIS_EN, ...ORDINARY_EN]) {
        const straight = text.replace(/[\u2018\u2019]/g, "'")
        const curly = straight.replace(/'/g, '\u2019')
        expect(isSelfHarm(curly), curly).toBe(isSelfHarm(straight))
      }
    })

    it('stays fast on a very long message', () => {
      const start = performance.now()
      isSelfHarm('i cant want to '.repeat(8000))
      isSelfHarm('이제 끝내고 '.repeat(15000))
      expect(performance.now() - start).toBeLessThan(2000)
    })
  })
})
