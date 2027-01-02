// src/lib/social/insights.ts
//
// 게시물 성과 수집(Threads·Instagram) — 각 플랫폼 insights API 로 조회수/
// 좋아요 등을 읽어 초안 variant 에 저장한다. 지표는 Threads 형태
// (views/likes/replies/reposts/quotes)로 통일하고 IG 는 거기 매핑한다
// (comments→replies, shares→reposts). IG 는 여기에 도달(reach)·저장(saved)과, 피드
// 게시물이면 프로필 링크 탭(profile_activity 의 BIO_LINK_CLICKED)을 더한다. 서버 전용.
//
// IG 요청은 미디어 종류별(이미지·캐러셀·릴스)로 따로 정한다 — 한 요청에 그 종류가 지원하지
// 않는 지표가 하나라도 있으면 Meta 가 요청 전체를 거절하기 때문. 폴백 순서:
//   종류별 전체(full) → 예전부터 쓰던 4개(core: views·likes·comments·shares) →
//   기본 필드(basic: like_count·comments_count). 프로필 링크 탭은 별도 요청(breakdown)이라
//   실패해도 나머지 지표는 남는다. 지표 이름은 igVersion.ts 의 API 버전 기준이며, Meta 문서를
//   이 환경에서 열 수 없어 UNVERIFIED — 실패해도 폴백이 받아낸다(docs/social/GROWTH_MONTH.md §8).
//
// 요구 권한: Threads 는 threads_manage_insights, IG 는
// instagram_business_manage_insights. 없으면 Meta 가 permission 에러를 주는데
// (IG 는 그 경우 like_count/comments_count 기본 필드로 폴백), 그대로 삼키지
// 않고 에러 메시지를 올려 어드민 UI 가 "권한 추가 필요"를 안내할 수 있게 한다.
//
// 저장은 mutateDrafts(날짜 락 + 최신값 재조회) 안에서 metrics 필드만 병합한다 —
// 발행 크론이 같은 날짜 초안에 발행 기록을 쓰는 중이어도 덮어쓰지 않는다.
// 주간 학습 루프(learn.ts)가 이 지표를 읽는다.

import { logger } from '@/lib/logger'
import { getThreadsAccessToken } from './threadsToken'
import { getIgAccessToken } from './igToken'
import { igGraph } from './igVersion'
import { thrownText, withoutToken } from './metaText'
import { getDrafts, mutateDrafts } from './draftStore'
import { classifyMetaError } from './replies/classify'
import {
  draftCategory,
  type SocialPostDraft,
  type SocialPostMetrics,
  type SocialVariant,
} from './types'

const GRAPH = 'https://graph.threads.net/v1.0'
const METRICS = 'views,likes,replies,reposts,quotes' as const

/** IG 미디어 종류 — variant.mediaKind(발행기가 기록) 기준. 구버전·텍스트는 unknown. */
export type IgMediaKind = 'image' | 'carousel' | 'reel' | 'unknown'

/** 예전부터 쓰던(동작 확인된) 4개 — 종류별 요청이 거절될 때의 폴백. */
export const IG_CORE_METRICS: readonly string[] = ['views', 'likes', 'comments', 'shares']

/**
 * 종류별 요청 지표 (UNVERIFIED). 지금은 네 종류가 같은 목록이지만 따로 둔다 — 한
 * 종류에서 거절되는 지표가 생기면 그 종류만 고치면 되고, 실행 중 거절된 종류는 memo 가 core 로
 * 돌린다. 프로필 링크 탭(profile_activity)은 breakdown 이 붙는 별도 요청이고 피드만 묻는다.
 */
export const IG_METRICS_BY_KIND: Record<IgMediaKind, readonly string[]> = {
  image: ['views', 'reach', 'likes', 'comments', 'shares', 'saved'],
  carousel: ['views', 'reach', 'likes', 'comments', 'shares', 'saved'],
  reel: ['views', 'reach', 'likes', 'comments', 'shares', 'saved'],
  unknown: ['views', 'reach', 'likes', 'comments', 'shares', 'saved'],
}

