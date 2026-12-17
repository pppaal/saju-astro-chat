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

  it.each([
    // 영어 문장에 한글 용어 몇 개 — 낱말 절반 밑이라 영어 그대로.
    'What does 사주 mean?',
    'Explain 대운 and 세운 please',
    'My 일간 is 갑목, what does 갑목 mean?',
    'How is my 2026 운세?',
  ])('English sentence quoting Korean terms %j → fallback', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(EN)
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
