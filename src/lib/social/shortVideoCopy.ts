// src/lib/social/shortVideoCopy.ts
//
// 숏폼 키트(틱톡·유튜브 쇼츠 수동 업로드) 문구 — 저장된 초안 텍스트에서 결정론으로 만든다
// (새 LLM 호출 없음). 순수 함수(서버·클라·테스트 공용).
//
// 틱톡은 심사받지 않은 앱이 올린 글을 비공개로 막아서, 사장님이 영상을 내려받아 앱에서 직접
// 올린다. 여기서는 그때 붙여 넣을 글만 만든다:
//  · 틱톡 캡션 — 본문(초안 IG 캡션에서 링크·해시태그·"link in bio"·참여 유도 문장 제거) +
//    해시태그 3~5개(IG 발행 태그 규칙 instagramPublishHashtags 재사용, 모자라면 카테고리
//    앵커로 채움) + 마지막 줄에 직접 칠 수 있는 주소(틱톡 프로필은 팔로워 1,000명이나 확인된 사업자
//    계정부터 링크를 걸 수 있다). 2,200자 이하.
//  · 쇼츠 제목 — 초안의 쇼츠 제목(유튜브 변형 캡션)이 깨끗하면 그것, 아니면 후크. "#Shorts"
//    포함 100자 이하.
//  · 쇼츠 설명 — 같은 본문 + "free reading: link on our channel page" + 해시태그 3개.
//    쇼츠 설명란 링크는 눌리지 않아서 URL 은 넣지 않는다(채널 링크로 안내).
//
// 바이오 링크(utm_source=tiktok · youtube, utm_medium=bio)는 방문자 화면 '출처별 방문'의
// TikTok·YouTube 줄로 잡힌다(admin/visitSource.ts).

import { bannedHits, URL_OR_DOMAIN_RE } from './publicTextRules'
import { IG_CATEGORY_TAGS_EN, instagramPublishHashtags } from './publish/tags'
import { draftCategory, type SocialCategory, type SocialPostDraft } from './types'

/** 틱톡 캡션 글자 상한(앱 기준). */
export const TIKTOK_CAPTION_MAX = 2200
export const TIKTOK_HASHTAGS_MIN = 3
export const TIKTOK_HASHTAGS_MAX = 5
/** 틱톡 캡션 마지막 줄 — 고정 문구. */
export const TIKTOK_CTA_LINE = 'free reading: destinypal.com/free'
/** 쇼츠 제목 상한(유튜브 기준, "#Shorts" 포함). */
export const SHORTS_TITLE_MAX = 100
export const SHORTS_TAG = '#Shorts'
/** 쇼츠 설명 상한(유튜브 기준 5,000자). */
export const SHORTS_DESCRIPTION_MAX = 5000
/** 쇼츠 설명 CTA — 설명란 링크는 눌리지 않아 채널 링크로 안내한다. */
export const SHORTS_CTA_LINE = 'free reading: link on our channel page'
export const SHORTS_HASHTAGS = 3
/** 본문 상한 — 짧은 영상 캡션은 짧게(2,200 은 앱 상한일 뿐). */
export const SHORT_BODY_MAX = 900

/** 바이오 링크를 다는 숏폼 플랫폼. */
export const SHORT_VIDEO_BIO_PLATFORMS = ['tiktok', 'youtube'] as const
export type ShortVideoBioPlatform = (typeof SHORT_VIDEO_BIO_PLATFORMS)[number]

/** 프로필(바이오) 링크 — /free + utm_source=<플랫폼> + utm_medium=bio. */
export function shortVideoBioLink(platform: ShortVideoBioPlatform, baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, '')
  return `${base}/free?utm_source=${platform}&utm_medium=bio`
}

// 숏폼에서 흔한 참여 유도 미끼 — publicTextRules 의 금지 목록(좋아요·태그·댓글·보내기·저장
// 요청)에 더해 막는다. 걸린 문장은 캡션에서 통째로 뺀다.
const SHORT_FORM_BAIT_RES: readonly RegExp[] = [
  /\bfollow (?:me |us )?for (?:more|part)\b/i,
  /\b(?:like|follow|share|subscribe)\s*(?:and|&|\+)\s*(?:like|follow|share|subscribe)\b/i,
  /\b(?:smash|hit|tap) (?:that|the) (?:like|follow|subscribe|heart)\b/i,
  /\bpart (?:2|two)\b/i,
  /\b(?:wait|watch|stay) (?:for|till|until|to) the end\b/i,
  /\b(?:share|repost) (?:this|it with)\b/i,
  /\bcomment (?:your|below|down|yes|if|with)\b/i,
  /\b(?:duet|stitch) this\b/i,
  /\bsubscribe (?:for|to see)\b/i,
  /\bdouble[- ]tap\b/i,
  /\blink in (?:the )?comments?\b/i,
]

