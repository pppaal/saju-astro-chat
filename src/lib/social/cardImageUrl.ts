import type { SocialCategory, SocialSlide } from './types'

/**
 * 소셜 카드 이미지 URL(상대 경로) — 서버사이드 생성 라우트(/api/social/card).
 *
 * 드래프트의 후크·제목을 브랜디드 세로 카드(1080×1350)로 렌더해 발행에 싣는다.
 * 예전엔 타로만 카드 아트가 있어 사주·궁합·별자리·캘린더 발행이 전부 텍스트뿐이라
 * (a) Threads 도달이 약하고 (b) 이미지 필수인 Instagram 엔 아예 못 올렸다. 이 카드로
 * 모든 발행을 비주얼화하고 IG 를 연다. 상대 경로라 publish 의 absoluteImageUrl 이
 * 발행 시점에 절대 URL 로 만든다. 파라미터로만 렌더돼 같은 입력=같은 이미지(캐시 가능).
 */
export function socialCardImageUrl(input: {
  category: SocialCategory
  title: string
  hook: string
  locale: 'ko' | 'en'
  /** 배경 글리프(간지/오행 한자 등) — 없으면 생략. */
  glyph?: string
  /** AI 배경 이미지 URL(우리 Blob 스토어) — 있으면 그라데이션 대신 깔린다(aiImage.ts). */
  bg?: string
}): string {
  const p = new URLSearchParams({
    v: input.category,
    t: input.title.slice(0, 90),
    h: input.hook.slice(0, 140),
    lang: input.locale,
  })
  if (input.glyph) p.set('g', input.glyph.slice(0, 4))
  if (input.bg) p.set('bg', input.bg)
  return `/api/social/card?${p.toString()}`
}

const CARD_ROUTE_PATH = '/api/social/card'
// 타로 카드 아트(280×420 애니메이션 WebP) — IG 는 JPEG 만 문서화돼 있고 Threads 에도 작다.
const TAROT_ART_RE = /\/images\/tarot\/.+\.webp$/

function withJpeg(url: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}fmt=jpg`
}

/**
 * 발행용 카드 이미지(상대 또는 절대 경로) — 저장된 초안의 cardImage 를 게시 직전에 바꾼다.
 *  · 우리 카드 라우트(/api/social/card, s= 없는 기본 카드)면 fmt=jpg 를 붙인다(IG 는 JPEG 를
 *    문서화). fmt 가 이미 있거나 s=slide/beat 변형이면 그대로(슬라이드는 이미 JPEG).
 *  · 타로 카드 아트(/images/tarot/….webp)면 그 카드의 브랜디드 카드 URL(JPEG)로 교체.
 *  · 그 밖(외부 URL 등)은 그대로.
 * 예전 프롬프트로 만든 초안도 발행 시점에 고쳐진다(초안 자체는 바꾸지 않는다).
 */
export function publishableCardImage(input: {
  cardImage: string | undefined
  cardName: string
  hook: string
}): string | undefined {
  const raw = (input.cardImage || '').trim()
  if (!raw) return undefined
  let parsed: URL
  try {
    parsed = new URL(raw, 'http://card.invalid')
  } catch {
    return raw
  }
  if (TAROT_ART_RE.test(parsed.pathname)) {
    const name = input.cardName.trim()
    return withJpeg(
      socialCardImageUrl({
        category: 'tarot',
        title: name,
        hook: input.hook.trim() || name,
        locale: 'en',
      })
    )
  }
  if (parsed.pathname !== CARD_ROUTE_PATH) return raw
  if (parsed.searchParams.has('s') || parsed.searchParams.has('fmt')) return raw
  return withJpeg(raw)
}

// 코드포인트 단위 자르기 — 서로게이트 쌍(한자 확장·기호)을 반으로 쪼개지 않는다.
function cut(s: string, max: number): string {
  const chars = Array.from((s || '').trim())
  return chars.length > max ? chars.slice(0, max).join('').trim() : chars.join('')
}

/**
 * IG 캐러셀 슬라이드 이미지 URL(상대 경로) — 같은 카드 라우트의 `s=slide` 변형
 * (1080×1350, 페이지 표시 i/n). IG 캐러셀 image_url 은 JPEG 만 받으므로 fmt=jpg.
 * 문구는 Claude 가 쓰고 검증(visuals.ts)을 통과한 것만, 그림은 코드가 그린다.
 * index 는 1부터(표시 그대로 — 1/6, 2/6 …).
 */
export function socialSlideImageUrl(input: {
  category: SocialCategory
  slide: SocialSlide
  /** 1-based 슬라이드 번호. */
  index: number
  total: number
  glyph?: string
  bg?: string
}): string {
  const total = Math.max(1, Math.floor(input.total) || 1)
  const index = Math.min(total, Math.max(1, Math.floor(input.index) || 1))
  const p = new URLSearchParams({
    s: 'slide',
    v: input.category,
    i: String(index),
    n: String(total),
    k: input.slide.kind,
    t: cut(input.slide.heading, 70),
  })
  const body = cut(input.slide.body ?? '', 180)
  if (body) p.set('b', body)
  if (input.glyph) p.set('g', cut(input.glyph, 4))
  if (input.bg) p.set('bg', input.bg)
  p.set('fmt', 'jpg')
  p.set('lang', 'en')
  return `/api/social/card?${p.toString()}`
}

/**
 * 키네틱 릴스 한 비트의 프레임 URL(상대 경로) — `s=beat` 변형(1080×1920 PNG, 큰
 * 가운데 문구). video.ts 가 프레임들을 받아 ffmpeg 로 이어 붙인다. index 는 1부터.
 */
export function socialBeatImageUrl(input: {
  category: SocialCategory
  text: string
  /** 1-based 비트 번호. */
  index: number
  glyph?: string
  bg?: string
}): string {
  const p = new URLSearchParams({
    s: 'beat',
    v: input.category,
    i: String(Math.max(1, Math.floor(input.index) || 1)),
    t: cut(input.text, 60),
  })
  if (input.glyph) p.set('g', cut(input.glyph, 4))
  if (input.bg) p.set('bg', input.bg)
  p.set('lang', 'en')
  return `/api/social/card?${p.toString()}`
}