/** profile_activity(프로필 링크 탭)를 묻는 종류 — 릴스는 이 지표를 지원하지 않는다. */
const IG_TAPS_KINDS: ReadonlySet<IgMediaKind> = new Set<IgMediaKind>(['image', 'carousel'])

export function igMediaKindOf(kind: string | undefined): IgMediaKind {
  return kind === 'image' || kind === 'carousel' || kind === 'reel' ? kind : 'unknown'
}

/**
 * 한 번의 수집 실행 동안 기억하는 것 — 같은 실패를 게시물마다 되풀이하지 않게.
 *   - coreOnly: 종류별 전체 요청이 거절되고 core 가 성공한 종류(다음 게시물은 core 부터)
 *   - tapsUnsupported: profile_activity 요청이 거절됐다(이번 실행에서는 다시 묻지 않는다)
 * "거절" 은 지표·파라미터·권한 오류(4xx)만이다. 429·5xx·네트워크 오류·Graph 요청 한도(코드
 * 4/17/32/613/800xx)는 그 게시물만 건너뛰고 memo 에 남기지 않는다 — 한 번의 일시 오류가 이번
 * 실행의 나머지 게시물에서 도달·저장·링크 탭을 지우지 않게.
 */
export interface IgFetchMemo {
  coreOnly: Set<IgMediaKind>
  tapsUnsupported: boolean
}

export function newIgFetchMemo(): IgFetchMemo {
  return { coreOnly: new Set<IgMediaKind>(), tapsUnsupported: false }
}

/** insights 수집이 가능한 설정인가 (Threads 또는 IG 토큰 존재 — env 기준). */
export function insightsConfigured(): boolean {
  return (
    (process.env.THREADS_ACCESS_TOKEN || '').trim() !== '' ||
    (process.env.IG_ACCESS_TOKEN || '').trim() !== ''
  )
}

// insights 응답 — metric 별로 values[] 또는 total_value 로 온다. breakdown 을 요청하면
// total_value.breakdowns[].results[] 에 차원값별 수치가 온다.
export interface InsightEntry {
  name?: string
  values?: Array<{ value?: number }>
  total_value?: {
    value?: number
    breakdowns?: Array<{
      dimension_keys?: string[]
      results?: Array<{ dimension_values?: unknown[]; value?: number }>
    }>
  }
}

function entryValue(entries: InsightEntry[], name: string): number | undefined {
  const entry = entries.find((e) => e.name === name)
  if (!entry) return undefined
  const v = entry.total_value?.value ?? entry.values?.[0]?.value
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined
}

/**
 * profile_activity(breakdown=action_type) 응답에서 BIO_LINK_CLICKED 수. 항목이 없으면 null
 * (모름). 항목은 있는데 그 차원이 없으면 0 — Meta 는 0 인 차원을 빼고 준다.
 */
export function parseProfileLinkTaps(entries: InsightEntry[]): number | null {
  const entry = entries.find((e) => e.name === 'profile_activity')
  if (!entry) return null
  const breakdowns = entry.total_value?.breakdowns
  if (!Array.isArray(breakdowns)) return entry.total_value?.value === 0 ? 0 : null
  for (const b of breakdowns) {
    for (const r of b?.results ?? []) {
      const dims = Array.isArray(r?.dimension_values) ? r.dimension_values : []
      if (dims.some((d) => typeof d === 'string' && d.toUpperCase() === 'BIO_LINK_CLICKED')) {
        const v = r.value
        return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0
      }
    }
  }
  return 0
}

/** 발행 URL(threads.net/t/{id}) 폴백에서 media id 추출 — 구버전 초안용. */
export function mediaIdFromUrl(url: string | undefined): string | null {
  if (!url) return null
  const m = url.match(/\/t\/([A-Za-z0-9_-]+)\/?$/)
  return m ? m[1] : null
}

