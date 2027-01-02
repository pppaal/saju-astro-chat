// src/lib/social/selfLinkReply.ts
//
// Threads 셀프 링크 댓글 — 만화가 나가는 날은 최대 3번(글당 1번), 그 밖의 날은 첫 글에 1번. 그날(ET)
// *우리* Threads 글에 무료 페이지 링크 한 줄을 답글로 단다(본문에는 링크를 넣지 않는 규칙은 그대로 — 링크는 이 답글에만 허용).
// 결정론 템플릿(Claude 없음). 남의 글에는 절대 달지 않는다(대상은 우리 초안의 externalId 뿐).
//
//   대상   그날 Threads 로 나간 글 중 6시간 이내인 것: 예시 카드(extra.product)가 먼저, 그다음 만화를 이른
//          순서로. 둘 다 없는 날은 예전처럼 첫 글 하나. 글만 있는 글(extra.text)에는 절대 달지 않는다. 한 번 실행에 1개. 그날 이미 쓴 문장과 똑같아질
//          글은 건너뛴다.
//   페이지 만화는 그날의 post_goal(sales/store.ts): 각자 페이지 · /2027 · /calendar. 카드는 카드가 보여 준
//          것의 페이지. utm_campaign = 글의 이름표(types.ts postLabel).
//   문구   카테고리별 중립 한 문장 2개 중 날짜 해시로 하나 + 무료 페이지 URL(UTM). 첫 글이 시리즈
//          초안(series.ts)이면 y2027 은 /2027(무료 미리보기) + utm_campaign=y27_<동물>, week12 는
//          /fortune/<동물> + utm_campaign=wk_<동물> (여전히 하루 1번).
//          publicTextRules 검사(금지 표현·한글·하늘 주장·개인 예측·외부 연락) + URL 은 정확히 1개,
//          우리 도메인만.
//   게시   Threads 컨테이너(TEXT, reply_to_id) → threads_publish (threads_content_publish ·
//          threads_manage_replies). 재시도 없음 — 결과가 불명이어도 중복 댓글을 피한다.
//   잠금   social:selflink:day:{date}, …:2, …:3 (하루 3자리, SET NX, 3일)  'pending' → 'done:{replyId}' |
//          'failed:{kind}' — 실패한 자리도 쓴 자리다.
//          social:selflink:post:{postId} (글당 1번, SET NX, 30일)
//          잠금을 확인하지 못하면(Redis 없음) 게시하지 않는다. 실패한 글에는 다시 시도하지 않는다.
//   기록   social:selflink:rec:{date} (그날 첫 답글만) = { date, postId, replyId, draftId, category, url, at } (60일)
//          — 인사이트·주간 학습이 "링크 단 날 vs 안 단 날" 첫 글 성과를 비교한다(compareSelfLinkDays).
//   게이트 SOCIAL_SELF_LINK_REPLY (기본 on; off|false|0 ⇒ 없음) · 일시정지 threads/replies(읽지 못하면
//          멈춤) · Threads 설정. 발행 크론(SOCIAL_AUTO_PUBLISH 가 켜졌을 때만 돈다) 끝에서 부른다.

import { cacheGetManyResult, cacheSet, cacheSetNx } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { aiMayAct, postGoal } from '@/lib/sales/store'
import type { PostGoal } from '@/lib/sales/types'
import { isPaused } from './pause'
import {
  HANGUL_RE,
  OFF_PLATFORM_CONTACT_RE,
  PERSONAL_PREDICTION_RE,
  SKY_CLAIM_RE,
  URL_OR_DOMAIN_RE,
  bannedHits,
} from './publicTextRules'
import type { ProductCard } from './product/types'
import { PRODUCT_PATHS, PRODUCT_REPLIES } from './product/words'
import { postThreadsReply } from './replies/threadsReplies'
import { Y2027_CTA_PATH, seriesCampaign, y2027PreviewLinkOn } from './series'
import { getThreadsAccessToken } from './threadsToken'
import type { ToonSeries } from './toon/types'
import {
  draftCategory,
  postLabel,
  type SocialCategory,
  type SocialPostDraft,
  type SocialSeries,
  type SocialVariant,
} from './types'

