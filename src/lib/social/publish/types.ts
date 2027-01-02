// src/lib/social/publish/types.ts
//
// 소셜 발행 어댑터 계약 — 플랫폼별 실제 게시. 전부 env 게이트(키 없으면
// isConfigured()=false → 발행 스킵, 수동 게시 폴백). 서버 전용.

import type { SocialPlatform } from '../types'

export interface PublishInput {
  caption: string
  hashtags: string[]
  /** 절대 이미지 URL(Instagram 필수). 카드 이미지에서 만든다. */
  imageUrl?: string
  /** 릴스 MP4 공개 URL — 있으면 IG 는 이미지 대신 REELS 로 발행. */
  videoUrl?: string
  /** 릴스 커버 절대 JPEG URL(카드 라우트 s=cover, 1080x1920) — IG REELS 컨테이너의 cover_url. */
  coverUrl?: string
  /** Shorts 대본(YouTube — 자동발행 미지원). */
  script?: string
  /**
   * 캐러셀 슬라이드 절대 JPEG URL(2~10장, 전부 1080x1350). 있고 videoUrl 이 없으면
   * Instagram 은 CAROUSEL 로 발행한다(실패 시 같은 호출에서 단일 이미지로 폴백).
   * Threads 는 만화(toon)만 이 값을 받는다 — 그때는 imageUrl 이 없어 폴백도 없다(반쪽 만화 금지).
   */
  carouselImageUrls?: string[]
  /**
   * Threads 토픽(topic_tag) — 발행 오케스트레이터가 카테고리별 고정 토픽을 넣는다
   * (publish/tags.ts). 없으면 Threads 어댑터는 hashtags[0] 을 쓴다(예전 호출부 호환).
   */
  topicTag?: string
  /** Words for people who cannot see the picture, one for each picture in order. Refused: posted without them. */
  altTexts?: string[]
  /**
   * 마지막 게시 요청 직전에 한 번 부른다 — 오케스트레이터가 "게시 중" 표시를 남긴다. false 면 표시를
   * 남기지 못한 것이라 게시 요청을 보내지 않는다(답을 못 듣고 끝나면 두 번 올릴 수 있으므로).
   */
  beforePublish?: () => Promise<boolean>
  /** 만화 — 오너가 어드민에서 본 글 그대로 올린다(본문 주소를 지우는 백스톱을 거치지 않는다). */
  verbatim?: boolean
}

/** 실제로 게시된 미디어 종류. */
export type PublishedMediaKind = 'text' | 'image' | 'carousel' | 'reel'

export interface PublishResult {
  ok: boolean
  platform: SocialPlatform
  /** 성공 시 게시물 URL. */
  url?: string
  /** 성공 시 외부 게시물 ID. */
  externalId?: string
  /** 실패 사유(사람이 읽을 수 있게). */
  error?: string
  /**
   * 발행을 건너뛴 이유 — 미설정/미지원/이미 발행(기록·마커)/다른 실행이 같은
   * 초안×플랫폼을 발행 중(락). draft_changed·draft_skipped 는 확인 카드처럼 "본 그대로"를
   * 요구한 발행(expectUpdatedAt)에서 락 안의 최신 초안이 달라졌거나 건너뛴 초안일 때.
   */
  skipped?:
    | 'not_configured'
    | 'unsupported'
    | 'already_published'
    | 'locked'
    | 'draft_changed'
    | 'draft_skipped'
  /** 성공 시 실제로 게시된 미디어 종류. */
  mediaKind?: PublishedMediaKind
  /**
   * 실패했지만 게시 여부가 불명(게시 단계 5xx·네트워크 예외) — 자동 재시도 금지
   * (variant.publishUncertain 으로 기록돼 자동 발행이 다시 고르지 않는다).
   */
  uncertain?: boolean
}

export interface PublishAdapter {
  platform: SocialPlatform
  /** 이 플랫폼 자동발행이 켜져 있는지(키 설정 여부). */
  isConfigured(): boolean
  publish(input: PublishInput): Promise<PublishResult>
}

/** Meta 요청 하나를 기다리는 상한 — 넘으면 끊긴 것으로 본다(크론 300초를 요청 하나가 다 쓰지 않게). */
export const META_TIMEOUT_MS = 30_000
/** beforePublish 가 false 일 때의 실패 사유. */
export const NO_MARK = 'publish_mark_not_saved'