/** 단일 미디어의 insights 조회. 실패 시 에러 메시지를 문자열로 돌려준다. */
export async function fetchThreadsInsights(
  mediaId: string
): Promise<{ metrics: SocialPostMetrics } | { error: string }> {
  const t = await getThreadsAccessToken()
  if (!t) return { error: 'not_configured' }
  try {
    const res = await fetch(
      `${GRAPH}/${encodeURIComponent(mediaId)}/insights?metric=${METRICS}&access_token=${encodeURIComponent(t)}`,
      { cache: 'no-store' }
    )
    const body = (await res.json().catch(() => null)) as {
      data?: InsightEntry[]
      error?: { message?: string; code?: number }
    } | null
    if (!res.ok || !body?.data) {
      const msg = body?.error?.message || `HTTP ${res.status}`
      return { error: withoutToken(msg, t) }
    }
    // No views in the answer: not known. Never a 0 that was not read.
    if (!body.data.some((e) => e.name === 'views')) return { error: 'no_views' }
    const read = (name: string): number => {
      const entry = body.data!.find((e) => e.name === name)
      if (!entry) return 0
      const v = entry.total_value?.value ?? entry.values?.[0]?.value
      return typeof v === 'number' ? v : 0
    }
    return {
      metrics: {
        views: read('views'),
        likes: read('likes'),
        replies: read('replies'),
        reposts: read('reposts'),
        quotes: read('quotes'),
        fetchedAt: new Date().toISOString(),
      },
    }
  } catch (error) {
    logger.warn('[social/insights] fetch failed', { mediaId, error })
    return { error: thrownText(error, t, 'network_error') }
  }
}

/**
 * rejected: 요청 자체가 거절됐다(지원 안 되는 지표·파라미터·권한 — 다시 물어도 같다).
 * false 면 일시 오류(429·5xx·네트워크·요청 한도)라 이번 게시물만 포기한다.
 */
type IgCall = { ok: true; data: InsightEntry[] } | { ok: false; error: string; rejected: boolean }

async function igInsightsCall(
  mediaId: string,
  metrics: readonly string[],
  token: string,
  extraQuery = ''
): Promise<IgCall> {
  try {
    const res = await fetch(
      `${igGraph()}/${encodeURIComponent(mediaId)}/insights?metric=${metrics.join(',')}${extraQuery}&access_token=${encodeURIComponent(token)}`,
      { cache: 'no-store' }
    )
    const body = (await res.json().catch(() => null)) as {
      data?: InsightEntry[]
      error?: { message?: string; code?: number }
    } | null
    if (res.ok && Array.isArray(body?.data)) return { ok: true, data: body.data }
    // 200 인데 data 가 없으면(이상 응답) 일시 오류로 본다.
    const kind = res.ok ? 'transient' : classifyMetaError(res.status, body).kind
    return {
      ok: false,
      error: withoutToken(body?.error?.message || `HTTP ${res.status}`, token),
      rejected: kind === 'permanent' || kind === 'permission' || kind === 'token',
    }
  } catch (error) {
    return {
      ok: false,
      error: thrownText(error, token, 'network_error'),
      rejected: false,
    }
  }
}

/**
 * 단일 IG 미디어의 insights 조회 — Threads 지표 형태로 매핑(comments→replies,
 * shares→reposts, quotes 없음) + 도달·저장·(피드면) 프로필 링크 탭.
 * 폴백: 종류별 전체 → core 4개 → like_count/comments_count 기본 필드(insights 권한이 없어도
 * instagram_business_basic 만으로 읽힌다). 어느 단계가 성공했는지 metricSet 에 남긴다.
 */
