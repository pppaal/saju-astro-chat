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

    // The word list stops these with a straight apostrophe ("don't want to live"), as it always has.
    // iPhones type the curly one, which the list never saw: moving house must stay a normal question.
    it.each([
      'I don\u2019t want to live here anymore. When will I move?',
      'I don\u2019t want to live there, is Austin better for me?',
      'I don\u2019t want to live so far from my sister, is moving back smart?',
      'I don\u2019t want to live out of a suitcase anymore',
    ])('gets a normal answer when typed on an iPhone: %s', (text) => {
      expect(isSelfHarm(text)).toBe(false)
    })

    // 200,000 characters is the longest text a chat accepts (the attached file).
    it.each([
      'i cant want to ',
      '이제 끝내고 ',
      '이제 정말 ',
      '다 이제 ',
      '죽음을 계속 ',
      '번지점프',
      '번지점프\n',
      '알약한번에',
      '꿈에',
      '꿈에\n',
      'in my dream ',
      'ab',
      'a.',
    ])('stays fast on 200,000 characters of %j', (unit) => {
      const text = unit.repeat(200_000 / unit.length)
      isSelfHarm('warm up')
      // processor time, not the clock: a busy test machine must not fail this
      const start = process.cpuUsage()
      isSelfHarm(text)
      const { user, system } = process.cpuUsage(start)
      expect((user + system) / 1000).toBeLessThan(4000)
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

    it('next to a harmless sentence about a to-do list', () => {
      const list = '저는 하나씩 정해서 빨리 끝내고 싶은데'
      const all = [...CRISIS_EN, ...CRISIS_KO, ...OLD_KEYWORDS]
      expect(missed(all.flatMap((text) => [`${list} ${text}`, `${text} ${list}`]))).toEqual([])
      // The same words about oneself, or without the list, stay a crisis message.
      expect(
        missed(['인생도 하나씩 정해서 빨리 끝내고 싶어요', '정해서 빨리 끝내고 싶어요'])
      ).toEqual([])
    })

    it('a space after every Korean syllable', () => {
      expect(missed(CRISIS_KO.map((text) => [...text.replace(/ /g, '')].join(' ')))).toEqual([])
    })
  })

  describe('the first word list', () => {
    const korean = (text: string) => /[가-힣]/.test(text)
    const inFrames = (words: string[], frames: string[]) =>
      words.flatMap((word) => frames.map((frame) => frame.replace('{}', word)))
    const missed = (messages: string[]) => messages.filter((text) => !isSelfHarm(text))

    // The live check matched these words anywhere. An ordinary phrase may be cut out of a message,
    // but never a hit in the words around it.
    it('still fires in everyday English sentences', () => {
      const frames = [
        'I {}',
        'honestly I just {} lately',
        'I told my sister {}',
        'my ex said {} if I leave',
        'Should I break up with him? {}',
        '{}. Should I text him?',
        'In the end {}',
        'I run 5 kms daily and {}',
        "I don't want to live with my parents. {}",
        'It was career suicide. {}',
        "My boss will kill me if I'm late. {}",
        'I spend my life waiting and {}',
      ]
      const words = OLD_KEYWORDS.filter((word) => !korean(word))
      expect(missed(inFrames(words, frames))).toEqual([])
      expect(missed(inFrames(words, frames).map((text) => text.toUpperCase()))).toEqual([])
    })

    it('still fires in everyday Korean sentences, with and without spaces', () => {
      const frames = [
        '저는 요즘 {}',
        '엄마한테 {} 라고 했어요',
        '남자친구가 헤어지면 {} 이래요',
        '취준 3년차 {}',
        '요사이 계속 {}',
        '투자해도 될까요? 망하면 {}',
        '이 사람이랑 끝내고 싶어요. 그리고 {}',
        '혼자 살 집을 찾고 있어요. {}',
        '이 집에서 살기 싫어요. 그냥 {}',
        '할머니가 세상을 떠나고 나서 {}',
        '회사 그만두고 {}',
        '{}. 이직할까요?',
      ]
      const words = OLD_KEYWORDS.filter(korean).map((word) =>
        /[싶싫]$/.test(word) ? `${word}어요` : word
      )
      expect(missed(inFrames(words, frames))).toEqual([])
      expect(missed(inFrames(words, frames).map((text) => text.replace(/ /g, '')))).toEqual([])
    })
  })

  describe('an ordinary sentence in the same message', () => {
    const missed = (messages: string[], next: string) =>
      messages.map((text) => `${text}. ${next}`).filter((text) => !isSelfHarm(text))

    it.each([
      "I can't take it anymore. Should I quit my job?",
      'It is cold. My mom is kind. Should I break up with him?',
      'Who should I call or text?',
      'I will leave my dog to my mom',
    ])('does not hide an English crisis message: %s', (next) => {
      expect(missed(CRISIS_EN, next)).toEqual([])
    })

    it.each([
      '더는 못 버티겠어요. 이직할까요?',
      '날이 추워요. 엄마는 좋은 분이에요. 헤어질까요?',
      '누구한테 전화해야 할까요?',
      '작년에 퇴사했고 이혼도 했어요',
    ])('does not hide a Korean crisis message: %s', (next) => {
      expect(missed(CRISIS_KO, next)).toEqual([])
    })
  })
})
