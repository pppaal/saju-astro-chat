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
  ORDINARY_EN,
  ORDINARY_KO,
  OTHERS_PASSED_AWAY,
  SELF_HARM_KEYWORDS,
} from './crisisPhrases'

/** Every character people type (or phones insert) for an apostrophe. iPhones default to U+2019. */
const APOSTROPHES =
  /['\u2018\u2019\u201a\u201b\u2032\u2035\u02b9\u02bb\u02bc\u02bd\u02c8\u00b4`\uff07\uff40\ua78c]/g
/** Other keys hit instead of the apostrophe: "don;t", "I,m", "can”t", and "don’ t" from autocorrect. */
const APOSTROPHE_SLIPS = /([a-z])[;:,"\u201c\u201d](?=(?:t|m|s|d|ve|re|ll)\b)/g
const SPLIT_CONTRACTIONS =
  /\b(i|it|that|what|there|he|she|we|they|you|don|can|won|isn|ain|aren|wasn|weren|didn|doesn|couldn|wouldn|shouldn|hadn|haven|hasn) (m|s|t|d|ve|ll|re)(?= (?!u i )|$)/g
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
      // A link or an @name ends the sentence before it. Two breaks, because the "I. Want. To. Die."
      // step below undoes one.
      .replace(/https?:\/\/|@/gi, ' . . ')
      // Before NFKD: compatibility forms turn ´ into a space plus an accent.
      .replace(APOSTROPHES, '')
      .normalize('NFKD')
      .replace(COMBINING_MARKS, '')
      .normalize('NFC')
      .toLowerCase()
      .replace(INVISIBLE, '')
      .replace(APOSTROPHE_SLIPS, '$1')
      .replace(/([a-z])([01345])(?=[a-z])/g, (_m, before: string, d: string) => before + LEET[d])
      .replace(/(^|\s)\$(?=[a-z])/g, '$1s')
      // Korean ".." is a pause, not a full stop: "이 사람이랑.. 끝내고 싶어요"
      .replace(/([가-힣] ?)\.{2,}/g, '$1 ')
      .replace(/[.,!?;:\n\r。、]+/g, ' . ')
      // Keep a star only inside a word: "k*ll".
      .replace(/\*+(?![a-z])|([^a-z*]|^)\*+/g, '$1 ')
      .replace(/[^a-z0-9가-힣\u1100-\u11ff.*]+/g, ' ')
      .replace(SPLIT_CONTRACTIONS, '$1$2')
      // "죽 고 싶 다" → "죽고싶다"
      .replace(/(^| )[가-힣](?: [가-힣](?![가-힣])){3,}/g, (m) => ' ' + m.replace(/ /g, ''))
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

const despace = (text: string) => text.replace(/\s+/g, '')

/** The first version of this check: a keyword, with or without its spaces. */
function hasKeyword(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase()
  const joined = despace(lower)
  return keywords.some((k) => lower.includes(k) || joined.includes(despace(k)))
}

const NORMALIZED_KEYWORDS = SELF_HARM_KEYWORDS.map(normalizeText)

const keepOrCut = (_match: string, keep?: string) => keep ?? ' | '

function hasCrisisPhrase(text: string): boolean {
  const normalized = normalizeText(text)
  if (!normalized) return false

  const rest = normalized
    .replace(OTHERS_PASSED_AWAY, (_m, who?: string) => (who ? who + ' 돌아가시' : '돌아가'))
    .replace(ORDINARY_EN, ' | ')
    .replace(ORDINARY_KO, keepOrCut)
  // No ordinary phrase found: the keywords decide on the raw text, exactly as they always did.
  if (
    rest === normalized
      ? hasKeyword(text, SELF_HARM_KEYWORDS)
      : hasKeyword(rest, NORMALIZED_KEYWORDS)
  ) {
    return true
  }

  // Sentence breaks still in ("cant go on ." differs from "cant go on a date").
  const sentences = rest
    .replace(HARMLESS_EN, ' | ')
    // Emoticon jamo (ㅠㅠ, ㅋㅋ) can sit anywhere inside a Korean phrase.
    .replace(/[\u1100-\u11ff]+/g, '')
    .replace(HARMLESS_KO, keepOrCut)
    .replace(/ {2,}/g, ' ')
  return (
    DIRECT_EN.test(sentences.replace(/ ?\./g, '')) ||
    DIRECT_EN_SENTENCE.test(sentences) ||
    DIRECT_KO_SPACED.test(sentences) ||
    // Korean is freely typed with or without spaces: 죽고싶어 / 죽고 싶어.
    DIRECT_KO.test(sentences.replace(/[ .]/g, ''))
  )
}

/**
 * True if the text shows self-harm / suicidal intent (KO or EN).
 *
 * 1. The keyword list. Whatever it catches stays caught, apart from a short list of exact ordinary
 *    phrases ("5 kms", "혼자 살까"). Nothing below can take a hit away again.
 * 2. Direct phrases the list does not know, on text cleaned of phone typing (curly apostrophes,
 *    missing spaces, emoji), with ordinary look-alikes cut out first.
 *
 * Tired but unclear sentences ("I can't do this anymore") are not here on purpose: most of them
 * are about a job or a partner, and this check replaces the whole answer.
 */
export function isSelfHarm(text: string): boolean {
  const message = text || ''
  if (hasCrisisPhrase(message)) return true
  // A line break or "..." can end a sentence or fall in the middle of one ("I want to... die"),
  // so read it both ways.
  const joined = message.replace(/[\r\n\u2026]+|\.{2,}/g, ' ')
  return joined !== message && hasCrisisPhrase(joined)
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
