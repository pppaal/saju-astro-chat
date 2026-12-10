// src/lib/social/publish/tags.ts
//
// 발행 시점 태그 규칙 — 저장된 초안(예전 프롬프트로 만든 것 포함)도 게시 직전에 같은
// 규칙을 탄다. 생성 단계(generateDrafts·draftJudge)가 같은 규칙을 지키지만, 이미 Redis 에
// 들어간 초안은 다시 만들지 않으므로 여기가 마지막 관문이다. 순수 함수(서버·테스트 공용).
//
//  · Instagram: 게시물당 해시태그 5개 상한(2025-12 부터). 순서 유지, 대소문자 무시 중복
//    제거, 타로 초안은 #koreanastrology 를 뺀 뒤(자르기 전에) 앞 5개만.
//  · Threads: 모델이 고른 태그를 쓰지 않는다 — 실제 커뮤니티가 있는 카테고리별 고정
//    토픽만 단다('koreanastrology'·'saju' 토픽은 사람이 없다).

import type { SocialCategory } from '../types'

/** Instagram 게시물당 해시태그 상한. */
export const IG_MAX_HASHTAGS = 5

// 브랜드 태그 — draftJudge.BRAND_TAG 와 같은 값(그쪽은 LLM 모듈을 끌고 와서 여기선 상수만).
const BRAND_TAG_KEY = 'koreanastrology'

/** Threads 토픽(카테고리별 고정) — 모델 태그 대신 이것만 topic_tag 로 보낸다. */
export const THREADS_TOPIC_BY_CATEGORY: Record<SocialCategory, string> = {
  tarot: 'Tarot',
  saju: 'Astrology',
  astrology: 'Astrology',
  calendar: 'Astrology',
  zodiac: 'Chinese Zodiac',
  compatibility: 'Relationships',
}

function tagKey(tag: string): string {
  return tag.replace(/^#+/, '').trim().toLowerCase()
}

/**
 * 게시할 IG 해시태그 — 순서 유지, 대소문자 무시 중복 제거, 타로면 #koreanastrology 제외,
 * 그다음 앞 IG_MAX_HASHTAGS 개.
 */
export function instagramPublishHashtags(
  tags: readonly string[] | undefined,
  category: SocialCategory
): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags ?? []) {
    if (typeof raw !== 'string') continue
    const tag = raw.trim()
    const key = tagKey(tag)
    if (!key) continue
    if (category === 'tarot' && key === BRAND_TAG_KEY) continue
    if (seen.has(key)) continue
    seen.add(key)
    out.push(tag)
  }
  return out.slice(0, IG_MAX_HASHTAGS)
}

/** Threads topic_tag — 카테고리별 고정 토픽. */
export function threadsTopicTag(category: SocialCategory): string {
  return THREADS_TOPIC_BY_CATEGORY[category]
}
