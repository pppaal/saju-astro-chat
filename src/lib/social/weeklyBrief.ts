// src/lib/social/weeklyBrief.ts
//
// 주간 오너 브리핑 — "이번 주" 카드 한 장: 베스트 글·아쉬운 글(플랫폼별, 도달 대비 공유율),
// 링크 클릭 추세(Threads 계정 링크 클릭 + IG 프로필 링크 탭, 지난주와 비교), Threads 팔로워
// 변화, 광고 후보(boost.ts). 문구는 어드민(한국어)용이고 숫자는 전부 저장된 지표에서 코드가
// 계산한다 — Claude 호출 없음, 외부 호출 없음(Redis 읽기만). 어드민 소셜 페이지
// (GET /api/admin/social/insights)와 주간 학습 크론(social-learn) 응답에 실린다.

import { logger } from '@/lib/logger'
import { pickBoostCandidate, type BoostResult } from './boost'
import { recentSocialDayKeys } from './dayKey'
import { getDrafts } from './draftStore'
import { collectLearningRows, compareByRates, LEARN_MIN_REACH, type LearningRow } from './learn'
import { readThreadsAccountSnapshots, type ThreadsAccountSnapshot } from './threadsAccount'
import type { SocialPostDraft } from './types'

export const BRIEF_DAYS = 7
/** 아쉬운 글은 하루 이상 게시돼 있던 것만 — 막 올라간 글을 "나쁜 글"로 부르지 않게. */
const WORST_MIN_HOURS = 24

export interface BriefPost {
  platform: 'threads' | 'instagram'
  draftId: string
  postId: string
  date: string
  hook: string
  url?: string
  /** IG 도달 또는 Threads 조회수 (비율의 분모) */
  base: number
  baseKind: 'reach' | 'views'
  sharesPer1k: number
  likesPer1k: number
}

export type BriefTrend = 'up' | 'down' | 'flat' | 'unknown'

export interface WeeklyBrief {
  generatedAt: string
  window: { from: string; to: string; days: number }
  postsWithMetrics: number
  best: BriefPost[]
  worst: BriefPost[]
  linkClicks: {
    threadsThisWeek: number | null
    threadsLastWeek: number | null
    igTapsThisWeek: number | null
    igTapsLastWeek: number | null
    trend: BriefTrend
  }
  followers: { threadsNow: number | null; threadsChange7d: number | null }
  boost: BoostResult
  /** 카드에 그대로 보여 줄 한국어 줄 */
  linesKo: string[]
}

function toBriefPost(r: LearningRow): BriefPost {
  return {
    platform: r.platform,
    draftId: r.draftId,
    postId: r.postId,
    date: r.date,
    hook: r.hook,
    ...(r.url ? { url: r.url } : {}),
    base: r.platform === 'instagram' ? (r.reach ?? 0) : r.views,
    baseKind: r.platform === 'instagram' ? 'reach' : 'views',
    sharesPer1k: r.sharesPer1k ?? 0,
    likesPer1k: r.likesPer1k ?? 0,
  }
}

/** 플랫폼별 베스트(공유율 1위)와 아쉬운 글(24시간 이상 게시된 것 중 꼴찌, 베스트와 다른 글). */
export function bestAndWorst(rows: LearningRow[]): { best: BriefPost[]; worst: BriefPost[] } {
  const best: BriefPost[] = []
  const worst: BriefPost[] = []
  for (const platform of ['instagram', 'threads'] as const) {
    const ranked = rows
      .filter((r) => r.platform === platform && r.sharesPer1k !== null)
      .sort(compareByRates)
    if (ranked.length === 0) continue
    best.push(toBriefPost(ranked[0]))
    const tail = ranked
      .slice(1)
      .filter((r) => r.hoursLive !== null && r.hoursLive >= WORST_MIN_HOURS)
    if (tail.length > 0) worst.push(toBriefPost(tail[tail.length - 1]))
  }
  return { best, worst }
}

function sumOrNull(values: Array<number | null | undefined>): number | null {
  const v = values.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  return v.length === 0 ? null : v.reduce((a, b) => a + b, 0)
}

/** 두 주 모두 값이 있는 출처만 더해 비교. 10% 이내면 flat. */
export function clickTrend(
  thisWeek: Array<number | null>,
  lastWeek: Array<number | null>
): BriefTrend {
  let now = 0
  let before = 0
  let pairs = 0
  for (let i = 0; i < thisWeek.length; i++) {
    const a = thisWeek[i]
    const b = lastWeek[i]
    if (a === null || b === null || a === undefined || b === undefined) continue
    now += a
    before += b
    pairs += 1
  }
  if (pairs === 0) return 'unknown'
  if (now === before) return 'flat'
  if (before === 0) return 'up'
  const ratio = now / before
  if (ratio >= 1.1) return 'up'
  if (ratio <= 0.9) return 'down'
  return 'flat'
}

const fmt = (n: number) => n.toLocaleString('en-US')
const md = (ymd: string) => `${ymd.slice(5, 7)}/${ymd.slice(8, 10)}`
const PLATFORM_KO = { instagram: '인스타그램', threads: '쓰레드' } as const
const TREND_KO: Record<BriefTrend, string> = {
  up: '늘었어요',
  down: '줄었어요',
  flat: '비슷해요',
  unknown: '지난주와 비교할 자료가 아직 없어요',
}

function postLine(label: string, p: BriefPost): string {
  const baseKo = p.baseKind === 'reach' ? '도달' : '조회'
  return `${label} · ${PLATFORM_KO[p.platform]}: "${p.hook}" (${md(p.date)}) — ${baseKo} ${fmt(p.base)}, ${baseKo} 1천당 공유 ${p.sharesPer1k} · 좋아요 ${p.likesPer1k}`
}