export const SELF_LINK_DAY_LOCK_TTL_SECONDS = 3 * 86400
export const SELF_LINK_POST_LOCK_TTL_SECONDS = 30 * 86400
export const SELF_LINK_RECORD_TTL_SECONDS = 60 * 86400
/** Own link replies a day, at most. */
export const SELF_LINKS_PER_DAY = 3
/** 이보다 오래된 글에는 달지 않는다(기능을 낮에 켠 날 등). */
export const SELF_LINK_MAX_POST_AGE_MS = 6 * 3_600_000
const MAX_TEXT_CHARS = 300

/** SOCIAL_SELF_LINK_REPLY — 기본 on. */
export function selfLinkReplyEnabled(): boolean {
  const v = (process.env.SOCIAL_SELF_LINK_REPLY ?? '').trim().toLowerCase()
  return !(v === 'off' || v === 'false' || v === '0')
}

/**
 * 카테고리 → 로그인 없이 열리는 무료 페이지. /calendar 는 생년월일만 넣으면 로그인 없이 그 달 달력이
 * 나온다(무료 · 성장 계획 #2 — 예전 주석의 "로그인 필요"는 낡은 말이었다).
 * (src/app/tarot/daily · free · compatibility/free · calendar · fortune)
 */
export const SELF_LINK_PATHS: Record<SocialCategory, string> = {
  tarot: '/tarot/daily',
  saju: '/free',
  astrology: '/free',
  compatibility: '/compatibility/free',
  calendar: '/calendar',
  zodiac: '/fortune',
}

/**
 * 중립 한 문장(링크 앞). 질문·요청·미끼·예측 없음. 카테고리마다 2개.
 * 띠운세(/fortune)는 "Today's" 를 쓰지 않는다 — /fortune 은 KST 날짜라 미 동부 오전 10시부터는
 * 다음 날 운세를 보여 준다(시리즈 문장과 같은 이유. SOCIAL_SERIES=off 이거나 시리즈 초안이 반복
 * 방지로 빠진 날 이 문장이 나간다).
 */
export const SELF_LINK_TEMPLATES: Record<SocialCategory, readonly [string, string]> = {
  tarot: ["Today's free tarot pull is here:", 'A free one-card tarot draw for today:'],
  saju: ['A free look at your own four pillars (Saju):', 'Free Saju (four pillars) basics here:'],
  astrology: ['A free look at your own chart:', 'Free chart basics are here:'],
  compatibility: ['A free compatibility check is here:', 'Free compatibility basics here:'],
  // /calendar 가 실제로 주는 것 — 이달의 좋은 날 · 쉬어 갈 날과 그 이유(무료, 로그인 없이).
  calendar: [
    'Your good and take-it-easy days this month, free:',
    'A free calendar of your good and take-it-easy days, each with its reason:',
  ],
  zodiac: ['Free daily Chinese zodiac fortune for every sign:', 'Free daily Chinese zodiac notes:'],
}

/**
 * 시리즈 첫 글(series.ts)의 링크 앞 문장 — 질문·요청·예측 없음.
 * - y2027 → /2027 무료 미리보기: 생년월일로 내 첫 구간과 사주 새해(입춘). 나머지 구간은 잠겨 있다.
 *   그래서 문장은 '첫 모습'만 약속한다("whole" 없음, 돈 · 건강 · "you will" 없음, 가격 없음).
 * - week12 → /fortune/<slug> 는 *하루* 띠 운세 페이지다(주간 페이지가 아니다) — 문장은 페이지가 실제로
 *   주는 것("free daily reading")만 약속한다. "Today's" 도 쓰지 않는다 — /fortune 은 KST 날짜라 미 동부
 *   오전 10시부터는 다음 날 운세를 보여 준다.
 */
export const SERIES_SELF_LINK_TEMPLATES: Record<SocialSeries, readonly [string, string]> = {
  y2027: [
    'Your 2027 in Korean saju, from your birth date, a free first look:',
    'A free preview of your 2027, from your birth date:',
  ],
  week12: [
    'Free daily reading for your birth-year animal:',
    'Free daily notes for your Chinese zodiac animal:',
  ],
}

