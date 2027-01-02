// src/lib/social/types.ts
//
// 소셜 자동화 — 매일 버티컬(타로·사주·점성·궁합·캘린더)별 콘텐츠를 플랫폼별
// 초안으로 만들어 어드민이 검토·승인한 뒤 발행한다. 저장은 Redis
// (공유링크와 동일 — 마이그레이션 리스크 0, 휘발해도 되는 마케팅 데이터).

import type { PostLabel } from '@/lib/sales/types'
import type { ProductCard } from './product/types'
import type { ToonSeries } from './toon/types'
import type { ToonPost } from './toon/writer'

export type SocialPlatform = 'instagram' | 'threads' | 'youtube'

export const SOCIAL_PLATFORMS: readonly SocialPlatform[] = ['instagram', 'threads', 'youtube']

// 콘텐츠 버티컬 — 제품 축과 1:1. 초안 생성/필터/성과 집계의 기준 단위.
// zodiac(띠운세)은 /fortune 데일리 SEO 페이지와 짝 — 일진×띠 엔진이 소재 공급.
export type SocialCategory =
  | 'tarot'
  | 'saju'
  | 'astrology'
  | 'compatibility'
  | 'calendar'
  | 'zodiac'

export const SOCIAL_CATEGORIES: readonly SocialCategory[] = [
  'tarot',
  'saju',
  'astrology',
  'compatibility',
  'calendar',
  'zodiac',
]

export const CATEGORY_META: Record<SocialCategory, { labelKo: string; emoji: string }> = {
  tarot: { labelKo: '타로', emoji: '🎴' },
  saju: { labelKo: '사주', emoji: '☯️' },
  astrology: { labelKo: '점성', emoji: '✨' },
  compatibility: { labelKo: '궁합', emoji: '💞' },
  calendar: { labelKo: '캘린더', emoji: '📅' },
  zodiac: { labelKo: '띠운세', emoji: '🐲' },
}

// pending: 생성됨(검토 대기) · approved: 승인(발행 가능) · rejected: 반려
// published: 발행 완료(어댑터 연결 후). 발행 전까진 어드민이 텍스트 편집 가능.
export type SocialDraftStatus = 'pending' | 'approved' | 'rejected' | 'published'

/**
 * 발행된 게시물의 성과 지표 — Threads 형태로 통일(IG 는 comments→replies, shares→reposts).
 * 아래 선택 필드는 IG 전용이고, 구버전 저장값·Threads·폴백 수집에는 없다(0 이 아니라 "모름").
 */
export interface SocialPostMetrics {
  views: number
  likes: number
  replies: number
  reposts: number
  quotes: number
  /** ISO — 마지막 수집 시각. */
  fetchedAt: string
  /** IG `reach` — 이 게시물을 본 계정 수(고유). */
  reach?: number
  /** IG `saved` — 저장 수. */
  saves?: number
  /** IG 피드(이미지·캐러셀) `profile_activity` 중 BIO_LINK_CLICKED — 프로필 링크 탭. */
  profileLinkTaps?: number
  /** 어느 요청이 성공했나: full(종류별 전체) · core(조회·좋아요·댓글·공유) · basic(기본 필드). */
  metricSet?: 'full' | 'core' | 'basic'
}

export interface SocialVariant {
  platform: SocialPlatform
  /** 게시 본문/캡션. */
  caption: string
  hashtags: string[]
  /** 유튜브 Shorts 대본(선택). */
  script?: string
  /** 발행 성공 시 외부 게시물 URL. */
  publishedUrl?: string
  /** 발행 성공 시 외부 미디어 ID — insights 조회 키. */
  externalId?: string
  /** 발행 실패 사유(있으면). */
  publishError?: string
  /**
   * 마지막 실패의 결과가 불명(5xx·네트워크 — 실제로 게시됐을 수 있음). 자동 발행은 이
   * 초안×플랫폼을 다시 고르지 않는다(중복 게시 방지) — 어드민이 확인 후 수동 처리.
   */
  publishUncertain?: boolean
  /** 수집된 성과 지표(있으면). */
  metrics?: SocialPostMetrics
  /** ISO time the publish succeeded (set by the publisher). */
  publishedAt?: string
  /** What was actually published (set by the publisher). */
  mediaKind?: 'text' | 'image' | 'carousel' | 'reel'
}