export async function fetchIgInsights(
  mediaId: string,
  kind: IgMediaKind = 'unknown',
  memo: IgFetchMemo = newIgFetchMemo()
): Promise<{ metrics: SocialPostMetrics } | { error: string }> {
  const t = await getIgAccessToken()
  if (!t) return { error: 'not_configured' }
  try {
    let firstError: string | null = null
    let fullRejected = false
    let entries: InsightEntry[] | null = null
    let metricSet: 'full' | 'core' = 'core'
    if (!memo.coreOnly.has(kind)) {
      const full = await igInsightsCall(mediaId, IG_METRICS_BY_KIND[kind], t)
      if (full.ok) {
        entries = full.data
        metricSet = 'full'
      } else {
        firstError = full.error
        fullRejected = full.rejected
      }
    }
    if (!entries) {
      const core = await igInsightsCall(mediaId, IG_CORE_METRICS, t)
      if (core.ok) {
        entries = core.data
        // 전체가 거절되고 core 가 됐다 = 이 종류에 지원 안 되는 지표가 있다. 이번 실행은 core 부터.
        // 일시 오류(429·5xx·네트워크)였다면 이 게시물만 core 로 두고 기억하지 않는다.
        if (firstError !== null && fullRejected) {
          memo.coreOnly.add(kind)
          logger.warn('[social/insights] ig full metric set rejected — using core', {
            kind,
            error: firstError.slice(0, 200),
          })
        } else if (firstError !== null) {
          logger.warn(
            '[social/insights] ig full metric set failed (transient) — core for this post',
            {
              kind,
              error: firstError.slice(0, 200),
            }
          )
        }
      } else {
        firstError = firstError ?? core.error
      }
    }

    if (entries) {
      const data = entries
      const metrics: SocialPostMetrics = {
        views: entryValue(data, 'views') ?? 0,
        likes: entryValue(data, 'likes') ?? 0,
        replies: entryValue(data, 'comments') ?? 0,
        reposts: entryValue(data, 'shares') ?? 0,
        quotes: 0,
        fetchedAt: new Date().toISOString(),
        metricSet,
      }
      if (metricSet === 'full') {
        const reach = entryValue(data, 'reach')
        const saves = entryValue(data, 'saved')
        if (reach !== undefined) metrics.reach = reach
        if (saves !== undefined) metrics.saves = saves
      }
      if (IG_TAPS_KINDS.has(kind) && !memo.tapsUnsupported) {
        const taps = await igInsightsCall(
          mediaId,
          ['profile_activity'],
          t,
          '&breakdown=action_type'
        )
        if (taps.ok) {
          const n = parseProfileLinkTaps(taps.data)
          if (n !== null) metrics.profileLinkTaps = n
        } else if (taps.rejected) {
          memo.tapsUnsupported = true
          logger.warn('[social/insights] ig profile_activity rejected — skipping link taps', {
            error: taps.error.slice(0, 200),
          })
        } else {
          // 일시 오류 — 이 게시물의 링크 탭만 비우고, 이미 받은 지표는 그대로 저장한다.
          logger.warn(
            '[social/insights] ig profile_activity failed (transient) — no taps this post',
            {
              error: taps.error.slice(0, 200),
            }
          )
        }
      }
      return { metrics }
    }

    // insights 권한/지표 미지원 → 기본 필드 폴백 (조회수는 못 얻지만
    // 좋아요/댓글은 instagram_business_basic 만으로 읽힌다).
    const fbRes = await fetch(
      `${igGraph()}/${encodeURIComponent(mediaId)}?fields=like_count,comments_count&access_token=${encodeURIComponent(t)}`,
      { cache: 'no-store' }
    )
    const fb = (await fbRes.json().catch(() => null)) as {
      like_count?: number
      comments_count?: number
      error?: { message?: string }
    } | null
    if (fbRes.ok && fb && typeof fb.like_count === 'number') {
      return {
        metrics: {
          views: 0,
          likes: fb.like_count,
          replies: fb.comments_count ?? 0,
          reposts: 0,
          quotes: 0,
          fetchedAt: new Date().toISOString(),
          metricSet: 'basic',
        },
      }
    }
    return { error: firstError || withoutToken(fb?.error?.message || `HTTP ${fbRes.status}`, t) }
  } catch (error) {
    logger.warn('[social/insights] ig fetch failed', { mediaId, error })
    return { error: thrownText(error, t, 'network_error') }
  }
}

