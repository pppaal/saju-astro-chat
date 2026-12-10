// src/lib/social/publish/tags.ts
//
// 발행 시점 태그 규칙 — 저장된 초안(예전 프롬프트로 만든 것 포함)도 게시 직전에 같은
// 규칙을 탄다. 생성 단계(generateDrafts·draftJudge)가 같은 규칙을 지키지만, 이미 Redis 에
// 들어간 초안은 다시 만들지 않으므로 여기가 마지막 관문이다. 순수 함수(서버·테스트 공용).
//
//  · Instagram: 게시물당 해시태그 5개 상한(2025-12 부터). 대소문자 무시 중복 제거, 타로
//    초안은 #koreanastrology 를, 모든 초안은 앵커에서 빠진 태그(#zodiaccompatibility)를
//    뺀 뒤, 5개를 넘으면 브랜드 → 소재(#yearofthe…·별자리·타로 카드) → 카테고리 앵커 →
//    나머지 순으로 고른다. 고른 태그는 원래 순서대로 낸다.
//  · Threads: 모델이 고른 태그를 쓰지 않는다 — 실제 커뮤니티가 있는 카테고리별 고정
//    토픽만 단다('koreanastrology'·'saju' 토픽은 사람이 없다).

import type { SocialCategory } from '../types'

/** Instagram 게시물당 해시태그 상한. */
export const IG_MAX_HASHTAGS = 5

// 브랜드 태그 — draftJudge.BRAND_TAG 와 같은 값(그쪽은 LLM 모듈을 끌고 와서 여기선 상수만).
const BRAND_TAG_KEY = 'koreanastrology'

/**
 * 카테고리별 IG 태그 앵커(영어) — *실제로 검색량 있는 기존 태그*만. 생성 프롬프트의 태그
 * 힌트(generateDrafts.tagAnchorsEn)와 발행 시점 태그 선택이 같은 표를 쓴다.
 */
export const IG_CATEGORY_TAGS_EN: Record<SocialCategory, readonly string[]> = {
  tarot: ['#tarot', '#dailytarot', '#tarotreading', '#tarotcards'],
  saju: ['#koreanastrology', '#saju', '#astrology', '#dailyhoroscope'],
  astrology: ['#astrology', '#horoscope', '#zodiacsigns', '#dailyhoroscope'],
  compatibility: ['#astrologycompatibility', '#relationships', '#koreanastrology'],
  calendar: ['#astrology', '#dailyhoroscope', '#horoscope', '#koreanastrology'],
  zodiac: ['#chinesezodiac', '#koreanastrology', '#saju'],
}

// 앵커에서 뺀 태그 — 예전 초안에 남아 있어도 내보내지 않는다(띠궁합 주제와 섞이는 태그).
const RETIRED_TAG_KEYS: ReadonlySet<string> = new Set(['zodiaccompatibility'])

const SIGN_KEYS: ReadonlySet<string> = new Set([
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
])
const TAROT_MINOR_RE =
  /^(?:ace|two|three|four|five|six|seven|eight|nine|ten|page|knight|queen|king)of(?:cups|wands|swords|pentacles)$/
const TAROT_MAJOR_KEYS: ReadonlySet<string> = new Set([
  'thefool',
  'themagician',
  'thehighpriestess',
  'highpriestess',
  'theempress',
  'theemperor',
  'thehierophant',
  'thelovers',
  'thechariot',
  'thehermit',
  'wheeloffortune',
  'thehangedman',
  'hangedman',
  'temperance',
  'thedevil',
  'thetower',
  'thestar',
  'themoon',
  'thesun',
  'judgement',
  'theworld',
])

/** 소재 태그 — 그 게시물만의 주제(띠 해·별자리·타로 카드). 카테고리 태그보다 먼저 남긴다. */
function isSubjectTagKey(key: string): boolean {
  return (
    /^yearofthe[a-z]+$/.test(key) ||
    SIGN_KEYS.has(key) ||
    TAROT_MINOR_RE.test(key) ||
    TAROT_MAJOR_KEYS.has(key)
  )
}

function tagKey(tag: string): string {
  return tag.replace(/^#+/, '').trim().toLowerCase()
}

/**
 * 게시할 IG 해시태그 — 대소문자 무시 중복 제거, 타로면 #koreanastrology 제외, 앵커에서 뺀
 * 태그 제외. 5개를 넘으면 브랜드 → 소재 → 카테고리 앵커 → 나머지 순(같은 순위는 앞에 온 것)
 * 으로 5개를 고르고, 원래 순서대로 돌려준다.
 */
export function instagramPublishHashtags(
  tags: readonly string[] | undefined,
  category: SocialCategory
): string[] {
  const seen = new Set<string>()
  const kept: Array<{ tag: string; key: string }> = []
  for (const raw of tags ?? []) {
    if (typeof raw !== 'string') continue
    const tag = raw.trim()
    const key = tagKey(tag)
    if (!key) continue
    if (category === 'tarot' && key === BRAND_TAG_KEY) continue
    if (RETIRED_TAG_KEYS.has(key)) continue
    if (seen.has(key)) continue
    seen.add(key)
    kept.push({ tag, key })
  }
  if (kept.length <= IG_MAX_HASHTAGS) return kept.map((t) => t.tag)

  const anchors = new Set(IG_CATEGORY_TAGS_EN[category].map(tagKey))
  const rank = (key: string): number => {
    if (key === BRAND_TAG_KEY) return 0
    if (isSubjectTagKey(key)) return 1
    if (anchors.has(key)) return 2
    return 3
  }
  return kept
    .map((t, i) => ({ ...t, i, r: rank(t.key) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, IG_MAX_HASHTAGS)
    .sort((a, b) => a.i - b.i)
    .map((t) => t.tag)
}

/** Threads 토픽(카테고리별 고정) — 모델 태그 대신 이것만 topic_tag 로 보낸다. */
export const THREADS_TOPIC_BY_CATEGORY: Record<SocialCategory, string> = {
  tarot: 'Tarot',
  saju: 'Astrology',
  astrology: 'Astrology',
  calendar: 'Astrology',
  zodiac: 'Chinese Zodiac',
  compatibility: 'Relationships',
}

/** Threads topic_tag — 카테고리별 고정 토픽. */
export function threadsTopicTag(category: SocialCategory): string {
  return THREADS_TOPIC_BY_CATEGORY[category]
}
