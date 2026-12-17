// src/lib/social/publish/input.ts
//
// 어댑터 입력 조립(순수) — 실제 발행(publish/index.ts)과 에이전트 게시 확인 카드의 미리보기
// (agent/cards.ts)가 같은 함수를 쓴다. 카드에서 어드민이 승인하는 글·태그·토픽·이미지가 곧
// 나가는 것과 같아야 하기 때문이다. 어댑터·락·Redis 기록은 여기 없다.

import { siteBaseUrl } from '@/lib/tarot/shareLink'
import {
  allAnimalsPost,
  inkParamsOf,
  publishableCardImage,
  socialReelCoverUrl,
  withTone,
} from '../cardImageUrl'
import {
  draftCategory,
  type SocialPlatform,
  type SocialPostDraft,
  type SocialVariant,
} from '../types'
import { instagramPublishHashtags, threadsTopicTag } from './tags'
import type { PublishInput } from './types'

/** 카드 이미지(상대경로)를 절대 URL 로 — IG/Threads 이미지 게시용. */
function absoluteImageUrl(cardImage: string | undefined): string | undefined {
  if (!cardImage) return undefined
  if (/^https?:\/\//.test(cardImage)) return cardImage
  return `${siteBaseUrl()}${cardImage.startsWith('/') ? '' : '/'}${cardImage}`
}

/** 캐러셀 슬라이드 URL(2~10장) → 절대 URL(그날 종이 tone 을 얹어). 범위 밖이면 캐러셀 아님. */
function carouselImageUrls(draft: SocialPostDraft): string[] | undefined {
  const raw = draft.slideImageUrls
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 10) return undefined
  const urls = raw
    .map((u) => absoluteImageUrl(withTone(u, draft.tone)))
    .filter((u): u is string => Boolean(u))
  return urls.length === raw.length ? urls : undefined
}

/**
 * 릴스 커버(s=cover JPEG) — 프로필 그리드에 보이는 타일. 후크 + 단일 카드와 같은 그림·종이.
 * 카드 URL 이 우리 라우트가 아니면(외부 이미지) 그림 키 없이 카테고리 기본 그림.
 */
function reelCoverUrl(draft: SocialPostDraft, card: string | undefined): string | undefined {
  const hook = (draft.hook ?? '').trim()
  if (!hook) return undefined
  const ink = inkParamsOf(card)
  return absoluteImageUrl(
    socialReelCoverUrl({
      category: draftCategory(draft),
      hook,
      title: draft.cardName ?? '',
      ink: {
        ...(ink.art ? { art: ink.art } : {}),
        ...(draft.tone ? { tone: draft.tone } : {}),
        ...(ink.dateLabel ? { dateLabel: ink.dateLabel } : {}),
        ...(allAnimalsPost(draft) ? { animals: 'all' as const } : {}),
      },
    })
  )
}

/**
 * 발행에 실을 단일 카드 이미지(저장된 그대로의 상대/절대 경로) — JPEG(fmt=jpg), 타로 아트는
 * 브랜디드 카드로 교체(cardImageUrl.publishableCardImage). 미리보기는 이 경로를 그대로 쓴다.
 */
export function publishCardImage(draft: SocialPostDraft): string | undefined {
  return publishableCardImage({
    cardImage: draft.cardImage,
    cardName: draft.cardName ?? '',
    hook: draft.hook ?? '',
    isReversed: draft.isReversed,
    tone: draft.tone,
  })
}

/**
 * 어댑터 입력 조립 — 저장된 초안(예전 프롬프트로 만든 것 포함)도 여기서 발행 규칙을 탄다:
 * IG 해시태그 ≤ 5(타로는 #koreanastrology 제외), Threads 는 모델 태그 대신 카테고리 고정
 * 토픽, 카드 이미지는 JPEG(fmt=jpg)·타로 아트는 브랜디드 카드로 교체(cardImageUrl.ts).
 */
export function buildPublishInput(
  draft: SocialPostDraft,
  variant: SocialVariant,
  platform: SocialPlatform
): PublishInput {
  const category = draftCategory(draft)
  const hashtags =
    platform === 'instagram'
      ? instagramPublishHashtags(variant.hashtags, category)
      : platform === 'threads'
        ? []
        : variant.hashtags
  const card = publishCardImage(draft)
  const input: PublishInput = {
    caption: variant.caption,
    hashtags,
    imageUrl: absoluteImageUrl(card),
    videoUrl: draft.videoUrl,
    script: variant.script,
  }
  if (platform === 'threads') input.topicTag = threadsTopicTag(category)
  // 캐러셀은 IG 전용(Threads 는 이번 달 단일 이미지/텍스트 유지).
  if (platform === 'instagram') {
    const slides = carouselImageUrls(draft)
    if (slides) input.carouselImageUrls = slides
    // 릴스 커버 — 그리드 타일이 영상 첫 프레임이 아니라 ink 카드가 되게(cover_url).
    if (draft.videoUrl) {
      const cover = reelCoverUrl(draft, card)
      if (cover) input.coverUrl = cover
    }
  }
  return input
}