const orDash = (n: number | null) => (n === null ? '—' : `${fmt(n)}회`)

/** 순수 조립 — 이번 주·지난주 행, 계정 스냅샷 → 브리핑. */
export function composeWeeklyBrief(input: {
  now: Date
  thisWeekDates: string[]
  lastWeekDates: string[]
  thisWeek: LearningRow[]
  lastWeek: LearningRow[]
  snapshots: ThreadsAccountSnapshot[]
}): WeeklyBrief {
  const { thisWeek, lastWeek, snapshots } = input
  const thisSet = new Set(input.thisWeekDates)
  const lastSet = new Set(input.lastWeekDates)
  const { best, worst } = bestAndWorst(thisWeek)

  const threadsThisWeek = sumOrNull(
    snapshots.filter((s) => thisSet.has(s.date)).map((s) => s.clicks)
  )
  const threadsLastWeek = sumOrNull(
    snapshots.filter((s) => lastSet.has(s.date)).map((s) => s.clicks)
  )
  const igTap = (rows: LearningRow[]) =>
    sumOrNull(rows.filter((r) => r.platform === 'instagram').map((r) => r.profileLinkTaps))
  const igTapsThisWeek = igTap(thisWeek)
  const igTapsLastWeek = igTap(lastWeek)
  const trend = clickTrend([threadsThisWeek, igTapsThisWeek], [threadsLastWeek, igTapsLastWeek])

  // 팔로워: 가장 최근 값 − 7일 전(없으면 이번 주 창의 가장 오래된 값) 값.
  const withFollowers = snapshots
    .filter((s) => s.followers !== null)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
  const latest = withFollowers[0] ?? null
  const weekAgoKey = input.lastWeekDates[0] ?? null
  const weekAgo =
    withFollowers.find((s) => s.date === weekAgoKey) ??
    [...withFollowers].reverse().find((s) => thisSet.has(s.date) && s !== latest) ??
    null
  const threadsNow = latest?.followers ?? null
  const threadsChange7d =
    latest && weekAgo && latest.followers !== null && weekAgo.followers !== null
      ? latest.followers - weekAgo.followers
      : null

  const boost = pickBoostCandidate(thisWeek)
  const from = input.thisWeekDates[input.thisWeekDates.length - 1] ?? ''
  const to = input.thisWeekDates[0] ?? ''

  const linesKo: string[] = []
  linesKo.push(
    `이번 주(${from ? md(from) : '—'}–${to ? md(to) : '—'} 미국 동부) 지표가 있는 게시물 ${thisWeek.length}개`
  )
  if (best.length === 0) {
    linesKo.push(
      thisWeek.length === 0
        ? '아직 지표가 모인 게시물이 없어요.'
        : `도달(쓰레드는 조회) ${LEARN_MIN_REACH} 이상인 게시물이 없어 베스트·아쉬운 글을 고르지 않았어요.`
    )
  } else {
    for (const p of best) linesKo.push(postLine('베스트', p))
    for (const p of worst) linesKo.push(postLine('아쉬운 글', p))
  }
  linesKo.push(
    `링크 클릭: 쓰레드 ${orDash(threadsThisWeek)} (지난주 ${orDash(threadsLastWeek)}) · 인스타 프로필 링크 탭 ${orDash(igTapsThisWeek)} (지난주 ${orDash(igTapsLastWeek)}) → ${TREND_KO[trend]}`
  )
  if (threadsNow !== null) {
    const delta =
      threadsChange7d === null
        ? ''
        : ` (7일 ${threadsChange7d >= 0 ? '+' : ''}${fmt(threadsChange7d)})`
    linesKo.push(`쓰레드 팔로워 ${fmt(threadsNow)}명${delta}`)
  }
  linesKo.push(...boost.summaryKo)

  return {
    generatedAt: input.now.toISOString(),
    window: { from, to, days: input.thisWeekDates.length },
    postsWithMetrics: thisWeek.length,
    best,
    worst,
    linkClicks: { threadsThisWeek, threadsLastWeek, igTapsThisWeek, igTapsLastWeek, trend },
    followers: { threadsNow, threadsChange7d },
    boost,
    linesKo,
  }
}

/** 저장된 초안 지표 14일 + 계정 스냅샷 14일을 읽어 브리핑을 만든다. */
export async function buildWeeklyBrief(now: Date = new Date()): Promise<WeeklyBrief> {
  const keys = recentSocialDayKeys(BRIEF_DAYS * 2, now)
  const thisWeekDates = keys.slice(0, BRIEF_DAYS)
  const lastWeekDates = keys.slice(BRIEF_DAYS)
  const all = await Promise.all(
    keys.map(async (date) => {
      try {
        return { date, drafts: await getDrafts(date) }
      } catch (error) {
        logger.warn('[social/brief] drafts unreadable', {
          date,
          error: error instanceof Error ? error.message : 'unknown',
        })
        return { date, drafts: [] as SocialPostDraft[] }
      }
    })
  )
  const thisWeekSet = new Set(thisWeekDates)
  const thisWeek = collectLearningRows(all.filter((d) => thisWeekSet.has(d.date)))
  const lastWeek = collectLearningRows(all.filter((d) => !thisWeekSet.has(d.date)))
  const snapshots = await readThreadsAccountSnapshots(BRIEF_DAYS * 2, now)
  return composeWeeklyBrief({ now, thisWeekDates, lastWeekDates, thisWeek, lastWeek, snapshots })
}