/** y2027 글인데 판매 플래그가 꺼져 링크가 /fortune 일 때 — 예전 y2027 문장(띠 하루 운세만 약속). */
export const Y2027_FORTUNE_SELF_LINK_TEMPLATES: readonly [string, string] = [
  'A free daily reading for your birth-year animal:',
  'Free daily notes for your Chinese zodiac animal:',
]

/**
 * /fortune 링크(week12)의 slug 별 문장 — 'all' 은 열두 띠 목록 페이지, 'sheep' 은 페이지가 Sheep 으로
 * 쓰므로 글의 Goat 와 이어 준다. 그 밖의 slug 는 시리즈 문장. y2027(/2027)에는 쓰지 않는다.
 */
export const SERIES_SLUG_SELF_LINK_TEXT: Readonly<Record<string, string>> = {
  all: 'Free daily readings for all 12 animals:',
  sheep: 'A free daily reading for Goat-year people (also called Sheep):',
}

function siteBase(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com').trim().replace(/\/+$/, '')
}

/**
 * 링크 대상 — 기본은 카테고리 무료 페이지. 시리즈 초안: y2027 은 /2027(무료 미리보기, 띠와 무관 —
 * 생년월일로 연다) + y27_<slug>, week12 는 /fortune/<slug> + wk_<slug>.
 */
export interface SelfLinkTarget {
  path: string
  campaign: string
  series?: SocialSeries
  /** 만화(toon) — 링크 앞 문장을 이 카테고리의 것으로 쓴다(글의 카테고리와 링크가 다를 때). */
  category?: SocialCategory
  /** sentences of its own, before those of a series or a category (comics on a shared page, example cards) */
  says?: readonly [string, string]
}

const ANIMAL_SLUG_RE = /^[a-z]{2,10}$/

/** y2027 시리즈 링크 — 무료 2027 미리보기(series.ts Y2027_CTA_PATH 와 같은 곳). */
export const Y2027_SELF_LINK_PATH = Y2027_CTA_PATH

/** 동물 만화가 /2027 로 가는 마지막 날(미국 설날) — 그 뒤는 /calendar. 만화 글의 주소와 같은 날. */
const TOON_YEAR_PAGE_UNTIL = '2027-02-06'

/** Sentences under the tarot and planet comics when all posts lead to one page (post_goal). */
export const TOON_GOAL_TEMPLATES: Record<
  'tarot' | 'sky',
  Record<'year' | 'month', readonly [string, string]>
> = {
  tarot: {
    year: [
      'One card does one day. A free first look at your 2027, from your birth date:',
      'Put the deck down for a minute. A free first look at your 2027:',
    ],
    month: [
      'One card does one day. Your whole month, day by day, free:',
      'Put the deck down for a minute. Your own month is here, free:',
    ],
  },
  sky: {
    year: [
      'Your first key weeks of 2027, with real dates, from your birth date, free:',
      'Your birth chart next to the year 2027, a free first look:',
    ],
    month: [
      'Your own month from your birth chart, with a reason for every day, free:',
      'Which day is good for what, from your birth date, free:',
    ],
  },
}

/**
 * 만화 시리즈 → 무료 페이지. goal_own: tarot 오늘의 카드 · sky 궁합 · animals 새해 전 /2027, 뒤 /calendar.
 * goal_year · goal_calendar: 셋 다 그 페이지 (2027 이 닫혀 있거나 지났으면 /calendar).
 */
function toonLinkTarget(series: ToonSeries, date: string, goal: PostGoal): SelfLinkTarget {
  const campaign = `toon_${series}`
  const yearOpen = date <= TOON_YEAR_PAGE_UNTIL && y2027PreviewLinkOn()
  if (series === 'animals') {
    return goal !== 'goal_calendar' && yearOpen
      ? { path: Y2027_SELF_LINK_PATH, campaign, series: 'y2027' }
      : { path: SELF_LINK_PATHS.calendar, campaign, category: 'calendar' }
  }
  if (goal === 'goal_own') {
    const category = series === 'tarot' ? 'tarot' : 'compatibility'
    return { path: SELF_LINK_PATHS[category], campaign, category }
  }
  const year = goal === 'goal_year' && yearOpen
  return {
    path: year ? Y2027_SELF_LINK_PATH : SELF_LINK_PATHS.calendar,
    campaign,
    says: TOON_GOAL_TEMPLATES[series][year ? 'year' : 'month'],
  }
}