/** 캡션에서 빼는 문장 — 링크·핸들·기존 CTA·금지어·참여 유도. */
function droppable(sentence: string): boolean {
  return (
    URL_OR_DOMAIN_RE.test(sentence) ||
    /(?:^|[^\w@])@[a-z0-9_.]{2,}/i.test(sentence) ||
    /\blink in (?:the )?bio\b/i.test(sentence) ||
    bannedHits(sentence).length > 0 ||
    SHORT_FORM_BAIT_RES.some((re) => re.test(sentence))
  )
}

/** 숏폼 문구에 금지어·미끼·링크(우리 마지막 줄은 빼고)가 있나 — 테스트·검증용(최종 출력은 항상 false 여야 한다). */
export function shortCopyProblems(text: string): string[] {
  const out = new Set<string>(bannedHits(text))
  for (const re of SHORT_FORM_BAIT_RES) if (re.test(text)) out.add(`bait:${re.source}`)
  if (URL_OR_DOMAIN_RE.test(text.replace(TIKTOK_CTA_LINE, ''))) out.add('url')
  return [...out]
}

function stripHashtags(s: string): string {
  return s.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '$1')
}

/** 한 줄 정리 — 제어문자·꺾쇠(유튜브가 제목·설명에서 거부) 제거, 공백 접기. */
function cleanInline(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function codepoints(s: string): number {
  return Array.from(s).length
}

/** 코드포인트 기준 자르기 — 단어 경계에서, 잘렸으면 '…'. */
function cutWords(s: string, max: number): string {
  const chars = Array.from(s)
  if (chars.length <= max) return s
  const head = chars.slice(0, Math.max(1, max - 1)).join('')
  const lastSpace = head.lastIndexOf(' ')
  const base = lastSpace > max * 0.5 ? head.slice(0, lastSpace) : head
  return `${base.replace(/[\s,;:—–-]+$/, '')}…`
}

/**
 * 원문(여러 줄) → 캡션 본문. 해시태그를 빼고, 문장 단위로 링크·핸들·"link in bio"·금지어·
 * 참여 유도 문장을 버린다. 줄 구조는 유지(빈 줄은 한 줄로 접음). 상한을 넘으면 문장 경계에서.
 */
export function cleanShortBody(raw: string, max: number = SHORT_BODY_MAX): string {
  const lines = stripHashtags(raw || '')
    .split(/\r?\n/)
    .map((line) =>
      cleanInline(line)
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !droppable(s))
        .join(' ')
    )
  const kept: string[] = []
  for (const line of lines) {
    if (line === '' && (kept.length === 0 || kept[kept.length - 1] === '')) continue
    kept.push(line)
  }
  while (kept.length > 0 && kept[kept.length - 1] === '') kept.pop()
  const body = kept.join('\n')
  if (codepoints(body) <= max) return body
  // 상한 안의 마지막 문장 끝에서 자른다. 그런 끝이 없으면 단어 경계 + '…'.
  const head = Array.from(body).slice(0, max).join('')
  const lastEnd = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '))
  const lastBreak = head.lastIndexOf('\n')
  const cut = Math.max(lastEnd + 1, lastBreak)
  return cut > max * 0.4 ? head.slice(0, cut).trim() : cutWords(body, max)
}

const normKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

// 숏폼에서 쓰지 않는 태그 — 플랫폼 이름표·도달 미신 태그(효과 없고 스팸처럼 읽힌다).
const SHORT_TAG_SKIP: ReadonlySet<string> = new Set([
  'shorts',
  'reels',
  'reel',
  'fyp',
  'foryou',
  'foryoupage',
  'viral',
  'tiktok',
  'instagram',
  'youtube',
])

