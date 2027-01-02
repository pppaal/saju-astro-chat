// src/lib/social/threadsAccount.ts
//
// Threads 계정 단위 지표 — 하루 한 번(social-insights 크론) 팔로워 수와 최근 24시간 링크
// 클릭(링크별)을 읽어 그 ET 소셜 하루의 스냅샷으로 저장한다. 게시물 지표(insights.ts)와
// 달리 계정 전체 숫자라, "Threads 가 사이트로 사람을 보냈나"·"팔로워가 늘었나"를 날짜별로 본다.
// 어드민 소셜 페이지와 주간 브리핑(weeklyBrief.ts)이 읽는다. 서버 전용, 읽기만(게시·답글 없음).
//
// API: GET /{threads-user-id}/threads_insights (threads_manage_insights — 이미 받은 권한).
//   - clicks: since/until(Unix 초) 범위의 링크 클릭. 응답은 link_total_values[{link_url,value}]
//     (링크별) 또는 total_value.value.
//   - followers_count: total_value.value. since/until 을 받지 않는다고 알려져 있어 따로 묻는다.
// 두 지표의 정확한 모양은 이 환경에서 Meta 문서를 열 수 없어 UNVERIFIED — 어느 모양이든
// 읽고, 못 읽으면 null 로 둔다(0 으로 지어내지 않는다). 한쪽이 실패해도 다른 쪽은 저장한다.
//
// 저장: Redis `social:threads:account:{YYYY-MM-DD}`(ET 하루) TTL 60일. 같은 날 다시 돌면 덮어쓴다
// (하루 1개 — 크론 중복 배달에도 스냅샷은 하나).

import { cacheGetMany, cacheSet } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { recentSocialDayKeys, socialDayKey } from './dayKey'
import { thrownText, withoutToken } from './metaText'
import { getThreadsAccessToken } from './threadsToken'

const GRAPH = 'https://graph.threads.net/v1.0'
export const THREADS_ACCOUNT_KEY = (day: string) => `social:threads:account:${day}`
export const THREADS_ACCOUNT_TTL_SECONDS = 60 * 86400
/** 링크별 클릭은 상위 몇 개만 저장 */
const MAX_LINKS = 10
const LINK_MAX_CHARS = 200

export interface ThreadsLinkClicks {
  url: string
  clicks: number
}

export interface ThreadsAccountSnapshot {
  /** ET 소셜 하루 */
  date: string
  fetchedAt: string
  /** 팔로워 수 — 못 읽으면 null */
  followers: number | null
  /** 최근 24시간 링크 클릭 합계 — 못 읽으면 null */
  clicks: number | null
  /** 링크별(많은 순, 최대 10개) */
  clicksByLink: ThreadsLinkClicks[]
}

interface ThreadsInsightEntry {
  name?: string
  values?: Array<{ value?: number }>
  total_value?: { value?: number }
  link_total_values?: Array<{ link_url?: unknown; value?: unknown }>
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null
}

/** http(s) 링크만, 200자로 자른다(쿼리 포함 — utm 꼬리표가 어떤 링크였는지 보여 준다). */
function cleanLink(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (!/^https?:\/\//i.test(s)) return null
  return s.length > LINK_MAX_CHARS ? s.slice(0, LINK_MAX_CHARS) : s
}

/** clicks 항목 → 합계 + 링크별. 항목이 없으면 null. */
export function parseThreadsClicks(
  entries: ThreadsInsightEntry[]
): { total: number; byLink: ThreadsLinkClicks[] } | null {
  const entry = entries.find((e) => e?.name === 'clicks')
  if (!entry) return null
  const byLink: ThreadsLinkClicks[] = []
  if (Array.isArray(entry.link_total_values)) {
    const merged = new Map<string, number>()
    for (const l of entry.link_total_values) {
      const url = cleanLink(l?.link_url)
      const value = num(l?.value)
      if (!url || value === null) continue
      merged.set(url, (merged.get(url) ?? 0) + value)
    }
    for (const [url, clicks] of merged) byLink.push({ url, clicks })
    byLink.sort((a, b) => b.clicks - a.clicks || (a.url < b.url ? -1 : 1))
  }
  const linkSum = byLink.reduce((s, l) => s + l.clicks, 0)
  const total =
    num(entry.total_value?.value) ??
    (Array.isArray(entry.values)
      ? entry.values.reduce((s, x) => s + (num(x?.value) ?? 0), 0)
      : null) ??
    (Array.isArray(entry.link_total_values) ? linkSum : null)
  if (total === null) return null
  return { total: Math.max(total, linkSum), byLink: byLink.slice(0, MAX_LINKS) }
}

/** followers_count 항목 → 수. 없으면 null. */
export function parseThreadsFollowers(entries: ThreadsInsightEntry[]): number | null {
  const entry = entries.find((e) => e?.name === 'followers_count')
  if (!entry) return null
  return num(entry.total_value?.value) ?? num(entry.values?.[entry.values.length - 1]?.value)
}

async function userInsights(
  userId: string,
  token: string,
  query: string
): Promise<{ ok: true; data: ThreadsInsightEntry[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `${GRAPH}/${encodeURIComponent(userId)}/threads_insights?${query}&access_token=${encodeURIComponent(token)}`,
      { cache: 'no-store' }
    )
    const body = (await res.json().catch(() => null)) as {
      data?: ThreadsInsightEntry[]
      error?: { message?: string }
    } | null
    if (res.ok && Array.isArray(body?.data)) return { ok: true, data: body.data }
    return { ok: false, error: withoutToken(body?.error?.message || `HTTP ${res.status}`, token) }
  } catch (error) {
    return { ok: false, error: thrownText(error, token, 'network_error') }
  }
}