/** The example card leads to the page that makes the same thing for the reader. */
function productLinkTarget(
  product: ProductCard['product'],
  campaign: string,
  date: string
): SelfLinkTarget {
  const open = product !== 'year' || (date <= TOON_YEAR_PAGE_UNTIL && y2027PreviewLinkOn())
  const shown = open ? product : 'calendar'
  return { path: PRODUCT_PATHS[shown], campaign, says: PRODUCT_REPLIES[shown] }
}

/**
 * 초안 → 링크 대상. week12 slug 'all' 은 /fortune. y2027 은 판매 플래그(YEAR_REPORT_2027)가 꺼져 /2027 이
 * 404 면 예전처럼 /fortune/<동물>(y27_ 캠페인은 그대로). goal 은 만화에만 쓰인다(기본 = 각자 페이지).
 */
export function selfLinkTarget(
  draft: Pick<SocialPostDraft, 'category' | 'series' | 'seriesSlug'> &
    Partial<Pick<SocialPostDraft, 'date' | 'toon' | 'extra'>>,
  goal: PostGoal = 'goal_own'
): SelfLinkTarget {
  if (draft.toon) return toonLinkTarget(draft.toon.series, draft.date ?? '', goal)
  const label = draft.extra?.card ? postLabel({ extra: draft.extra }) : null
  if (label && draft.extra?.card) {
    return productLinkTarget(draft.extra.card.product, label, draft.date ?? '')
  }
  const category = draft.category ?? 'tarot'
  if (draft.series === 'y2027' && y2027PreviewLinkOn()) {
    const slug = (draft.seriesSlug ?? 'all').toLowerCase()
    return {
      path: Y2027_SELF_LINK_PATH,
      campaign: seriesCampaign('y2027', ANIMAL_SLUG_RE.test(slug) ? slug : 'all'),
      series: 'y2027',
    }
  }
  if (draft.series === 'week12' || draft.series === 'y2027') {
    const slug = (draft.seriesSlug ?? 'all').toLowerCase()
    const path = slug !== 'all' && ANIMAL_SLUG_RE.test(slug) ? `/fortune/${slug}` : '/fortune'
    return { path, campaign: seriesCampaign(draft.series, slug), series: draft.series }
  }
  return { path: SELF_LINK_PATHS[category] ?? '/free', campaign: category }
}

/**
 * 무료 페이지 URL + UTM(utm_source=threads · utm_medium=self_reply · utm_campaign=카테고리 또는
 * 시리즈 캠페인 y27_<slug> / wk_<slug>).
 */
export function selfLinkUrl(category: SocialCategory, target?: SelfLinkTarget): string {
  const path = target?.path ?? SELF_LINK_PATHS[category] ?? '/free'
  const q = new URLSearchParams({
    utm_source: 'threads',
    utm_medium: 'self_reply',
    utm_campaign: target?.campaign ?? category,
  })
  return `${siteBase()}${path}?${q.toString()}`
}

