// src/lib/social/status.ts
//
// 소셜 자동화 상태 한 장 — 어드민 소셜 페이지의 상태 패널(GET /api/admin/social/status)과
// 자동화 상태 표(/api/admin/automation-status)가 같이 쓴다. 읽기 전용: Claude·Meta 호출
// 없음, Redis 읽기 몇 번뿐. 비밀값(토큰·키·env 원문)은 담지 않는다 — 숫자·불리언·우리
// 초안에서 센 값, 그리고 F 가 마스킹해 둔 플래그 댓글 발췌만.
//
// 각 구획은 독립적으로 실패한다(Redis 오류 하나가 패널 전체를 500 으로 만들지 않게).
// 서버 전용.

import { logger } from '@/lib/logger'
import type { DirectionView, PauseStateView } from './agent/contract'
import { socialDayKey } from './dayKey'
import { getDirection, toDirectionView } from './direction'
import { getDrafts } from './draftStore'
import { getPlaybook, learningEnabled, type PlaybookBullet } from './learn'
import {
  autoReplyEnabled,
  getReplyStats,
  listFlaggedComments,
  replyDailyLimit,
  type FlaggedComment,
  type ReplyStats,
} from './replies'
import { readForfeit, readPauseState, toPauseStateView } from './pause'
import {
  draftRunsDoneFor,
  duePublishCount,
  platformDailyLimit,
  platformDraftCounts,
  publishedPlatformCount,
  starvedPlatforms,
  type StarvedPlatformCode,
} from './schedule'
import {
  SOCIAL_SPEND_KINDS,
  getSocialBoost,
  getSocialBudget,
  socialBudgetUsd,
  socialMonthKey,
  type SocialBoost,
  type SocialBudget,
} from './spend'
import { activeSeries, socialSeriesEnabled } from './series'
import { toonDay, type ToonMode } from './toon/pipeline/config'
import { waitingToons } from './toon/pipeline/day'
import { toonPlaces } from './toon/pipeline/pick'
import { readStoryStatus, type IgStoryStatus } from './stories'
import { draftAngle, type SocialPostDraft, type SocialSeries } from './types'
import { carouselsPerDay, kineticReelsPerDay } from './visuals'

/** 상태 패널에 보여줄 플래그 댓글 수(최신순). */
export const STATUS_FLAGGED_LIMIT = 20

export interface SocialStatus {
  /** socialDayKey() — America/New_York 소셜 하루 */
  dayKey: string
  budget: SocialBudget
  replies: ReplyStats & { enabled: boolean; dailyLimit: number }
  /** ≤ 20 newest */
  flagged: FlaggedComment[]
  /** 오늘 초안에서 센 값 + 하루 목표(env) */
  visuals: {
    carouselsToday: number
    kineticReelsToday: number
    kenBurnsReelsToday: number
    carouselsPerDay: number
    kineticReelsPerDay: number
  }
  /**
   * vetoed — 한 플랫폼이 보류된 초안 수 (심사 0점 · 안전 검사, SocialPostDraft.vetoed). 0 이면 없음.
   * 두 플랫폼 다 보류된 슬롯은 초안이 없어 여기엔 없다(초안 크론 로그·fill 보고의 vetoedSlots).
   */
  drafts: {
    total: number
    byAngle: { A: number; B: number }
    template: number
    vetoed?: number
    /** 플랫폼별로 나갈 수 있는 초안 수 (schedule.platformDraftCounts). 옛 응답엔 없다. */
    byPlatform?: { instagram: number; threads: number }
    /**
     * 그날 초안 크론이 다 돈 뒤(10:45 UTC~)에도 나갈 초안이 0 건인 플랫폼 — 초안 크론의
     * platform_starved 경보와 같은 판단. 없거나 아직 크론이 남았으면 생략.
     */
    starved?: StarvedPlatformCode[]
  }
  playbook: {
    enabled: boolean
    generatedAt: string | null
    bullets: number
    basedOnPosts: number
    items: Array<Pick<PlaybookBullet, 'kind' | 'text'>>
  }
  schedule: {
    threadsLimit: number
    igLimit: number
    /** 지금까지 목표 — 정지로 포기한 몫(forfeit)을 뺀 값. 크론의 effectiveDue 와 같다. */
    threadsDue: number
    igDue: number
    /** 오늘 정지 때문에 포기한 게시 수 (재개 뒤 따라잡지 않음) */
    threadsForfeited: number
    igForfeited: number
    threadsPublished: number
    igPublished: number
  }
  /** 만화 날이면 스위치와 며칠째인지 — 그날은 예전 글 대신 만화만 올라간다. 아니면 없음. */
  toons?: {
    mode: ToonMode
    day: number
    /** 오너가 눌러야 나가는 오늘 만화 (보류 모드에서만) */
    waiting: Array<{ on: 'instagram' | 'threads'; title: string }>
  }
  /** 일시정지 상태 (pause.ts). 읽지 못하면 readable:false — 게시·답글은 멈춘 것으로 표시. */
  pause: PauseStateView
  /** 이번 주 방향 (direction.ts). 없으면 null. */
  direction: DirectionView | null
  /** 지출 조절기 (spend.ts getSocialBoost) — 읽지 못하면 null. */
  governor?: SocialGovernorView | null
  /** 오늘 시리즈 슬롯 (series.ts) — 없으면 null. */
  seriesToday?: SocialSeries | null
  /**
   * 오늘 IG 스토리 (stories.ts) — 계획·게시·실패 수, 마지막 오류 코드, 프레임별 상태. 피드 수(schedule)와
   * 따로 센다(스토리는 피드 상한에 들어가지 않는다). 읽지 못하면 null. 옛 응답엔 없다.
   */
  stories?: IgStoryStatus | null
}

