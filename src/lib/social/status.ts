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
import { socialDayKey } from './dayKey'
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
import { duePublishCount, platformDailyLimit, publishedPlatformCount } from './schedule'
import {
  SOCIAL_SPEND_KINDS,
  getSocialBudget,
  socialBudgetUsd,
  socialMonthKey,
  type SocialBudget,
} from './spend'
import { draftAngle, type SocialPostDraft } from './types'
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
  drafts: { total: number; byAngle: { A: number; B: number }; template: number }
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
    threadsDue: number
    igDue: number
    threadsPublished: number
    igPublished: number
  }
}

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
  }
}

/** 오늘 초안 기준 비주얼·초안 집계 (순수). */
export function countDraftStatus(drafts: SocialPostDraft[]): {
  visuals: Pick<
    SocialStatus['visuals'],
    'carouselsToday' | 'kineticReelsToday' | 'kenBurnsReelsToday'
  >
  drafts: SocialStatus['drafts']
} {
  let carousels = 0
  let kinetic = 0
  let kenBurns = 0
  let template = 0
  const byAngle = { A: 0, B: 0 }
  for (const d of drafts) {
    const slides = d.slideImageUrls?.length ?? 0
    if (slides >= 2) carousels += 1
    if (d.videoUrl) {
      if (d.videoKind === 'kinetic') kinetic += 1
      else kenBurns += 1 // 'kenburns' 또는 구버전(종류 기록 없음) = 카드 줌 릴스
    }
    if (d.copySource === 'template') template += 1
    byAngle[draftAngle(d)] += 1
  }
  return {
    visuals: {
      carouselsToday: carousels,
      kineticReelsToday: kinetic,
      kenBurnsReelsToday: kenBurns,
    },
    drafts: { total: drafts.length, byAngle, template },
  }
}

/** 소셜 자동화 상태 스냅샷. */
export async function buildSocialStatus(now: Date = new Date()): Promise<SocialStatus> {
  const dayKey = socialDayKey(now)
  const repliesOn = autoReplyEnabled()

  const [budget, drafts, stats, flagged, playbook] = await Promise.all([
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
  ])

  const counted = countDraftStatus(drafts)
  const threadsLimit = platformDailyLimit('threads')
  const igLimit = platformDailyLimit('instagram')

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
    drafts: counted.drafts,
    playbook: {
      enabled: learningEnabled(),
      generatedAt: playbook?.generatedAt ?? null,
      bullets: playbook?.bullets.length ?? 0,
      basedOnPosts: playbook?.basedOnPosts ?? 0,
      items: (playbook?.bullets ?? []).map((b) => ({ kind: b.kind, text: b.text })),
    },
    schedule: {
      threadsLimit,
      igLimit,
      threadsDue: duePublishCount('threads', now, threadsLimit),
      igDue: duePublishCount('instagram', now, igLimit),
      threadsPublished: publishedPlatformCount(drafts, 'threads'),
      igPublished: publishedPlatformCount(drafts, 'instagram'),
    },
  }
}
