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

  it('non-string input falls back', () => {
    for (const raw of [undefined, null, 42, { content: '안녕하세요' }]) {
      expect(chatReplyLang(raw, 'en')).toEqual(EN)
    }
    expect(chatReplyLang(undefined)).toEqual(EN)
  })
})