/** 어드민에 보여줄 조절기 상태 — 목표·오늘 기준선·단계·사유. */
export type SocialGovernorView = Pick<
  SocialBoost,
  | 'boost'
  | 'stage'
  | 'reason'
  | 'setting'
  | 'targetUsd'
  | 'lineUsd'
  | 'stage2LineUsd'
  | 'kindHeadroom'
>

async function safe<T>(what: string, fn: () => Promise<T> | T, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    logger.warn('[social/status] section unavailable', {
      section: what,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return fallback
  }
}

/** 예산을 읽지 못했을 때 — 모드는 off 로 보여준다(모르는 걸 "켜짐"으로 보이지 않게). */
function unknownBudget(now: Date): SocialBudget {
  const budgetUsd = socialBudgetUsd()
  const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate()
  const byKind = Object.fromEntries(SOCIAL_SPEND_KINDS.map((k) => [k, 0])) as SocialBudget['byKind']
  return {
    month: socialMonthKey(now),
    spentUsd: 0,
    budgetUsd,
    mode: 'off',
    todaySpentUsd: 0,
    paceUsd: budgetUsd / days,
    byKind,
    ledger: 'unavailable',
    reason: 'status_unavailable',
    agent: {
      todayUsd: 0,
      dailyCapUsd: 0,
      monthUsd: 0,
      monthlyCapUsd: 0,
      allowed: false,
      reason: 'mode_off',
    },
  }
}

/** 오늘 초안 기준 비주얼·초안 집계 (순수). */
export function countDraftStatus(drafts: SocialPostDraft[]): {
  visuals: Pick<
    SocialStatus['visuals'],
    'carouselsToday' | 'kineticReelsToday' | 'kenBurnsReelsToday'
  >
  drafts: SocialStatus['drafts'] & { byPlatform: { instagram: number; threads: number } }
} {
  let carousels = 0
  let kinetic = 0
  let kenBurns = 0
  let template = 0
  let vetoed = 0
  const byAngle = { A: 0, B: 0 }
  for (const d of drafts) {
    const slides = d.slideImageUrls?.length ?? 0
    if (slides >= 2 && !d.toon) carousels += 1
    if (d.videoUrl) {
      if (d.videoKind === 'kinetic') kinetic += 1
      else kenBurns += 1 // 'kenburns' 또는 구버전(종류 기록 없음) = 카드 줌 릴스
    }
    if (d.copySource === 'template') template += 1
    if (d.vetoed?.instagram || d.vetoed?.threads) vetoed += 1
    byAngle[draftAngle(d)] += 1
  }
  return {
    visuals: {
      carouselsToday: carousels,
      kineticReelsToday: kinetic,
      kenBurnsReelsToday: kenBurns,
    },
    drafts: {
      total: drafts.length,
      byAngle,
      template,
      ...(vetoed ? { vetoed } : {}),
      byPlatform: platformDraftCounts(drafts),
    },
  }
}

/** 소셜 자동화 상태 스냅샷. */
export async function buildSocialStatus(now: Date = new Date()): Promise<SocialStatus> {
  const dayKey = socialDayKey(now)
  const repliesOn = autoReplyEnabled()

  const [budget, drafts, stats, flagged, playbook, pause, direction] = await Promise.all([
    safe('budget', () => getSocialBudget(now), unknownBudget(now)),
    safe('drafts', () => getDrafts(dayKey), [] as SocialPostDraft[]),
    safe('replies', () => getReplyStats(dayKey), {
      dayKey,
      replied: 0,
      skipped: 0,
      flaggedSensitive: 0,
      llmCalls: 0,
    } as ReplyStats),
    safe('flagged', () => listFlaggedComments(STATUS_FLAGGED_LIMIT), [] as FlaggedComment[]),
    safe('playbook', () => getPlaybook(), null),
    safe(
      'pause',
      async () => toPauseStateView(await readPauseState(now)),
      toPauseStateView({ readable: false })
    ),
    safe('direction', async () => toDirectionView(await getDirection(now)), null),
  ])

  const governor = await safe(
    'governor',
    async (): Promise<SocialGovernorView | null> => {
      if (budget.ledger === 'unavailable') return null
      const g = await getSocialBoost(now, budget)
      return {
        boost: g.boost,
        stage: g.stage,
        reason: g.reason,
        setting: g.setting,
        targetUsd: g.targetUsd,
        lineUsd: g.lineUsd,
        stage2LineUsd: g.stage2LineUsd,
        kindHeadroom: g.kindHeadroom,
      }
    },
    null
  )
  const seriesToday = await safe(
    'series',
    () => (socialSeriesEnabled() ? activeSeries(dayKey) : null),
    null
  )
  const stories = await safe('stories', () => readStoryStatus(dayKey, now), null)

  const counted = countDraftStatus(drafts)
  const toons = toonDay(dayKey)
  // 만화 날은 초안이 0건이어도 두 플랫폼 다 빈 것으로 보여 준다(예전 글의 0건은 따로 경보가 있다).
  const starved = !draftRunsDoneFor(dayKey, now)
    ? []
    : starvedPlatforms(counted.drafts.byPlatform, toons ? Infinity : counted.drafts.total)
  const waiting = toons ? await safe('toons.waiting', () => waitingToons(dayKey, now), []) : []
  const placesOf = async (platform: 'threads' | 'instagram') => {
    if (toons) return toonPlaces(dayKey, platform, now)
    const limit = platformDailyLimit(platform)
    return { limit, due: duePublishCount(platform, now, limit) }
  }
  const nothing = { limit: 0, due: 0 }
  const [threads, instagram, threadsForfeited, igForfeited] = await Promise.all([
    safe('places.threads', () => placesOf('threads'), nothing),
    safe('places.instagram', () => placesOf('instagram'), nothing),
    safe('forfeit.threads', () => readForfeit('threads', dayKey), 0),
    safe('forfeit.instagram', () => readForfeit('instagram', dayKey), 0),
  ])

  return {
    dayKey,
    budget,
    replies: {
      ...stats,
      enabled: repliesOn,
      dailyLimit: repliesOn ? replyDailyLimit(budget.mode) : 0,
    },
    flagged: flagged.slice(0, STATUS_FLAGGED_LIMIT),
    visuals: {
      ...counted.visuals,
      carouselsPerDay: await safe('visuals.carousels', () => carouselsPerDay(), 0),
      kineticReelsPerDay: await safe('visuals.reels', () => kineticReelsPerDay(), 0),
    },
    drafts: { ...counted.drafts, ...(starved.length > 0 ? { starved } : {}) },
    playbook: {
      enabled: learningEnabled(),
      generatedAt: playbook?.generatedAt ?? null,
      bullets: playbook?.bullets.length ?? 0,
      basedOnPosts: playbook?.basedOnPosts ?? 0,
      items: (playbook?.bullets ?? []).map((b) => ({ kind: b.kind, text: b.text })),
    },
    schedule: {
      threadsLimit: threads.limit,
      igLimit: instagram.limit,
      threadsDue: Math.max(0, threads.due - threadsForfeited),
      igDue: Math.max(0, instagram.due - igForfeited),
      threadsForfeited,
      igForfeited,
      threadsPublished: publishedPlatformCount(drafts, 'threads'),
      igPublished: publishedPlatformCount(drafts, 'instagram'),
    },
    ...(toons ? { toons: { ...toons, waiting } } : {}),
    pause,
    direction,
    governor,
    seriesToday,
    stories,
  }
}
