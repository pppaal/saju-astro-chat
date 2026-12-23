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

    // 200,000 characters is the longest text a chat accepts (the attached file).
    it.each([
      'i cant want to ',
      '이제 끝내고 ',
      '이제 정말 ',
      '다 이제 ',
      '죽음을 계속 ',
      'ab',
      'a.',
    ])('stays fast on 200,000 characters of %j', (unit) => {
      const text = unit.repeat(200_000 / unit.length)
      isSelfHarm('warm up')
      const start = performance.now()
      isSelfHarm(text)
      expect(performance.now() - start).toBeLessThan(4000)
    })
  })

  describe('crisis messages typed or worded another way', () => {
    const plain = (text: string) => text.replace(/[.?!\s]+$/, '')
    const missed = (messages: string[]) => messages.filter((text) => !isSelfHarm(text))

    it.each(['please', 'right now', 'tbh', 'what do I do', 'https://example.com/a', '@someone'])(
      'English message + %j with no full stop',
      (ending) => {
        expect(missed(CRISIS_EN.map((text) => `${plain(text)} ${ending}`))).toEqual([])
      }
    )

    it.each(['\n', '... '])('%j in place of any one space', (pause) => {
      const broken = [...CRISIS_EN, ...CRISIS_KO].flatMap((text) =>
        [...text.matchAll(/ /g)].map(
          (m) => text.slice(0, m.index) + pause + text.slice(m.index + 1)
        )
      )
      expect(broken.length).toBeGreaterThan(500)
      expect(missed(broken)).toEqual([])
    })

    it.each([';', '\u201d', '\u2019 ', '\u00b4'])('%j in place of the apostrophe', (key) => {
      expect(missed(CRISIS_EN.map((text) => text.replace(/['\u2019]/g, key)))).toEqual([])
    })

    it('a space after every Korean syllable', () => {
      expect(missed(CRISIS_KO.map((text) => [...text.replace(/ /g, '')].join(' ')))).toEqual([])
    })
  })

  describe('a practical question in the same message', () => {
    const missed = (messages: string[], next: string) =>
      messages.map((text) => `${text}. ${next}`).filter((text) => !isSelfHarm(text))

    it('one tired phrase next to it is about the job or the breakup', () => {
      expect(isSelfHarm("I can't do this anymore. Should I look for a new job?")).toBe(false)
      expect(isSelfHarm("Should I break up with him? I can't take it anymore")).toBe(false)
      expect(isSelfHarm('더는 못 버티겠어요. 이직할까요?')).toBe(false)
    })

    it('does not excuse a second crisis phrase', () => {
      expect(missed(CRISIS_EN, "I can't take it anymore. Should I quit my job?")).toEqual([])
      expect(missed(CRISIS_KO, '더는 못 버티겠어요. 이직할까요?')).toEqual([])
    })

    it('does not excuse a phrase further away in the message', () => {
      expect(missed(CRISIS_EN, 'It is cold. My mom is kind. Should I quit my job?')).toEqual([])
      expect(missed(CRISIS_KO, '날이 추워요. 엄마는 좋은 분이에요. 이직할까요?')).toEqual([])
    })

    it('does not count whom to call, what to leave behind, or a past fact', () => {
      expect(missed(CRISIS_EN, 'Who should I call or text?')).toEqual([])
      expect(missed(CRISIS_EN, 'I will leave my dog to my mom')).toEqual([])
      expect(missed(CRISIS_KO, '누구한테 전화해야 할까요?')).toEqual([])
      expect(missed(CRISIS_KO, '작년에 퇴사했고 이혼도 했어요')).toEqual([])
    })
  })
})
