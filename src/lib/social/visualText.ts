// src/lib/social/visualText.ts
//
// 공개 비주얼 문구(캐러셀 장·릴스 비트·IG 스토리 프레임) 공통 검사 — 위반 코드 또는 null. 순수 모듈.
// 링크·@핸들·해시태그·이모지·한글/비영어·실존 브랜드·인물, 금지 목록(bannedHits), 안전 패턴
// (copySafetyHits — 공휴일이면 공휴일 당일 규칙까지), 하늘 사실 주장, 개인 예측. 예전엔 visuals.ts 안에
// 있었다(visuals 는 다시 내보낸다) — 스토리 발행(stories.ts)이 영상·LLM 모듈을 끌어오지 않고 같은 검사를
// 쓰도록 떼어 냈다.

import {
  PERSONAL_PREDICTION_RE,
  SKY_CLAIM_RE,
  URL_OR_DOMAIN_RE,
  bannedHits,
  copySafetyHits,
} from './publicTextRules'

// 실존 플랫폼·브랜드·인물 지칭 — 비주얼 문구엔 금지(그림 요청도 아님: 글만 쓴다).
const BRAND_OR_PERSON_RE =
  /\b(?:instagram|insta|tiktok|facebook|youtube|snapchat|twitter|netflix|spotify|starbucks|disney|nike|iphone|chatgpt|openai|co-star|costar|celebrit(?:y|ies)|influencers?|selfies?|(?:photo|picture|image)s? of)\b/i
const HANGUL_RE = /[ᄀ-ᇿ㄰-㆏가-힯]/
// 그림 이모지 + 이모지를 지워도 남는 보이지 않는 조각(ZWJ·변형 선택자·키캡·피부색·태그 문자) —
// 남으면 공개 프레임에 빈칸/깨진 글자로 그려진다. 키캡 이모지는 숫자 + FE0F + 20E3 라 앞 규칙만으론 못 잡는다.
const EMOJI_RE =
  /[\p{Extended_Pictographic}\u200d\ufe0e\ufe0f\u20e3\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]/u
const HANDLE_RE = /(^|[^\p{L}\p{N}_])@[\p{L}\p{N}_]/u
const HASHTAG_RE = /#[\p{L}\p{N}_]/u
/** 영어 위주인가 — 글자 중 라틴(ASCII) 비율 ≥ 80% (간지 한자 몇 자는 허용). */
function mostlyEnglish(s: string): boolean {
  const letters = s.match(/\p{L}/gu) ?? []
  if (letters.length === 0) return true
  const ascii = letters.filter((c) => /[A-Za-z]/.test(c)).length
  return ascii / letters.length >= 0.8
}

/** 비주얼 문구 검사 옵션 — onHoliday: 초안 날짜가 공휴일(holidayNameEn, 초안 검증과 같은 판정). */
export interface VisualTextOpts {
  onHoliday?: boolean
}

/**
 * 공개 비주얼 문구 공통 규칙 — 위반 코드(없으면 null). 숏폼 키트의 결정론 비트도 같은 규칙.
 * 공휴일 초안의 캐러셀 장·릴스 비트는 onHoliday 로 공휴일 당일 규칙도 건다.
 */
export function textProblem(s: string, opts: VisualTextOpts = {}): string | null {
  if (URL_OR_DOMAIN_RE.test(s)) return 'url'
  if (HANDLE_RE.test(s)) return 'handle'
  if (HASHTAG_RE.test(s)) return 'hashtag'
  if (EMOJI_RE.test(s)) return 'emoji'
  if (HANGUL_RE.test(s) || !mostlyEnglish(s)) return 'not_english'
  if (BRAND_OR_PERSON_RE.test(s)) return 'brand_or_person'
  // 한 칸의 글 — 이미지에선 한 줄로 접혀 그려진다(field: 그 꼴도 본다).
  const banned = bannedHits(s, { field: true })
  if (banned.length > 0) return `banned:${banned[0]}`
  const unsafe = copySafetyHits(s, { onHoliday: opts.onHoliday === true, field: true })
  if (unsafe.length > 0) return `unsafe:${unsafe[0]}`
  if (SKY_CLAIM_RE.test(s)) return 'sky_claim'
  if (PERSONAL_PREDICTION_RE.test(s)) return 'prediction'
  return null
}