/** 한 variant 의 새로 수집된 지표 — 병합 키는 (draftId, platform, mediaId). */
export interface FetchedMetrics {
  draftId: string
  platform: 'threads' | 'instagram'
  mediaId: string
  metrics: SocialPostMetrics
}

/** variant 의 insights 조회 키 — externalId, 없으면(구버전) Threads URL 의 media id. */
function variantMediaId(v: SocialVariant): string | null {
  return v.externalId || mediaIdFromUrl(v.publishedUrl)
}

const IG_EXTRA_KEYS = ['reach', 'saves', 'profileLinkTaps'] as const

/**
 * 새 수집값에 IG 선택 지표(도달·저장·프로필 링크 탭)가 없으면 이전 값을 이어 받는다 — 일시적인
 * 거절로 core/basic 폴백이 된 날 이미 모은 도달·저장이 사라지지 않게. 새 값이 있으면 새 값.
 */
export function carryIgExtras(
  prev: SocialPostMetrics | undefined,
  next: SocialPostMetrics
): SocialPostMetrics {
  if (!prev) return next
  const out: SocialPostMetrics = { ...next }
  for (const k of IG_EXTRA_KEYS) {
    if (out[k] === undefined && typeof prev[k] === 'number') out[k] = prev[k]
  }
  return out
}

/**
 * 수집한 metrics 를 최신 상태에 *metrics 필드만* 병합한다(플랫폼 + media id 일치하는
 * variant 만). variant 통째 교체는 하지 않는다 — 수집하는 사이 발행 크론이 다른
 * variant 에 externalId 를 기록했다면 그 기록이 살아남아야 한다(재발행 방지). 더 최근에
 * 수집된 값이 이미 있으면 그대로 둔다. 바뀐 게 없으면 null(쓰기 없음).
 */
export function mergeFetchedMetrics(
  fresh: SocialPostDraft[],
  fetched: FetchedMetrics[]
): { drafts: SocialPostDraft[]; applied: number } | null {
  let applied = 0
  const drafts = fresh.map((d) => {
    const mine = fetched.filter((f) => f.draftId === d.id)
    if (mine.length === 0) return d
    let changed = false
    const variants = d.variants.map((v) => {
      if (v.platform !== 'threads' && v.platform !== 'instagram') return v
      const id = variantMediaId(v)
      const hit = id ? mine.find((f) => f.platform === v.platform && f.mediaId === id) : undefined
      if (!hit) return v
      if (v.metrics && v.metrics.fetchedAt > hit.metrics.fetchedAt) return v
      changed = true
      applied += 1
      return { ...v, metrics: carryIgExtras(v.metrics, hit.metrics) }
    })
    return changed ? { ...d, variants } : d
  })
  return applied > 0 ? { drafts, applied } : null
}

/**
 * 한 날짜의 발행된 Threads·IG variant 들의 metrics 를 갱신해 저장한다.
 * 조회는 락 밖에서(네트워크 왕복이 길다), 저장은 mutateDrafts(날짜 락 + 최신값 재조회)
 * 안에서 metrics 만 병합한다. 갱신된 초안 배열과 (있다면) 첫 에러 메시지를 돌려준다.
 * 저장이 실패하면(락 경합 등) updated=0, firstError='metrics_save_failed'.
 */