// Threads 게시글 문자 상한(공식 500). 안전 여백으로 480 을 실사용 상한으로.
export const THREADS_MAX_CHARS = 500
export const THREADS_SAFE_CHARS = 480
// 쓰레드는 해시태그 도배가 스팸처럼 보인다(인스타 문법). 태그는 최대 1개만
// 남긴다 — 인스타는 발행 시점에 3~5개로 정리된 태그(publish/tags.ts)를 composeText 가
// 그대로 붙이므로 영향 없음.
const THREADS_MAX_HASHTAGS = 1

// 본문에 남은 URL·도메인을 제거한다(백스톱 — Threads·Instagram 공통). 본문 외부
// 링크는 도달을 누르고(IG 는 클릭도 안 됨) 프롬프트에서 이미 금지하지만, 모델이
// 넣는 날을 대비해 출력단에서 지운다. http(s)·www. 링크와 맨 도메인(예: name.com,
// 이메일 포함)을 지우고, 앞에 붙은 유도 화살표/이모지(👉 ➡️ 🔗)와 "링크:/link:"
// 라벨까지 정리. 도메인 TLD 목록은 초안 검증기(draftJudge)와 같다.
const URL_OR_DOMAIN_RE =
  /\s*(?:👉|➡️|▶️|🔗|link:|링크:)?\s*(?:https?:\/\/\S+|www\.\S+|\b(?:[a-z0-9._%+-]+@)?(?:[a-z0-9-]+\.)+(?:com|net|org|io|app|co)\b(?:\/\S*)?)/gi

function stripUrls(text: string): string {
  return text
    .replace(URL_OR_DOMAIN_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 캡션 + 해시태그를 한 덩어리 텍스트로. (Instagram 용 — 태그 그대로 유지, 본문 URL 은 제거) */
export function composeText(input: PublishInput): string {
  const tags = input.hashtags.length ? `\n\n${input.hashtags.join(' ')}` : ''
  return `${input.verbatim ? input.caption : stripUrls(input.caption)}${tags}`.trim()
}

/**
 * Threads 안전 조립 — 쓰레드 규범에 맞춰 (0) 본문 URL 제거 + 해시태그 1개 제한,
 * 그다음 500자 상한에 맞춰 (1) 해시태그를 버리고 (2) 캡션을 문장/공백 경계에서
 * 자르고 '…' 를 붙인다. 프롬프트가 이미 짧게·링크 없이 쓰도록 지시하지만 백스톱.
 */
export function composeTextForThreads(input: PublishInput): {
  text: string
  trimmed: boolean
} {
  // 쓰레드 정규화: 본문 URL 제거 + 해시태그 1개로 제한.
  const caption = input.verbatim ? input.caption.trim() : stripUrls(input.caption.trim())
  const hashtags = input.hashtags.slice(0, THREADS_MAX_HASHTAGS)
  const sanitized = caption !== input.caption.trim() || hashtags.length < input.hashtags.length

  const compose = (tags: string[]): string => {
    const t = tags.length ? `\n\n${tags.join(' ')}` : ''
    return `${caption}${t}`.trim()
  }

  const full = compose(hashtags)
  if ([...full].length <= THREADS_SAFE_CHARS) return { text: full, trimmed: sanitized }

  // 1) 해시태그를 뒤에서부터 줄여가며 상한 이하가 되는 최대 집합을 찾는다.
  for (let n = hashtags.length; n >= 0; n--) {
    const candidate = compose(hashtags.slice(0, n))
    if ([...candidate].length <= THREADS_SAFE_CHARS) return { text: candidate, trimmed: true }
  }

  // 2) 해시태그를 다 빼도 캡션 자체가 길면 — 경계에서 자르고 말줄임.
  const chars = [...caption]
  const budget = THREADS_SAFE_CHARS - 1 // '…' 자리
  let cut = chars.slice(0, budget).join('')
  const lastBreak = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '), cut.lastIndexOf(' '))
  if (lastBreak > budget * 0.6) cut = cut.slice(0, lastBreak)
  return { text: `${cut.trim()}…`, trimmed: true }
}
