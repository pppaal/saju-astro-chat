import { CARD_NAME_INDEX } from '@/lib/tarot/cardNameIndex'
import { oneAnimalTexts } from './publicTextRules'
import type { SocialCategory, SocialPostDraft, SocialSlide } from './types'

/**
 * 모든 띠를 다루는 글 — 월요일 12띠 한눈에(week12 'all')와 입춘·설(y2027 'all'). 띠를 나열하는 것이
 * 그 글의 내용이라(3띠씩 네 장, "The year works with: Rabbit, Horse, Pig") 이미지 문구의 띠 한 마리
 * 규칙에서 빠진다. 그림도 한 마리 띠의 짝이 아니다(주간 오행 / 그해의 양).
 */
export function allAnimalsPost(d: Pick<SocialPostDraft, 'series' | 'seriesSlug'>): boolean {
  return (d.series === 'week12' || d.series === 'y2027') && (d.seriesSlug ?? 'all') === 'all'
}

/**
 * 이미지에 찍히는 문구(찍히는 순서) — 띠운세는 띠 한 마리만(publicTextRules.oneAnimalTexts). 정규
 * 띠운세 후크는 잘 풀리는 띠와 조심할 띠를 함께 부르지만(Threads 본문은 그대로), 이미지는 그림의 띠
 * (ink.art = animal:<a>:<el>) 하나만 남긴다. 모든 띠를 다루는 글(ink.animals = 'all')과 다른
 * 카테고리는 그대로.
 */
function imageTexts(category: SocialCategory, texts: string[], ink?: InkCardParams): string[] {
  if (category !== 'zodiac' || ink?.animals === 'all') return texts
  const anchor = /^animal:([a-z]+):/.exec(ink?.art ?? '')?.[1]
  return oneAnimalTexts(texts, anchor)
}

/** 한 마리만 남기다 후크가 다 빠졌으면 제목(그림의 띠)으로 — 원래 후크가 비어 있던 URL 은 그대로. */
function orTitle(hook: string, original: string, title: string): string {
  return hook || (original.trim() ? title : '')
}

/**
 * ink 디자인(기본) 전용 파라미터 — 레거시 카드는 무시한다. 값은 이미 직렬화된 키(cardDesign/ink/params.ts
 * 문법)로 받는다: 이 파일은 그림·폰트 모듈을 끌어오지 않는다(가볍게). 라우트가 화이트리스트로 다시 읽는다.
 */
export interface InkCardParams {
  /** 그림 키 — animal:<a>:<el> · el:<el> · tarot:<id>[r] · moon · solstice · planet:<p>[:<el>] · ring:<n> · pillars */
  art?: string
  /** 종이 — day|night|wood|fire|earth|water (metal = day). 없으면 그림의 기본 종이. */
  tone?: string
  /** 디자인 강제 — 'legacy' 면 이 URL 만 예전 카드(비교용). 보통은 생략(env SOCIAL_CARD_DESIGN 이 정한다). */
  design?: 'legacy' | 'ink'
  /** 일주 두 글자(천간+지지, 예: 甲子) — 알마낙 페이지의 일주 블록. */
  pillar?: string
  /** 주간 띠(7일) — params.daysParam 형식. 있으면 피드 카드는 주간 레이아웃. */
  days?: string
  /** 피드 레이아웃 강제 — almanac|cover|week. */
  layout?: string
  /** 마스트헤드 날짜 라벨(라틴 문자, ≤ 28자) — 예: "Wed · Dec 16". */
  dateLabel?: string
  /**
   * 'all' = 모든 띠를 다루는 글(allAnimalsPost) — 이미지 문구를 띠 한 마리로 줄이지 않는다(URL za=all,
   * 렌더도 같은 규칙).
   */
  animals?: 'all'
}