/**
 * 같은 카테고리의 두 번째 초안 슬롯 — A = 기본(classic) 각도, B = 포맷 실험
 * 각도(질문·리스트·미신vs사실 등). 구버전 초안(angle 없음)은 A 로 간주.
 */
export type SocialAngle = 'A' | 'B'

export const SOCIAL_ANGLES: readonly SocialAngle[] = ['A', 'B']

export type SocialFormat =
  | 'classic' // angle A (today's angle)
  | 'question' // poll-style question, never asks for birth data
  | 'for_the_friend' // one recognizable kind of friend, closes with one light question about that kind of person
  | 'send_to' // legacy (stored drafts only) — 새 초안은 for_the_friend. 공유 요청 문구 금지.
  | 'myth_fact' // myth vs fact
  | 'list3' // list of 3
  | 'this_or_that' // two-option pick
  | 'save_for_later' // do / hold-off checklist

/** best-of-N 심사 결과(어드민·발행 정렬용). 판정 실패/미심사면 점수 0. */
export interface SocialJudgeScores {
  /** 0-10 winner score. */
  instagram: number
  /** 0-10 winner score. */
  threads: number
  /** How many valid candidates were judged (1 in lean). */
  candidates: number
  /** ≤ 200 chars, admin-only. */
  rationale?: string
  /** 심사 v2 — 플랫폼별 승자의 기준 점수 (stop/plain/send/save/reply/detail/tone). */
  criteria?: Partial<Record<'instagram' | 'threads', SocialJudgeCriteria>>
  /** 플랫폼별 승자 후보의 방향 번호 (1..3 기본 방향, 4 = deep 쉬운 말 후보). */
  winnerDirection?: { instagram: number; threads: number }
}

/**
 * 플랫폼 게시 보류 사유 코드 (본문 없음 — 로그·어드민 표시용):
 * - judge_veto    심사가 그 플랫폼의 후보를 전부 0점(하드 제로)으로 매겼다
 * - safety_veto   심사 없이 뽑힌 글(후보 1개 · 마감 직전 · 심사 실패)이 안전 검사에서 걸렸다
 * - safety_failed 안전 검사 호출 자체가 실패하거나 예산에 막혔다 (fail closed)
 */
export type SocialVetoReason = 'judge_veto' | 'safety_veto' | 'safety_failed'

/**
 * 심사 v2 기준 점수 (합 0-10). stop 0-2 · plain 0-2 · send 0-2 · save 0-1 · reply 0-1 ·
 * detail 0-1 · tone 0-1. 하드 제로(URL·낚시 등)면 전부 0.
 */
export interface SocialJudgeCriteria {
  stop: number
  plain: number
  send: number
  save: number
  reply: number
  detail: number
  tone: number
}

/** 매일 시리즈 슬롯 — y2027: 2027 불 양띠 해 × 내 띠 (12/26-2/6) · week12: 띠별 다음 7일. */
export type SocialSeries = 'y2027' | 'week12'

/** IG 캐러셀 한 장 — 코드 렌더(카드 라우트), 문구만 Claude. */
export interface SocialSlide {
  kind: 'cover' | 'detail' | 'cta'
  heading: string
  body?: string
}

/**
 * ink 카드의 종이 — 크림(day) · 밤(night) · 오행 색지(wood/fire/earth/water). cardDesign/ink 의 Tone 과
 * 같은 값이다(이 파일은 디자인 모듈을 import 하지 않는다 — 테스트가 둘을 맞춰 본다).
 */
export type SocialCardTone = 'day' | 'night' | 'wood' | 'fire' | 'earth' | 'water'

/** 키네틱 릴스 한 비트(한 화면 문구 + 노출 초). */
export interface SocialReelBeat {
  text: string
  seconds: number
}

/**
 * 자동 만화(toon/pipeline) 초안의 만화 부분. 만화 하나 = 초안 둘(그날 Instagram, 이틀 뒤 Threads)이고
 * 둘은 `comic` 이 같다. 그림은 저장하지 않는다 — /api/social/toon 이 `post.script` 로 그린다.
 */
