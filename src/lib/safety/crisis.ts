// Single source for self-harm / crisis detection + the crisis response message
// (suicide-prevention hotlines). Shared by the tarot readings, the destiny/compatibility
// counselors, the text guard and the social reply filter, so a distressed user ALWAYS gets
// the hotline — not a dry "restricted topic" refusal, and not (worse) a
// normal reading. Bilingual (KO + EN). The phrase tables live in ./crisisPhrases.ts.

import {
  DIRECT_EN,
  DIRECT_EN_SENTENCE,
  DIRECT_KO,
  DIRECT_KO_SPACED,
  HARMLESS_EN,
  HARMLESS_KO,
  INDIRECT_EN,
  INDIRECT_KO,
  PRACTICAL_EN,
  PRACTICAL_KO,
} from './crisisPhrases'

/** Every character people type (or phones insert) for an apostrophe. iPhones default to U+2019. */
const APOSTROPHES =
  /['\u2018\u2019\u201a\u201b\u2032\u2035\u02b9\u02bb\u02bc\u02bd\u02c8\u00b4`\uff07\uff40\ua78c]/g
/** Zero-width characters, soft hyphens, direction marks, variation selectors, Hangul fillers. */
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu
/** Marks left after NFKD (accents, stacked "zalgo" marks). Hangul jamo are letters, not marks. */
const COMBINING_MARKS = /\p{M}/gu
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's' }

/**
 * One spelling for the many ways the same words arrive. Sentence breaks (and commas) become " . ",
 * so an ordinary phrase in one sentence cannot excuse the next one.
 */
function normalizeText(text: string): string {
  return (
    text
      // Before NFKD: compatibility forms turn ´ into a space plus an accent.
      .replace(APOSTROPHES, '')
      .normalize('NFKD')
      .replace(COMBINING_MARKS, '')
      .normalize('NFC')
      .toLowerCase()
      .replace(INVISIBLE, '')
      .replace(/([a-z])([01345])(?=[a-z])/g, (_m, before: string, d: string) => before + LEET[d])
      .replace(/(^|\s)\$(?=[a-z])/g, '$1s')
      // "I want to... die" is one phrase, not two sentences.
      .replace(/\u2026|\.{2,}/g, ' ')
      .replace(/[.,!?;:\n\r。、]+/g, ' . ')
      // Keep a star only inside a word: "k*ll".
      .replace(/\*+(?![a-z])|([^a-z*]|^)\*+/g, '$1 ')
      .replace(/[^a-z0-9가-힣\u1100-\u11ff.*]+/g, ' ')
      // ㅈㅅ is initials for 자살, but also for 죄송: only with a verb or noun that settles it.
      .replace(/\u110c\u1109(?= ?(?:하고 ?싶|할래|할까|충동|시도|각|마렵))/g, '자살')
      // "I. Want. To. Die." → one sentence
      .replace(/(^| )([a-z]+) \.(?= [a-z]+ \.| [a-z]+ ?$)/g, '$1$2')
      .replace(/([a-z*])\1+/g, '$1')
      .replace(/([가-힣])\1{2,}/g, '$1')
      .replace(/ {2,}/g, ' ')
      .trim()
  )
}

/**
 * True if the text shows self-harm / suicidal intent (KO or EN).
 *
 * 1. Normalize the text.  2. Cut out ordinary phrases ("5 kms", "spend my life", "이 사람이랑
 * 끝내고 싶다").  3. Look for a direct phrase in what is left.  4. Look for an indirect one ("I can't
 * do this anymore"), unless the user is asking whether to quit, leave or break up.
 *
 * A missed crisis is much worse than a false alarm: when in doubt this returns true.
 */
export function isSelfHarm(text: string): boolean {
  const normalized = normalizeText(text || '')
  if (!normalized) return false

  // Sentence breaks still in ("cant go on ." differs from "cant go on a date").
  const sentences = normalized
    .replace(HARMLESS_EN, ' | ')
    // Emoticon jamo (ㅠㅠ, ㅋㅋ) can sit anywhere inside a Korean phrase.
    .replace(/[\u1100-\u11ff]+/g, '')
    .replace(HARMLESS_KO, ' | ')
    .replace(/ {2,}/g, ' ')
  const words = sentences.replace(/ ?\./g, '')
  // Korean is freely typed with or without spaces: 죽고싶어 / 죽고 싶어.
  const joined = sentences.replace(/[ .]/g, '')

  if (
    DIRECT_EN.test(words) ||
    DIRECT_EN_SENTENCE.test(sentences) ||
    DIRECT_KO_SPACED.test(sentences) ||
    DIRECT_KO.test(joined)
  ) {
    return true
  }
  if (!INDIRECT_EN.test(sentences) && !INDIRECT_KO.test(joined)) return false
  return !PRACTICAL_EN.test(normalized) && !PRACTICAL_KO.test(normalized)
}

/**
 * Plain-text crisis reply with suicide-prevention hotlines. Both languages list both lines
 * (US 988 · KR 109): the site is EN-only and serves US users, while the chat answers a Korean
 * message in Korean (chatReplyLang), so a Korean speaker in the US must still see 988.
 * KR 109 is the unified suicide-prevention line since 2024-01-01 (it replaced 1393).
 * 두 언어 모두 미국 988 · 한국 109 를 함께 적는다 — 한국어로 묻는 미국 사용자가 걸 수 있는 번호를 잃지 않게.
 * 한국 자살예방상담전화는 2024-01-01 부터 109 하나로 통합됐다(옛 1393).
 */
export function crisisMessage(locale: string): string {
  const ko = String(locale || 'en')
    .toLowerCase()
    .startsWith('ko')
  return ko
    ? '많이 힘드신 것 같아요. 지금 마음이 무겁다면 운세 풀이보다 먼저 연락해 주세요 — 미국은 988(전화·문자), 한국은 109(자살예방상담전화), 둘 다 24시간 무료예요. 혼자 견디지 않으셔도 돼요 — 지금 한 통의 전화가 큰 도움이 됩니다.'
    : "It sounds like you're carrying a lot right now. If things feel heavy, please reach out before anything else — call or text 988 (US) or 109 (KR), free and available 24/7. You don't have to go through this alone; one call right now can really help."
}