function setInk(p: URLSearchParams, ink: InkCardParams | undefined): void {
  if (!ink) return
  if (ink.art) p.set('a', ink.art.slice(0, 32))
  if (ink.tone) p.set('tone', ink.tone.slice(0, 8))
  if (ink.design) p.set('d', ink.design)
  if (ink.pillar) p.set('p', ink.pillar.slice(0, 2))
  if (ink.days) p.set('days', ink.days.slice(0, 84))
  if (ink.layout) p.set('l', ink.layout.slice(0, 8))
  if (ink.dateLabel) p.set('dl', ink.dateLabel.slice(0, 28))
  if (ink.animals === 'all') p.set('za', 'all')
}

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
  /** ink 디자인 파라미터(그림·종이·일주·주간 띠 …). */
  ink?: InkCardParams
}): string {
  const [title, hook] = imageTexts(input.category, [input.title, input.hook], input.ink)
  const p = new URLSearchParams({
    v: input.category,
    t: title.slice(0, 90),
    h: orTitle(hook, input.hook, title).slice(0, 140),
    lang: input.locale,
  })
  if (input.glyph) p.set('g', input.glyph.slice(0, 4))
  if (input.bg) p.set('bg', input.bg)
  setInk(p, input.ink)
  return `/api/social/card?${p.toString()}`
}

/** 타로 소재명("The Star (reversed)") → ink 그림 키(tarot:17r). 덱에 없는 이름이면 undefined. */
export function tarotArtKey(cardName: string, isReversed?: boolean): string | undefined {
  const reversed = isReversed === true || /\(reversed\)\s*$/i.test(cardName)
  const name = cardName
    .replace(/\s*\((?:upright|reversed)\)\s*$/i, '')
    .trim()
    .toLowerCase()
  const hit = CARD_NAME_INDEX.find((c) => c.name.toLowerCase() === name)
  return hit ? `tarot:${hit.id}${reversed ? 'r' : ''}` : undefined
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
  isReversed?: boolean
  /** ink 종이(초안의 tone) — 우리 카드 라우트 URL 에만 붙는다(이미 있으면 덮어쓴다). */
  tone?: string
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
    const art = tarotArtKey(name, input.isReversed)
    return withJpeg(
      socialCardImageUrl({
        category: 'tarot',
        title: name,
        hook: input.hook.trim() || name,
        locale: 'en',
        ink: { ...(art ? { art } : {}), ...(input.tone ? { tone: input.tone } : {}) },
      })
    )
  }
  if (parsed.pathname !== CARD_ROUTE_PATH) return raw
  const toned = withTone(raw, input.tone)
  if (parsed.searchParams.has('s') || parsed.searchParams.has('fmt')) return toned
  return withJpeg(toned)
}

/**
 * 우리 카드 라우트 URL 에 ink 종이(tone)를 얹는다(이미 있으면 바꾼다). 다른 URL·tone 없음이면 그대로.
 * 상대/절대 경로 모두 — 경로·다른 파라미터 순서는 그대로 둔다.
 */
export function withTone(url: string, tone: string | undefined): string {
  if (!tone || !/^[a-z]{3,6}$/.test(tone)) return url
  const q = url.indexOf('?')
  if (q < 0 || !url.slice(0, q).endsWith(CARD_ROUTE_PATH)) return url
  const p = new URLSearchParams(url.slice(q + 1))
  p.set('tone', tone)
  return `${url.slice(0, q)}?${p.toString()}`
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
  ink?: InkCardParams
}): string {
  const total = Math.max(1, Math.floor(input.total) || 1)
  const index = Math.min(total, Math.max(1, Math.floor(input.index) || 1))
  const [heading, rawBody] = imageTexts(
    input.category,
    [input.slide.heading, input.slide.body ?? ''],
    input.ink
  )
  const p = new URLSearchParams({
    s: 'slide',
    v: input.category,
    i: String(index),
    n: String(total),
    k: input.slide.kind,
    t: cut(heading, 70),
  })
  const body = cut(rawBody, 180)
  if (body) p.set('b', body)
  if (input.glyph) p.set('g', cut(input.glyph, 4))
  if (input.bg) p.set('bg', input.bg)
  setInk(p, input.ink)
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
  /** 비트 수(있으면 ink 프레임에 i / n 표시). */
  total?: number
  glyph?: string
  bg?: string
  ink?: InkCardParams
}): string {
  const p = new URLSearchParams({
    s: 'beat',
    v: input.category,
    i: String(Math.max(1, Math.floor(input.index) || 1)),
    t: cut(imageTexts(input.category, [input.text], input.ink)[0], 60),
  })
  if (input.total !== undefined) {
    p.set('n', String(Math.min(99, Math.max(1, Math.floor(input.total) || 1))))
  }
  if (input.glyph) p.set('g', cut(input.glyph, 4))
  if (input.bg) p.set('bg', input.bg)
  setInk(p, input.ink)
  p.set('lang', 'en')
  return `/api/social/card?${p.toString()}`
}

