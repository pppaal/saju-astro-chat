// src/lib/social/insights.ts
//
// 게시물 성과 수집(Threads·Instagram) — 각 플랫폼 insights API 로 조회수/
// 좋아요 등을 읽어 초안 variant 에 저장한다. 지표는 Threads 형태
// (views/likes/replies/reposts/quotes)로 통일하고 IG 는 거기 매핑한다
// (comments→replies, shares→reposts). 서버 전용.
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
import { getDrafts, mutateDrafts } from './draftStore'
import {
  draftCategory,
  type SocialPostDraft,
  type SocialPostMetrics,
  type SocialVariant,
} from './types'

const GRAPH = 'https://graph.threads.net/v1.0'
const METRICS = 'views,likes,replies,reposts,quotes' as const
const IG_GRAPH = 'https://graph.instagram.com/v21.0'
const IG_METRICS = 'views,likes,comments,shares' as const

/** insights 수집이 가능한 설정인가 (Threads 또는 IG 토큰 존재 — env 기준). */
export function insightsConfigured(): boolean {
  return (
    (process.env.THREADS_ACCESS_TOKEN || '').trim() !== '' ||
    (process.env.IG_ACCESS_TOKEN || '').trim() !== ''
  )
}

// Threads insights 응답 — metric 별로 values[] 또는 total_value 로 온다.
interface InsightEntry {
  name?: string
  values?: Array<{ value?: number }>
  total_value?: { value?: number }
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
      return { error: msg }
    }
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
    return { error: error instanceof Error ? error.message : 'network_error' }
  }
}

/**
 * 단일 IG 미디어의 insights 조회 — Threads 지표 형태로 매핑(comments→replies,
 * shares→reposts, quotes 없음). insights 권한이 없으면 like_count/
 * comments_count 기본 필드로 폴백해 최소한의 수치는 쌓는다.
 */
export async function fetchIgInsights(
  mediaId: string
): Promise<{ metrics: SocialPostMetrics } | { error: string }> {
  const t = await getIgAccessToken()
  if (!t) return { error: 'not_configured' }
  try {
    const res = await fetch(
      `${IG_GRAPH}/${encodeURIComponent(mediaId)}/insights?metric=${IG_METRICS}&access_token=${encodeURIComponent(t)}`,
      { cache: 'no-store' }
    )
    const body = (await res.json().catch(() => null)) as {
      data?: InsightEntry[]
      error?: { message?: string; code?: number }
    } | null
    if (res.ok && body?.data) {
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
          replies: read('comments'),
          reposts: read('shares'),
          quotes: 0,
          fetchedAt: new Date().toISOString(),
        },
      }
    }

    // insights 권한/지표 미지원 → 기본 필드 폴백 (조회수는 못 얻지만
    // 좋아요/댓글은 instagram_business_basic 만으로 읽힌다).
    const fbRes = await fetch(
      `${IG_GRAPH}/${encodeURIComponent(mediaId)}?fields=like_count,comments_count&access_token=${encodeURIComponent(t)}`,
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
        },
      }
    }
    return { error: body?.error?.message || fb?.error?.message || `HTTP ${res.status}` }
  } catch (error) {
    logger.warn('[social/insights] ig fetch failed', { mediaId, error })
    return { error: error instanceof Error ? error.message : 'network_error' }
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
      return { ...v, metrics: hit.metrics }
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
  date: string
): Promise<{ drafts: SocialPostDraft[]; updated: number; firstError: string | null }> {
  const drafts = await getDrafts(date)
  const fetched: FetchedMetrics[] = []
  let firstError: string | null = null

  for (const draft of drafts) {
    for (const v of draft.variants) {
      if (v.platform !== 'threads' && v.platform !== 'instagram') continue
      const mediaId = variantMediaId(v)
      if (!mediaId) continue
      const result =
        v.platform === 'threads'
          ? await fetchThreadsInsights(mediaId)
          : await fetchIgInsights(mediaId)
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