/** THREADS_USER_ID + 토큰이 있는가 (env 기준 — 토큰은 Redis 갱신본이 우선). */
export function threadsAccountConfigured(): boolean {
  return (
    (process.env.THREADS_USER_ID || '').trim() !== '' &&
    (process.env.THREADS_ACCESS_TOKEN || '').trim() !== ''
  )
}

export type ThreadsAccountResult =
  | { status: 'stored'; snapshot: ThreadsAccountSnapshot; errors: string[] }
  | { status: 'not_configured' }
  | { status: 'no_data'; errors: string[] }
  | { status: 'store_failed'; snapshot: ThreadsAccountSnapshot; errors: string[] }

/**
 * 오늘(ET) 계정 스냅샷 1개를 읽어 저장한다. 클릭 = now 이전 24시간. 둘 다 못 읽으면 저장하지
 * 않는다(no_data — 0 으로 지어내지 않는다).
 */
export async function snapshotThreadsAccount(
  now: Date = new Date()
): Promise<ThreadsAccountResult> {
  const userId = (process.env.THREADS_USER_ID || '').trim()
  if (!userId) return { status: 'not_configured' }
  const token = await getThreadsAccessToken()
  if (!token) return { status: 'not_configured' }

  const until = Math.floor(now.getTime() / 1000)
  const since = until - 86400
  const [clicksRes, followersRes] = await Promise.all([
    userInsights(userId, token, `metric=clicks&since=${since}&until=${until}`),
    userInsights(userId, token, 'metric=followers_count'),
  ])
  const errors: string[] = []
  const clicks = clicksRes.ok ? parseThreadsClicks(clicksRes.data) : null
  if (!clicksRes.ok) errors.push(`clicks: ${clicksRes.error.slice(0, 160)}`)
  const followers = followersRes.ok ? parseThreadsFollowers(followersRes.data) : null
  if (!followersRes.ok) errors.push(`followers_count: ${followersRes.error.slice(0, 160)}`)

  if (clicks === null && followers === null) {
    logger.warn('[social/threads-account] no account metrics', { errors })
    return { status: 'no_data', errors }
  }
  const snapshot: ThreadsAccountSnapshot = {
    date: socialDayKey(now),
    fetchedAt: now.toISOString(),
    followers,
    clicks: clicks?.total ?? null,
    clicksByLink: clicks?.byLink ?? [],
  }
  const stored = await cacheSet(
    THREADS_ACCOUNT_KEY(snapshot.date),
    snapshot,
    THREADS_ACCOUNT_TTL_SECONDS
  )
  if (!stored) {
    logger.warn('[social/threads-account] snapshot store failed', { date: snapshot.date })
    return { status: 'store_failed', snapshot, errors }
  }
  logger.info('[social/threads-account] snapshot stored', {
    date: snapshot.date,
    followers: snapshot.followers,
    clicks: snapshot.clicks,
    links: snapshot.clicksByLink.length,
  })
  return { status: 'stored', snapshot, errors }
}

function coerceSnapshot(raw: unknown, date: string): ThreadsAccountSnapshot | null {
  let v = raw
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return null
    }
  }
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const links = Array.isArray(o.clicksByLink) ? o.clicksByLink : []
  return {
    date: typeof o.date === 'string' ? o.date : date,
    fetchedAt: typeof o.fetchedAt === 'string' ? o.fetchedAt : '',
    followers: num(o.followers),
    clicks: num(o.clicks),
    clicksByLink: links
      .map((l) => {
        const x = (l ?? {}) as Record<string, unknown>
        const url = cleanLink(x.url)
        const clicks = num(x.clicks)
        return url && clicks !== null ? { url, clicks } : null
      })
      .filter((l): l is ThreadsLinkClicks => l !== null)
      .slice(0, MAX_LINKS),
  }
}

/** 최근 N 소셜 하루의 스냅샷(최신 먼저, 없는 날은 빠짐). 읽기 실패는 빈 배열. */
export async function readThreadsAccountSnapshots(
  days: number,
  now: Date = new Date()
): Promise<ThreadsAccountSnapshot[]> {
  const dates = recentSocialDayKeys(Math.max(1, Math.min(60, Math.floor(days))), now)
  try {
    const raw = await cacheGetMany<unknown>(dates.map(THREADS_ACCOUNT_KEY))
    return dates
      .map((d, i) => coerceSnapshot(raw[i], d))
      .filter((s): s is ThreadsAccountSnapshot => s !== null)
  } catch (error) {
    logger.warn('[social/threads-account] snapshots unreadable', {
      error: error instanceof Error ? error.message : 'unknown',
    })
    return []
  }
}