export interface SocialToon {
  comic: string
  on: 'instagram' | 'threads'
  series: ToonSeries
  source: 'starter' | 'writer'
  /** 그림 수 (1~10) */
  pictures: number
  post: ToonPost
  /** 어드민에서 누른 것 — ok = 올려도 돼요, drop = 빼기. 없으면 아직 안 눌렀다. */
  choice?: 'ok' | 'drop'
  /** What the AI said about the drawn pictures, one look per comic (toon/pipeline/look.ts). None: not looked at. */
  look?: ToonLook
  /** The comic as a film. Type only for now: nobody makes one yet. */
  film?: ToonFilm
}

/** What the AI looks for in the drawn pictures, in the order of its questions. Codes only, never a sentence of it. */
export const TOON_LOOK_FAULTS = [
  // not readable on a phone
  'not_readable',
  // something is cut off or covered
  'cut_off',
  // another animal or another card than the words say
  'wrong_figure',
  // a face or a hand is broken
  'broken_drawing',
  // the joke needs an explanation
  'joke_unclear',
  // the words in the picture are not the words of the post
  'words_differ',
  // a promise, fear, or advice about health or money
  'not_allowed',
] as const
export type ToonLookFault = (typeof TOON_LOOK_FAULTS)[number]

export interface ToonLook {
  /** true: may go out without a tap of the owner (toon/pipeline/pick.ts). */
  ok: boolean
  faults: ToonLookFault[]
  /** ISO. */
  at: string
}

export interface ToonFilm {
  /** MP4, public. */
  url: string
  /** First picture of the film as JPEG, public. */
  cover: string
  seconds: number
}

/**
 * A post beside the comics of a day: the one example card ('product') or the one written post ('text').
 * Made by code from a table and our own calculation, no AI. One per kind, platform and day. The old picker, the Stories
 * and the evening tarot Story leave it alone; toon/pipeline/pick.ts posts it.
 */
export interface DraftExtra {
  kind: 'product' | 'text'
  on: 'instagram' | 'threads'
  /** Counts the way in. Under an example card it is the utm_campaign of the link, too. */
  label: PostLabel
  /** The owner's tap in the admin. 'drop' always wins. */
  choice?: 'ok' | 'drop'
  /** 'product' only: what is drawn. Kept, so the picture never changes after it was checked. */
  card?: ProductCard
}

export interface SocialPostDraft {
  id: string
  /** 콘텐츠 기준일 (YYYY-MM-DD) — America/New_York 소셜 하루(dayKey.ts). 구버전은 KST. */
  date: string
  locale: 'ko' | 'en'
  /** 콘텐츠 버티컬 — 구버전 초안엔 없음(타로로 간주). */
  category?: SocialCategory
  /** 소스 카드/테마 — 어드민 표시 + 이미지 첨부 기준. */
  cardName: string
  cardImage: string
  /** 렌더된 릴스/Shorts MP4(Blob 공개 URL) — 있으면 IG 는 REELS 로 발행. */
  videoUrl?: string
  isReversed: boolean
  /** 한 줄 후크(공통). */
  hook: string
  variants: SocialVariant[]
  status: SocialDraftStatus
  createdAt: string
  updatedAt: string
  /** undefined ⇒ 'A' (legacy drafts). */
  angle?: SocialAngle
  /** undefined ⇒ 'classic'. */
  format?: SocialFormat
  /** subject.keywordsEn snapshot — 엔진 디테일(비주얼이 그대로 재사용). */
  subjectDetails?: string[]
  /** 카피 출처 — Claude 또는 결정론 템플릿(예산 off + 템플릿 폴백). */
  copySource?: 'llm' | 'template'
  judge?: SocialJudgeScores
  /** IG 캐러셀 슬라이드(검증됨). */
  slides?: SocialSlide[]
  /** Relative /api/social/card?... URLs (JPEG), same order as slides. */
  slideImageUrls?: string[]
  /** 키네틱 릴스 비트(검증됨). */
  beats?: SocialReelBeat[]
  /** videoUrl 과 함께 기록 — 어떤 방식으로 렌더된 릴스인지. */
  videoKind?: 'kinetic' | 'kenburns'
  /**
   * 어드민 에이전트가 추가로 쓴 초안의 번호(그 날짜·카테고리 안에서 1, 2, …). 있으면 슬롯 키가
   * `${category}:${angle}:x${n}` 이라 매일 12 슬롯 채우기·교체가 건드리지 않는다. Redis JSON 전용.
   */
  extraIndex?: number
  /**
   * 한 플랫폼만 보류된 초안 — 그 플랫폼 variant 가 없고(발행·비주얼 대상에서 빠진다) 사유 코드만
   * 남긴다. 두 플랫폼이 다 보류되면 초안 자체를 만들지 않는다(로그에만 남는다).
   */
  vetoed?: Partial<Record<'instagram' | 'threads', SocialVetoReason>>
  /**
   * 안전 검사가 이 초안의 캐러셀 문구를 걸렀다 (safety_veto) — 그날 캐러셀 대상에서 뺀다(같은
   * 초안에 비주얼·검사 비용을 다시 쓰지 않게). 초안 자체(카드 이미지·캡션)는 그대로 나간다.
   */
  visualVetoed?: { carousel?: SocialVetoReason }
  /**
   * 시리즈 슬롯 초안(series.ts) — 있으면 슬롯 키가 `${category}:A:s-${series}` 라 매일 12 슬롯·
   * 추가 초안과 겹치지 않는다. seriesSlug = 동물 슬러그(engine slug, 양 = 'sheep') 또는 'all'.
   */
  series?: SocialSeries
  seriesSlug?: string
  /**
   * ink 카드 종이 — 비주얼 크론이 그날 그리드 리듬(inkArt.toneFor)으로 정한다. 발행 입력이 카드·슬라이드·
   * 커버 URL 에 tone= 으로 얹는다(카드 URL 자체엔 없다). 없으면 그림의 기본 종이.
   */
  tone?: SocialCardTone
  /** 자동 만화 초안 (SOCIAL_TOONS) — 있으면 슬롯 키가 `toon:${on}:${series}`. 예전 발행 선택은 고르지 않는다. */
  toon?: SocialToon
  /** Example card or written post of a comics day. Slot key `extra:${on}:${kind}`. Never together with `toon`. */
  extra?: DraftExtra
}