function dayHash(dayKey: string): number {
  let h = 0
  for (const ch of dayKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h
}

/** 결정론 문구 — 같은 날·카테고리(·시리즈)는 언제나 같은 문장. */
export function selfLinkText(
  category: SocialCategory,
  dayKey: string,
  target?: SelfLinkTarget
): string {
  const url = selfLinkUrl(category, target)
  if (target?.series && /^\/fortune(?:\/|$)/.test(target.path)) {
    const slug = target.path === '/fortune' ? 'all' : target.path.replace(/^\/fortune\//, '')
    const fixed = SERIES_SLUG_SELF_LINK_TEXT[slug]
    if (fixed) return `${fixed} ${url}`
  }
  const pair = target?.says
    ? target.says
    : target?.series
      ? target.series === 'y2027' && target.path !== Y2027_SELF_LINK_PATH
        ? Y2027_FORTUNE_SELF_LINK_TEMPLATES
        : SERIES_SELF_LINK_TEMPLATES[target.series]
      : (SELF_LINK_TEMPLATES[target?.category ?? category] ?? SELF_LINK_TEMPLATES.saju)
  return `${pair[dayHash(dayKey) % pair.length]} ${url}`
}

/**
 * 공개 문구 검사. URL 은 정확히 하나, 우리 사이트 주소여야 하고, 나머지 문장은 일반 공개 문구
 * 규칙(링크 없음 포함)을 지나야 한다. 문제 목록(빈 배열 = 통과).
 */
export function selfLinkTextProblems(text: string, url: string): string[] {
  const problems: string[] = []
  if (!text.trim() || text.length > MAX_TEXT_CHARS) problems.push('length')
  if (/[\r\n]/.test(text)) problems.push('multiline')
  const parts = text.split(url)
  if (parts.length !== 2) problems.push('url_count')
  if (!url.startsWith(`${siteBase()}/`)) problems.push('foreign_url')
  const rest = parts.join(' ')
  if (URL_OR_DOMAIN_RE.test(rest)) problems.push('extra_url')
  if (HANGUL_RE.test(rest)) problems.push('not_english')
  if (SKY_CLAIM_RE.test(rest)) problems.push('sky_claim')
  if (PERSONAL_PREDICTION_RE.test(rest)) problems.push('personal_prediction')
  if (OFF_PLATFORM_CONTACT_RE.test(rest)) problems.push('off_platform_contact')
  if (/[@#]/.test(rest)) problems.push('mention_or_hashtag')
  if (rest.includes('?')) problems.push('question')
  problems.push(...bannedHits(rest).map((b) => `banned:${b}`))
  return problems
}

// ── 대상 고르기 (순수) ─────────────────────────────────────────────────────────

export interface FirstThreadsPost {
  draft: SocialPostDraft
  variant: SocialVariant
  postId: string
  publishedAt: string
}

/** 그날 Threads 로 발행된 우리 글, 이른 순서(동률은 draft id 순). */
function threadsPosts(drafts: readonly SocialPostDraft[]): FirstThreadsPost[] {
  const out: FirstThreadsPost[] = []
  for (const draft of drafts) {
    for (const v of draft.variants ?? []) {
      if (v.platform !== 'threads') continue
      const postId = (v.externalId ?? '').trim()
      if (!postId || !v.publishedAt || !Number.isFinite(Date.parse(v.publishedAt))) continue
      out.push({ draft, variant: v, postId, publishedAt: v.publishedAt })
    }
  }
  return out.sort(
    (a, b) =>
      Date.parse(a.publishedAt) - Date.parse(b.publishedAt) ||
      (a.draft.id < b.draft.id ? -1 : a.draft.id > b.draft.id ? 1 : 0)
  )
}

/** 그날 Threads 로 발행된 글 중 publishedAt 이 가장 이른 것(동률은 draft id 순). */
export const pickFirstThreadsPost = (drafts: readonly SocialPostDraft[]): FirstThreadsPost | null =>
  threadsPosts(drafts)[0] ?? null

/**
 * The posts of the day that may get a link, in the order they get one: the example card, then the comics from the
 * earliest. Never a written post. A day without both has the older kind of posts: then only the first one.
 */
export function postsForLinks(drafts: readonly SocialPostDraft[]): FirstThreadsPost[] {
  const posts = threadsPosts(drafts).filter((p) => p.draft.extra?.kind !== 'text')
  const cards = posts.filter((p) => p.draft.extra)
  const comics = posts.filter((p) => p.draft.toon)
  return cards.length + comics.length > 0 ? [...cards, ...comics] : posts.slice(0, 1)
}

// ── 기록 ──────────────────────────────────────────────────────────────────────

export interface SelfLinkRecord {
  date: string
  /** Threads 글(우리 글) id — 댓글이 달린 대상 */
  postId: string
  /** 우리 답글 id */
  replyId: string
  draftId: string
  category: SocialCategory
  url: string
  at: string
}

export const selfLinkDayKey = (date: string) => `social:selflink:day:${date}`
/** The n-th reply of a day, 1 to SELF_LINKS_PER_DAY. The first one keeps the old name. */
const selfLinkSlotKey = (date: string, n: number): string =>
  n === 1 ? selfLinkDayKey(date) : `${selfLinkDayKey(date)}:${n}`
export const selfLinkPostKey = (postId: string) => `social:selflink:post:${postId}`
export const selfLinkRecordKey = (date: string) => `social:selflink:rec:${date}`

function asRecord(v: unknown): SelfLinkRecord | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  for (const k of ['date', 'postId', 'replyId', 'draftId', 'category', 'url', 'at']) {
    if (typeof o[k] !== 'string') return null
  }
  return o as unknown as SelfLinkRecord
}

/** 날짜들의 셀프 링크 기록(없는 날은 빠짐). Redis 를 읽지 못하면 빈 Map. */
export async function readSelfLinkRecords(
  dates: readonly string[]
): Promise<Map<string, SelfLinkRecord>> {
  const out = new Map<string, SelfLinkRecord>()
  if (dates.length === 0) return out
  const res = await cacheGetManyResult<unknown>(dates.map(selfLinkRecordKey))
  if (!res.hit || !res.data) return out
  res.data.forEach((v, i) => {
    const r = asRecord(v)
    if (r && r.date === dates[i]) out.set(r.date, r)
  })
  return out
}

// ── 실행 ──────────────────────────────────────────────────────────────────────

export type SelfLinkStatus =
  | 'posted'
  | 'disabled'
  | 'not_configured'
  | 'paused'
  | 'no_post'
  | 'too_old'
  | 'already_done'
  | 'lock_unavailable'
  | 'invalid_text'
  | 'no_token'
  | 'failed'

export interface SelfLinkResult {
  status: SelfLinkStatus
  postId?: string
  replyId?: string
  category?: SocialCategory
  detail?: string
}

interface Chosen {
  post: FirstThreadsPost
  category: SocialCategory
  url: string
  text: string
}

/** What one post would get. */
function replyFor(post: FirstThreadsPost, date: string, goal: PostGoal): Chosen {
  const category = draftCategory(post.draft)
  const target = selfLinkTarget(post.draft, goal)
  return {
    post,
    category,
    url: selfLinkUrl(category, target),
    text: selfLinkText(category, date, target),
  }
}

/**
 * 오늘(date) 우리 Threads 글 하나에 셀프 링크 답글 1개 — 하루 최대 SELF_LINKS_PER_DAY 번(매출 AI가 꺼졌거나
 * 멈췄으면 1번), 글당 1번.
 * 절대 throw 하지 않는다. getDrafts 는 호출자가 넘긴다(발행 크론이 방금 쓴 초안을 다시 읽도록 함수로).
 */
export async function runSelfLinkReply(input: {
  date: string
  now?: Date
  getDrafts: (date: string) => Promise<SocialPostDraft[]>
}): Promise<SelfLinkResult> {
  const now = input.now ?? new Date()
  try {
    if (!selfLinkReplyEnabled()) return { status: 'disabled' }
    const userId = (process.env.THREADS_USER_ID || '').trim()
    if (!userId) return { status: 'not_configured' }

    for (const target of ['threads', 'replies'] as const) {
      const p = await isPaused(target, now)
      if (p.paused) return { status: 'paused', detail: `${target}:${p.by ?? 'unknown'}` }
    }

    const all = postsForLinks(await input.getDrafts(input.date))
    if (all.length === 0) return { status: 'no_post' }
    const fresh = all.filter(
      (p) => now.getTime() - Date.parse(p.publishedAt) <= SELF_LINK_MAX_POST_AGE_MS
    )
    if (fresh.length === 0) return { status: 'too_old', postId: all[0].postId }

    const tried = await cacheGetManyResult<unknown>(all.map((p) => selfLinkPostKey(p.postId)))
    if (!tried.hit || !tried.data) return { status: 'lock_unavailable' }
    const before = new Set(all.filter((_, i) => tried.data![i] !== null).map((p) => p.postId))
    const open = fresh.filter((p) => !before.has(p.postId))
    if (open.length === 0) return { status: 'already_done', postId: fresh[0].postId }

    // one value for the whole day; only the comics ask for it
    const goal: PostGoal = all.some((p) => p.draft.toon) ? await postGoal(input.date) : 'goal_own'
    const said = new Set(
      all.filter((p) => before.has(p.postId)).map((p) => replyFor(p, input.date, goal).text)
    )
    const chosen = open.map((p) => replyFor(p, input.date, goal)).find((c) => !said.has(c.text))
    if (!chosen) return { status: 'already_done', postId: open[0].postId }

    const { post, category, url, text } = chosen
    const problems = selfLinkTextProblems(text, url)
    if (problems.length > 0) {
      logger.error('[social/self-link] template failed public text rules', { category, problems })
      return { status: 'invalid_text', category, detail: problems.join(',') }
    }

    let slot: string | null = null
    const most = (await aiMayAct(now)) ? SELF_LINKS_PER_DAY : 1
    for (let n = 1; n <= most && slot === null; n++) {
      const key = selfLinkSlotKey(input.date, n)
      const mine = await cacheSetNx(key, 'pending', SELF_LINK_DAY_LOCK_TTL_SECONDS)
      if (mine === null) return { status: 'lock_unavailable' }
      if (mine) slot = key
    }
    if (slot === null) return { status: 'already_done', postId: post.postId }
    const day = slot
    const end = (how: string): Promise<boolean> =>
      cacheSet(day, how, SELF_LINK_DAY_LOCK_TTL_SECONDS)

    const postKey = selfLinkPostKey(post.postId)
    const lock = await cacheSetNx(postKey, 'pending', SELF_LINK_POST_LOCK_TTL_SECONDS)
    if (lock !== true) {
      await end('skipped:post_lock')
      return {
        status: lock === null ? 'lock_unavailable' : 'already_done',
        postId: post.postId,
      }
    }

    const token = await getThreadsAccessToken()
    if (!token) {
      await end('failed:no_token')
      return { status: 'no_token', postId: post.postId }
    }
    // 게시 직전 정지 재확인 — 멈췄으면 잠금을 남겨 이 글에는 다시 시도하지 않는다.
    const again = await isPaused('threads')
    if (again.paused) {
      await end('skipped:paused')
      return { status: 'paused', postId: post.postId, detail: `threads:${again.by ?? 'unknown'}` }
    }

    const res = await postThreadsReply({
      userId,
      token,
      replyToId: post.postId,
      text,
      retryDelaysMs: [],
    })
    if (!res.ok) {
      await end(`failed:${res.kind}`)
      await cacheSet(postKey, `failed:${res.kind}`, SELF_LINK_POST_LOCK_TTL_SECONDS)
      logger.warn('[social/self-link] reply failed', {
        date: input.date,
        postId: post.postId,
        kind: res.kind,
        detail: res.detail,
      })
      return { status: 'failed', postId: post.postId, category, detail: res.detail }
    }

    const replyId = res.data.id
    await end(`done:${replyId}`)
    await cacheSet(postKey, `done:${replyId}`, SELF_LINK_POST_LOCK_TTL_SECONDS)
    // the comparison "with a link / without" looks at the first post of a day, so the first reply is enough
    const record: SelfLinkRecord = {
      date: input.date,
      postId: post.postId,
      replyId,
      draftId: post.draft.id,
      category,
      url,
      at: now.toISOString(),
    }
    const recorded =
      day === selfLinkDayKey(input.date)
        ? await cacheSet(selfLinkRecordKey(input.date), record, SELF_LINK_RECORD_TTL_SECONDS)
        : false
    logger.info('[social/self-link] reply posted', {
      date: input.date,
      postId: post.postId,
      replyId,
      category,
      label: postLabel(post.draft),
      recorded,
    })
    return { status: 'posted', postId: post.postId, replyId, category }
  } catch (error) {
    logger.error('[social/self-link] unexpected error', { date: input.date, error })
    return { status: 'failed', detail: 'exception' }
  }
}

// ── 비교 (순수) — 링크 단 날 vs 안 단 날, 그날 첫 Threads 글 성과 ────────────────

export interface SelfLinkDayRow {
  date: string
  postId: string
  hasLink: boolean
  views: number
  likes: number
  replies: number
}

export interface SelfLinkGroup {
  days: number
  medianViews: number
  medianLikes: number
  medianReplies: number
}

export interface SelfLinkComparison {
  withLink: SelfLinkGroup
  withoutLink: SelfLinkGroup
  rows: SelfLinkDayRow[]
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2)
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

function group(rows: SelfLinkDayRow[]): SelfLinkGroup {
  return {
    days: rows.length,
    medianViews: median(rows.map((r) => r.views)),
    medianLikes: median(rows.map((r) => r.likes)),
    medianReplies: median(rows.map((r) => r.replies)),
  }
}

/**
 * 날짜마다 그날 첫 Threads 글(지표가 있는 것만)을 한 행으로 — 기록이 있고 그 글에 단 날은
 * hasLink. 기록은 그날 첫 답글이므로 비교도 "첫 글 vs 첫 글" 로 한다(시간대 편향 제거).
 * replies 에는 우리 셀프 답글 1개가 포함될 수 있다 — 조회수(views)로 판단한다.
 */
export function compareSelfLinkDays(
  all: ReadonlyArray<{ date: string; drafts: readonly SocialPostDraft[] }>,
  records: ReadonlyMap<string, SelfLinkRecord>
): SelfLinkComparison {
  const rows: SelfLinkDayRow[] = []
  for (const { date, drafts } of all) {
    const first = pickFirstThreadsPost(drafts)
    if (!first || !first.variant.metrics) continue
    const m = first.variant.metrics
    rows.push({
      date,
      postId: first.postId,
      hasLink: records.get(date)?.postId === first.postId,
      views: num(m.views),
      likes: num(m.likes),
      replies: num(m.replies),
    })
  }
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  return {
    withLink: group(rows.filter((r) => r.hasLink)),
    withoutLink: group(rows.filter((r) => !r.hasLink)),
    rows,
  }
}

/** 주간 학습 프롬프트용 한 줄씩(두 그룹 모두 2일 이상일 때만). */
export function selfLinkSummaryLines(c: SelfLinkComparison): string[] {
  if (c.withLink.days < 2 || c.withoutLink.days < 2) return []
  const line = (label: string, g: SelfLinkGroup) =>
    `threads first post of the day, ${label}: n=${g.days}, median views ${g.medianViews}, ` +
    `likes ${g.medianLikes}, replies ${g.medianReplies}`
  return [line('self_link_reply=yes', c.withLink), line('self_link_reply=no', c.withoutLink)]
}

// ── 어드민 보기 ────────────────────────────────────────────────────────────────

/** 비교에 쓰는 최근 날짜 수 — 2주 테스트 + 그 전 2주(기준). */
export const SELF_LINK_COMPARE_DAYS = 28

export interface SelfLinkView {
  enabled: boolean
  /** 오늘(ET) 단 기록(없으면 null) */
  today: SelfLinkRecord | null
  withLink: SelfLinkGroup
  withoutLink: SelfLinkGroup
  /** 최근 날짜별 첫 Threads 글(최대 SELF_LINK_COMPARE_DAYS) */
  rows: SelfLinkDayRow[]
}

/** 인사이트 화면용 — 최근 28일 첫 Threads 글 비교 + 오늘 기록. Redis 를 못 읽으면 기록 없음으로. */
export async function buildSelfLinkView(
  all: ReadonlyArray<{ date: string; drafts: readonly SocialPostDraft[] }>,
  today: string
): Promise<SelfLinkView> {
  const recent = [...all]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, SELF_LINK_COMPARE_DAYS)
  const dates = [...new Set([today, ...recent.map((d) => d.date)])]
  const records = await readSelfLinkRecords(dates).catch(() => new Map<string, SelfLinkRecord>())
  const c = compareSelfLinkDays(recent, records)
  return {
    enabled: selfLinkReplyEnabled(),
    today: records.get(today) ?? null,
    withLink: c.withLink,
    withoutLink: c.withoutLink,
    rows: c.rows,
  }
}
