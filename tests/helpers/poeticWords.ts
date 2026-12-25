/**
 * 상담사가 쓰지 않기로 한 말의 갈래 — 프롬프트와 자료의 라벨이 이 말을 가르치지 않는지 보는 테스트들이 쓴다.
 *
 * 왜: 모델은 읽은 말을 따라 한다. 표 머리가 "오는 기운"이면 답도 "금의 기운이 들어와요"가 됐고, "조금은
 * 시처럼"이라는 한 줄은 답 전체를 "결이 짙은 해예요"로 만들었다. 답을 거르는 데 쓰는 목록이 아니다 —
 * 프롬프트는 한 줄로만 말하고(src/lib/prompts/counselorRules.ts 의 NO_POETRY), 이 목록은 우리 글만 본다.
 */
import type { LabelLang } from './engineLabels'

export const POETIC_WORDS: Record<LabelLang, RegExp> = {
  ko: new RegExp(
    [
      // '결과', '연결', '결합'은 걸리지 않게 낱말의 앞과 뒤를 함께 본다.
      '(?<![가-힣])결(?:이(?!혼)|은|을|의(?!뢰)|도|로|풀이)',
      '하늘',
      // '구별이', '성별은'은 아니고, '별자리'도 아니다.
      '(?<![가-힣])별(?:은|이|들)',
      '기운|흐름|흐르|흘러|에너지|물결|스며들|짙[은어고다]|데워|식혀|켜지|켜져|켜질',
      '(?:문|길)[이을] 열',
      '숨이 트|받쳐|도드라|한 박자|태양 같|빗물 같|밭흙|부드러운 흙|쇠와 물|불과 흙|불이 강|물이 들어오|금이 이어',
      '힘이 (?:들어|붙)|손을 잡아|직장 쪽|건드려|긁히|마음이 확|자리가 흔들|무르익|바람이 불|빛나|뿌리|꽃|시처럼',
    ].join('|')
  ),
  en: new RegExp(
    `\\b(?:${[
      'sky|skies|(?:the|your) stars|universe|cosmic|energ(?:y|ies)|vibes?|flow(?:s|ed|ing)?|tides?|waves?',
      // 'current transit', 'current 10-year cycle' 은 지금이라는 뜻이다.
      '(?:a|the|under)current(?= (?:of|that|runs|between))|currents',
      'seasons? of|(?:new|next|this) chapter|forge[sd]?|rivers?|soil|bloom(?:s|ing)?|rooted|sparks?',
      // '칼날 별'(양인)의 이름 Blade Edge 는 이름이라 둔다.
      'blade(?! edge)',
      'asks (?:you to|more of)|what (?:it|each) asks|invites you|calls you to|opens (?:a|the) door|opens up',
      'softens?|holds space|carries you|lights? up|glow(?:s|ing)?|weather|simmer(?:s|ing)?|slow-simmer',
      'steeped in|in the mood of|tone and gifts|leans into|unfolds?|shifts beneath|poetic',
    ].join('|')})\\b`,
    'i'
  ),
}

/** 걸린 자리의 앞뒤 글, 없으면 null. */
export function poeticHit(text: string, lang: LabelLang): string | null {
  const m = text.match(POETIC_WORDS[lang])
  return m ? text.slice(Math.max(0, m.index! - 50), m.index! + 50) : null
}