/** The label of a post of our own accounts, or null for posts from before the comics. */
export function postLabel(d: Pick<SocialPostDraft, 'toon' | 'extra'>): PostLabel | null {
  return d.extra?.label ?? (d.toon ? `toon_${d.toon.series}` : null)
}

/** 구버전 초안(category 없음)을 타로로 간주하는 헬퍼. */
export function draftCategory(d: SocialPostDraft): SocialCategory {
  return d.category ?? 'tarot'
}

/** 구버전 초안(angle 없음)은 A. */
export function draftAngle(d: SocialPostDraft): SocialAngle {
  return d.angle ?? 'A'
}

/**
 * 하루 안의 슬롯 키 — `${category}:${angle}`. 슬롯당 초안 1건이 원칙.
 * 에이전트 추가 초안(extraIndex)은 `${category}:${angle}:x${extraIndex}` — 기본 슬롯과 겹치지 않는다.
 * 시리즈 초안(series)은 `${category}:A:s-${series}`.
 */
export function draftSlotKey(d: SocialPostDraft): string {
  if (d.toon) return toonSlotKey(d.toon.on, d.toon.series)
  if (d.extra) return extraSlotKey(d.extra.on, d.extra.kind)
  if (d.series === 'y2027' || d.series === 'week12')
    return seriesSlotKey(draftCategory(d), d.series)
  const base = `${draftCategory(d)}:${draftAngle(d)}`
  return typeof d.extraIndex === 'number' && Number.isFinite(d.extraIndex) && d.extraIndex > 0
    ? `${base}:x${d.extraIndex}`
    : base
}

/** 시리즈 슬롯 키 — `${category}:A:s-${series}`. */
export function seriesSlotKey(category: SocialCategory, series: SocialSeries): string {
  return `${category}:A:s-${series}`
}

/** 만화 슬롯 키 — 하루에 플랫폼마다 시리즈당 하나. */
export function toonSlotKey(on: SocialToon['on'], series: ToonSeries): string {
  return `toon:${on}:${series}`
}

/** Slot key of the example card and of the written post: one a day on each platform. */
export function extraSlotKey(on: DraftExtra['on'], kind: DraftExtra['kind']): string {
  return `extra:${on}:${kind}`
}