/** '#' + 글자·숫자·밑줄만. 비면 ''. */
function normalizeTag(tag: string): string {
  const body = tag
    .trim()
    .replace(/^#+/, '')
    .replace(/[^\p{L}\p{N}_]/gu, '')
  return body ? `#${body}` : ''
}

/**
 * 숏폼 해시태그 3~5개 — IG 발행 규칙(instagramPublishHashtags: 중복 제거·타로는 브랜드 태그
 * 제외·은퇴 태그 제외·5개 상한 우선순위)을 그대로 타고, 3개가 안 되면 카테고리 앵커로 채운다.
 */
export function shortVideoHashtags(
  tags: readonly string[] | undefined,
  category: SocialCategory
): string[] {
  const clean = (list: readonly string[]) =>
    list.map(normalizeTag).filter((t) => t !== '' && !SHORT_TAG_SKIP.has(t.slice(1).toLowerCase()))
  let picked = instagramPublishHashtags(clean(tags ?? []), category)
  if (picked.length < TIKTOK_HASHTAGS_MIN) {
    const seen = new Set(picked.map((t) => t.slice(1).toLowerCase()))
    const fill = clean(IG_CATEGORY_TAGS_EN[category]).filter(
      (t) => !seen.has(t.slice(1).toLowerCase())
    )
    picked = instagramPublishHashtags(
      [...picked, ...fill.slice(0, TIKTOK_HASHTAGS_MIN - picked.length)],
      category
    )
  }
  return picked.slice(0, TIKTOK_HASHTAGS_MAX)
}

export interface ShortVideoCopyInput {
  category: SocialCategory
  /** 한 줄 후크(영상 첫 화면). */
  hook: string
  /** 캡션 본문 원문(초안 IG 캡션 등). */
  body: string
  hashtags?: readonly string[]
  /** 쇼츠 제목 후보(초안 유튜브 변형 캡션) — 깨끗하지 않으면 후크를 쓴다. */
  titleHint?: string
}

export interface ShortVideoCopy {
  tiktokCaption: string
  hashtags: string[]
  shortsTitle: string
  shortsDescription: string
}

/** 제목 후보 정리 — 해시태그·꺾쇠 제거, 한 줄. 링크·금지어·미끼가 있으면 ''. */
function cleanTitle(s: string | undefined): string {
  const t = cleanInline(stripHashtags(s || '').replace(/\s+/g, ' '))
  if (!t || droppable(t)) return ''
  return t
}

/** 텍스트 → 틱톡 캡션·쇼츠 제목/설명(결정론). */
export function buildShortVideoCopyFromText(input: ShortVideoCopyInput): ShortVideoCopy {
  const hashtags = shortVideoHashtags(input.hashtags, input.category)
  const hook = cleanTitle(input.hook)

  let body = cleanShortBody(input.body)
  // 본문이 후크를 이미 담고 있지 않으면 첫 줄로 — 영상 첫 화면과 캡션 첫 줄을 맞춘다.
  if (hook && !normKey(body).includes(normKey(hook))) {
    body = cleanShortBody(body ? `${hook}\n\n${body}` : hook)
  }

  const tagLine = hashtags.join(' ')
  const tail = `${tagLine ? `\n\n${tagLine}` : ''}\n\n${TIKTOK_CTA_LINE}`
  const bodyRoom = TIKTOK_CAPTION_MAX - codepoints(tail)
  const tiktokBody = codepoints(body) > bodyRoom ? cleanShortBody(body, bodyRoom) : body
  const tiktokCaption = `${tiktokBody}${tail}`.trim()

  const titleRoom = SHORTS_TITLE_MAX - codepoints(` ${SHORTS_TAG}`)
  const titleBase = cleanTitle(input.titleHint) || hook || cutWords(body.split('\n')[0] || '', 80)
  const shortsTitle = `${cutWords(titleBase, titleRoom)} ${SHORTS_TAG}`.trim()

  const descTags = hashtags.slice(0, SHORTS_HASHTAGS).join(' ')
  const descTail = `\n\n${SHORTS_CTA_LINE}${descTags ? `\n\n${descTags}` : ''}`
  const descRoom = SHORTS_DESCRIPTION_MAX - codepoints(descTail)
  const descBody = codepoints(body) > descRoom ? cleanShortBody(body, descRoom) : body
  const shortsDescription = `${descBody}${descTail}`.trim()

  return { tiktokCaption, hashtags, shortsTitle, shortsDescription }
}

/** 저장된 초안 → 숏폼 문구. 본문은 IG 캡션(릴스가 IG 용) → Threads 캡션 → 후크 순. */
export function buildShortVideoCopy(draft: SocialPostDraft): ShortVideoCopy {
  const variant = (p: string) => draft.variants?.find((v) => v.platform === p)
  const ig = variant('instagram')
  const threads = variant('threads')
  const yt = variant('youtube')
  return buildShortVideoCopyFromText({
    category: draftCategory(draft),
    hook: draft.hook || '',
    body: ig?.caption || threads?.caption || '',
    hashtags: ig?.hashtags?.length ? ig.hashtags : (threads?.hashtags ?? []),
    titleHint: yt?.caption,
  })
}