/**
 * IG 스토리 한 장 URL(상대 경로) — `s=story` 변형(1080×1920 JPEG). k=newpost 면 "New on the feed"
 * 프레임. 문구는 검증을 지난 초안 후크·소재명만, 그림은 엔진 사실에서 고른 ink 그림 키.
 */
export function socialStoryImageUrl(input: {
  category: SocialCategory
  hook: string
  title: string
  /**
   * newpost = "New on the feed" · countdown = 입춘 카운트다운(마스트헤드·CTA 가 바뀐다) · y2027 = 프로필
   * 링크가 2027 쪽인 동안의 그날 스토리(CTA 만 바뀐다).
   */
  kind?: 'day' | 'newpost' | 'countdown' | 'y2027'
  /** 스토리 목록(라벨:항목|항목;…) — 코드가 만든 짧은 문구만. */
  lists?: string
  /** 본문 한 줄(검증을 지난 문구만 — 예: 캐러셀 커버 장의 본문). */
  body?: string
  /** 인장 글자(일주 간지 등) — 라우트가 번들 한자만, 최대 2자로 거른다. */
  glyph?: string
  ink?: InkCardParams
}): string {
  const [title, hook, rawBody] = imageTexts(
    input.category,
    [input.title, input.hook, input.body ?? ''],
    input.ink
  )
  const p = new URLSearchParams({
    s: 'story',
    v: input.category,
    t: cut(title, 90),
    h: cut(orTitle(hook, input.hook, title), 140),
  })
  if (input.kind && input.kind !== 'day') p.set('k', input.kind)
  if (input.lists) p.set('li', cut(input.lists, 240))
  const body = cut(rawBody, 180)
  if (body) p.set('b', body)
  if (input.glyph) p.set('g', cut(input.glyph, 4))
  setInk(p, input.ink)
  p.set('lang', 'en')
  return `/api/social/card?${p.toString()}`
}

/**
 * 릴스 커버 URL(상대 경로) — `s=cover` 변형(1080×1920 JPEG). publishReel 이 cover_url 로 보낸다
 * (프로필 그리드에 보이는 타일). 문구 = 초안 후크, 그림 = 그 초안의 ink 그림 키.
 */
export function socialReelCoverUrl(input: {
  category: SocialCategory
  hook: string
  title?: string
  ink?: InkCardParams
}): string {
  const [title, hook] = imageTexts(input.category, [input.title ?? '', input.hook], input.ink)
  const p = new URLSearchParams({
    s: 'cover',
    v: input.category,
    h: cut(orTitle(hook, input.hook, title), 140),
  })
  if (title) p.set('t', cut(title, 90))
  setInk(p, input.ink)
  p.set('lang', 'en')
  return `/api/social/card?${p.toString()}`
}

/** 우리 카드 라우트 URL 의 ink 파라미터(a·tone·p·days·l·dl·za) — 슬라이드·비트·커버가 같은 그림을 쓰게. */
export function inkParamsOf(url: string | undefined): InkCardParams {
  const raw = url || ''
  const q = raw.indexOf('?')
  if (q < 0 || !raw.slice(0, q).endsWith(CARD_ROUTE_PATH)) return {}
  const p = new URLSearchParams(raw.slice(q + 1))
  const out: InkCardParams = {}
  const art = p.get('a')
  if (art) out.art = art
  const tone = p.get('tone')
  if (tone) out.tone = tone
  const pillar = p.get('p')
  if (pillar) out.pillar = pillar
  const days = p.get('days')
  if (days) out.days = days
  const layout = p.get('l')
  if (layout) out.layout = layout
  const dl = p.get('dl')
  if (dl) out.dateLabel = dl
  if (p.get('za') === 'all') out.animals = 'all'
  return out
}
