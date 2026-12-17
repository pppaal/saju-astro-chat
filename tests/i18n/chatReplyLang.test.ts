/**
 * chatReplyLang — 채팅 답 언어(owner 2026-12-17: "채팅에서 한국말로 물어보면 한국말로 대답, 제한 없음").
 *
 * 사이트는 영어 전용(KO_ENABLED=false) 그대로다. 채팅 답만 사용자의 마지막 메시지 언어를 따른다:
 *  - 한글 → lang 'ko'
 *  - 영어·한국어 외 언어 → lang 'en' + mirrorUserLanguage
 *  - 영어(또는 판단 불가) → fallback 그대로(예전 동작)
 */

import { describe, it, expect } from 'vitest'
import { chatReplyLang, enabledLocale, KO_ENABLED } from '@/i18n/localeSwitch'

const KO = { lang: 'ko', mirrorUserLanguage: false }
const MIRROR = { lang: 'en', mirrorUserLanguage: true }
const EN = { lang: 'en', mirrorUserLanguage: false }

describe('chatReplyLang — Korean questions get Korean replies while the site stays EN-only', () => {
  it('the site switch is untouched', () => {
    expect(KO_ENABLED).toBe(false)
    expect(enabledLocale('ko', 'ko')).toBe('en')
  })

  it.each([
    '올해 이직해도 될까요?',
    '우리 둘 궁합 어때요? 결혼해도 괜찮을까요?',
    '2027년 연애운은?',
    'ㅋㅋ 이직?',
    '올해 庚金 운이 어때요',
    '네',
    '응',
    '이번 달 career 운 어때요?',
  ])('Hangul question %j → ko', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(KO)
    // fallback 과 무관 — 한글이면 늘 ko.
    expect(chatReplyLang(text, 'ko')).toEqual(KO)
  })

  it.each([
    'Should I change jobs this year?',
    'What about my love life in 2027?',
    'Is May a good month to sign a contract?',
    'Is 이직 good this year?',
    'I love 김치',
    'What does 甲子 mean?',
    'Should I update my résumé?',
    'Should I move to Los Angeles?',
    'Café tomorrow?',
    'ok',
    'thanks!',
    'gracias',
    'ㅋㅋㅋ',
    '2027?',
    '',
  ])('English or undecidable %j → fallback unchanged', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(EN)
    expect(chatReplyLang(text, 'ko')).toEqual({ lang: 'ko', mirrorUserLanguage: false })
  })

  it.each([
    '今年転職してもいいですか？',
    '我今年适合换工作吗？',
    'Стоит ли мне менять работу в этом году?',
    '¿Debo cambiar de trabajo este año?',
    'Hola, cómo estás?',
    "Bonjour, est-ce que je vais trouver l'amour cette année ?",
    'Wie sieht meine Liebe dieses Jahr aus?',
    'Vou conseguir um emprego novo este ano?',
    'Apakah tahun ini bagus untuk saya pindah kerja?',
    'Năm nay tôi có nên đổi việc không?',
    'Bu yıl iş değiştirmeli miyim?',
  ])('other language %j → EN prompt + reply in that language', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(MIRROR)
    expect(chatReplyLang(text, 'ko')).toEqual(MIRROR)
  })

  it.each([
    // 영어 차트 용어를 섞은 한국어 문장 — 글자 비율은 30% 밑이지만 낱말 절반 넘게 한글(조사 포함).
    '내 sun sign이 Taurus고 moon이 Scorpio인데 연애는?',
    'Saturn return이 언제야?',
    'MBTI랑 사주 중에 뭐가 더 맞아?',
    'Venus retrograde 때 고백해도 돼?',
  ])('Korean sentence with English chart terms %j → ko', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(KO)
  })

  // 영어 전용 화면의 용어(행성·별자리·사주 용어 영문 표기·카드 이름)를 그대로 쓴 짧은 한국어 질문.
  // 라틴 글자가 많아 글자 비율로는 한국어가 아니지만, 문장 틀(의문사·어미)이 한국어다.
  const KOREAN_WITH_UI_TERMS = [
    'Saturn return 언제?',
    'Saturn return 언제야?',
    'Mercury retrograde 언제 끝나?',
    'North Node 의미?',
    'Midheaven 뭐야',
    'Luck Pillar 언제 바뀌어?',
    'Day Master 뭐야?',
    'Venus retrograde 조심해야 돼?',
    'Jupiter transit 좋은 거야?',
    'Ten Gods 설명해줘',
    'Google 이직?',
    'Solar return 언제?',
    'Moon sign 뭐야?',
    'Rising sign 의미',
    'Seven Killings 뭐야?',
    'Big Three 알려줘',
    'Pluto square 무서워?',
    'Venus in Scorpio 연애 스타일?',
    'Mars return 언제?',
    'Eclipse season 조심?',
  ]

  it.each(KOREAN_WITH_UI_TERMS)('Korean question reusing English UI terms %j → ko', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(KO)
  })

  it.each([
    // 화면 용어 안의 전치사·관사(in · of · the · and)와 주제 명사는 영어 틀로 치지 않는다.
    'Venus in Scorpio 뭐야?',
    'Part of Fortune 뭐야?',
    'Ten of Cups 의미?',
    'The Tower 무슨 뜻이야?',
    'Career house 의미?',
    'Chart ruler 뭐야?',
    'Sun and Moon 궁합 어때?',
    'My Saturn return 언제야?',
    'Saturn return 왜?',
    '이번 달 Mercury retrograde?',
    'Saturn return 언제 ㅋㅋ',
    "'Saturn return'이 뭐야?",
    "그 사람이 '바빠'라고 했는데 무슨 뜻이야?",
  ])('more Korean-framed mixed questions %j → ko', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(KO)
  })

  const ENGLISH_QUOTING_KOREAN = [
    'What does 사주 mean?',
    'Is 이직 good this year?',
    'Explain 대운 and 세운 please',
    'Explain 대운 and 세운',
    'Explain 대운',
    'My 일간 is 갑목, what does 갑목 mean?',
    'How is my 2026 운세?',
    'Is 민준 the one for me?',
    'Thank you 선생님',
    'I love 김치',
    'Compare 사주 vs astrology',
    'Translate 사랑해',
    // 따옴표로 인용한 한국어 — 인용 밖 문장으로 본다.
    "My bf texted me '오늘 바빠서 연락 못해' what does this mean for us?",
    "He said '오늘 바빠서 연락 못해'",
    'My bf said “오늘은 못 만나” — is he losing interest?',
    "Translate '사랑해' please",
  ]

  it.each(ENGLISH_QUOTING_KOREAN)('English sentence quoting Korean %j → fallback', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(EN)
  })

  it('a Spanish sentence quoting a Korean term still mirrors the user language', () => {
    expect(chatReplyLang('¿Qué significa 사주?', 'en')).toEqual(MIRROR)
  })

  describe('Hangul-containing message judged English → the latest decidable earlier message breaks the tie', () => {
    const KO_Q = '올해 이직해도 될까요?'
    const EN_Q = 'Should I change jobs this year?'
    const JA_Q = '今年転職してもいいですか？'

    it.each(ENGLISH_QUOTING_KOREAN)('%j inside a Korean chat stays Korean', (text) => {
      expect(chatReplyLang(text, 'en', [KO_Q])).toEqual(KO)
      // 바로 앞이 영어면 영어 — 가장 최근의 판단 가능한 메시지가 정한다.
      expect(chatReplyLang(text, 'en', [KO_Q, EN_Q])).toEqual(EN)
      // 앞도 한글 섞인 영어면 더 앞을 본다.
      expect(chatReplyLang(text, 'en', [KO_Q, 'Is 이직 good this year?', 'ㅠㅠ'])).toEqual(KO)
      // 앞이 다른 언어면 영어(한글 섞인 메시지는 그 언어도 아니다).
      expect(chatReplyLang(text, 'en', [JA_Q])).toEqual(EN)
    })

    it('a message with no Hangul never borrows Korean from history', () => {
      expect(chatReplyLang(EN_Q, 'en', [KO_Q])).toEqual(EN)
      expect(chatReplyLang('Thanks', 'en', [KO_Q])).toEqual(EN)
    })

    it('mid-conversation: KO question → assistant → mixed follow-up keeps Korean', () => {
      for (const text of KOREAN_WITH_UI_TERMS) {
        expect(chatReplyLang(text, 'en', [KO_Q])).toEqual(KO)
        // 영어 대화 중에도 한국어 틀 질문이면 한국어 — 마지막 메시지가 정한다.
        expect(chatReplyLang(text, 'en', [EN_Q])).toEqual(KO)
      }
    })
  })

  describe('undecidable latest message → look back at earlier user messages', () => {
    const KO_Q = '올해 이직해도 될까요?'
    const EN_Q = 'Should I change jobs this year?'
    const JA_Q = '今年転職してもいいですか？'

    it.each(['ㅠㅠ', 'ㅇㅇ', '??', '1', '🙏', 'ok', 'yes', 'lol', 'hola'])(
      '%j in a Korean chat stays Korean',
      (text) => {
        expect(chatReplyLang(text, 'en', [KO_Q])).toEqual(KO)
        // 가장 최근의 판단 가능한 메시지가 정한다.
        expect(chatReplyLang(text, 'en', [KO_Q, EN_Q])).toEqual(EN)
        expect(chatReplyLang(text, 'en', [EN_Q, KO_Q])).toEqual(KO)
        expect(chatReplyLang(text, 'en', [KO_Q, JA_Q])).toEqual(MIRROR)
        // 판단 불가 메시지는 건너뛴다.
        expect(chatReplyLang(text, 'en', [KO_Q, 'ㅋㅋㅋ', '??'])).toEqual(KO)
      }
    )

    it('a decidable latest message always wins over history', () => {
      expect(chatReplyLang(EN_Q, 'en', [KO_Q, KO_Q])).toEqual(EN)
      expect(chatReplyLang(KO_Q, 'en', [EN_Q, EN_Q])).toEqual(KO)
      expect(chatReplyLang('thanks!', 'en', [KO_Q])).toEqual(EN)
    })

    it('nothing decidable anywhere → fallback; non-strings in history are skipped', () => {
      expect(chatReplyLang('ㅠㅠ', 'en', [])).toEqual(EN)
      expect(chatReplyLang('??', 'en', ['ㅋㅋ', undefined, null, 42])).toEqual(EN)
      expect(chatReplyLang('??', 'en', [KO_Q, undefined])).toEqual(KO)
    })
  })

  it('non-string input falls back', () => {
    for (const raw of [undefined, null, 42, { content: '안녕하세요' }]) {
      expect(chatReplyLang(raw, 'en')).toEqual(EN)
    }
    expect(chatReplyLang(undefined)).toEqual(EN)
  })
})