export async function refreshMetricsForDate(
  date: string,
  opts: { igMemo?: IgFetchMemo } = {}
): Promise<{ drafts: SocialPostDraft[]; updated: number; firstError: string | null }> {
  const drafts = await getDrafts(date)
  const fetched: FetchedMetrics[] = []
  let firstError: string | null = null
  const igMemo = opts.igMemo ?? newIgFetchMemo()

  for (const draft of drafts) {
    for (const v of draft.variants) {
      if (v.platform !== 'threads' && v.platform !== 'instagram') continue
      const mediaId = variantMediaId(v)
      if (!mediaId) continue
      const result =
        v.platform === 'threads'
          ? await fetchThreadsInsights(mediaId)
          : await fetchIgInsights(mediaId, igMediaKindOf(v.mediaKind), igMemo)
      if ('metrics' in result) {
        fetched.push({ draftId: draft.id, platform: v.platform, mediaId, metrics: result.metrics })
      } else if (!firstError && result.error !== 'not_configured') {
        firstError = result.error
      }
    }
  }

  if (fetched.length === 0) return { drafts, updated: 0, firstError }

  // mutateDrafts 가 null 인 경우는 둘: mutator 가 "바꿀 것 없음"(null)을 줬거나(전부 더
  // 최신 값이 이미 있음), 락 경합/최신값 읽기 실패로 mutator 가 아예 못 돌았거나.
  const box: { seen: SocialPostDraft[] | null; applied: number } = { seen: null, applied: 0 }
  const saved = await mutateDrafts(date, (fresh) => {
    box.seen = fresh
    const merged = mergeFetchedMetrics(fresh, fetched)
    box.applied = merged?.applied ?? 0
    return merged ? merged.drafts : null
  })
  if (saved) return { drafts: saved, updated: box.applied, firstError }
  if (box.seen) return { drafts: box.seen, updated: 0, firstError }
  logger.warn('[social/insights] metrics save failed', { date, fetched: fetched.length })
  return { drafts, updated: 0, firstError: firstError ?? 'metrics_save_failed' }
}

/** 전체(인덱스된 날짜) 성과 요약 — 저장된 metrics 만 집계, 외부 호출 없음. */
export interface SocialSummary {
  publishedPosts: number
  totalViews: number
  totalLikes: number
  totalReplies: number
  totalReposts: number
  /** IG 저장 합계(수집된 게시물만). */
  totalSaves: number
  /** IG 도달 합계(게시물별 고유 계정 수의 합 — 계정 전체 고유 도달이 아니다). */
  totalReach: number
  /** IG 피드 프로필 링크 탭 합계. */
  totalProfileLinkTaps: number
  byCategory: Record<string, { posts: number; views: number; likes: number }>
  best: {
    date: string
    category: string
    hook: string
    views: number
    url?: string
  } | null
}

export function summarizeDrafts(
  all: Array<{ date: string; drafts: SocialPostDraft[] }>
): SocialSummary {
  const summary: SocialSummary = {
    publishedPosts: 0,
    totalViews: 0,
    totalLikes: 0,
    totalReplies: 0,
    totalReposts: 0,
    totalSaves: 0,
    totalReach: 0,
    totalProfileLinkTaps: 0,
    byCategory: {},
    best: null,
  }
  for (const { date, drafts } of all) {
    for (const draft of drafts) {
      for (const v of draft.variants) {
        // 발행 판단: Threads 는 publishedUrl, IG 는 URL 없이 externalId 만 남는다.
        if (v.platform !== 'threads' && v.platform !== 'instagram') continue
        if (!v.publishedUrl && !v.externalId) continue
        summary.publishedPosts += 1
        const cat = draftCategory(draft)
        const bucket = (summary.byCategory[cat] ||= { posts: 0, views: 0, likes: 0 })
        bucket.posts += 1
        if (!v.metrics) continue
        summary.totalViews += v.metrics.views
        summary.totalLikes += v.metrics.likes
        summary.totalReplies += v.metrics.replies
        summary.totalReposts += v.metrics.reposts
        summary.totalSaves += v.metrics.saves ?? 0
        summary.totalReach += v.metrics.reach ?? 0
        summary.totalProfileLinkTaps += v.metrics.profileLinkTaps ?? 0
        bucket.views += v.metrics.views
        bucket.likes += v.metrics.likes
        if (!summary.best || v.metrics.views > summary.best.views) {
          summary.best = {
            date,
            category: cat,
            hook: draft.hook || draft.cardName,
            views: v.metrics.views,
            url: v.publishedUrl,
          }
        }
      }
    }
  }
  return summary
}
