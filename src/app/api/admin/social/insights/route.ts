// src/app/api/admin/social/insights/route.ts
//
// 소셜 성과 — GET: 전체(인덱스된 날짜) 요약 집계(저장된 metrics 만, 외부 호출
// 없음) + 최근 7일 게시물 지표 표(도달·저장·프로필 링크 탭·도달 대비 공유/좋아요, 공유율 순)
// + Threads 계정 스냅샷 14일(팔로워·링크 클릭) + 주간 브리핑(weeklyBrief.ts) + 셀프 링크 댓글
// 2주 테스트 비교(링크 단 날 vs 안 단 날의 첫 Threads 글). 전부 저장값 읽기만 — Claude·Meta
// 호출 없음. 저장값을 하나라도 읽지 못하면 503 insights_load_failed — 빠진 날이 0 으로
// 더해진 합계를 보여 주지 않는다. POST { date }: 그 날짜의 발행된 게시물 insights 를 API 로
// 재수집해 저장 후 갱신된 초안을 돌려준다.

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { logAdminButton } from '@/lib/admin/buttonLog'
import { getDraftsOrNull, listDraftDatesOrNull } from '@/lib/social/draftStore'
import { insightsConfigured, refreshMetricsForDate, summarizeDrafts } from '@/lib/social/insights'
import { recentSocialDayKeys, socialDayKey } from '@/lib/social/dayKey'
import { collectLearningRows, compareByRates } from '@/lib/social/learn'
import { buildSelfLinkView } from '@/lib/social/selfLinkReply'
import { readThreadsAccountSnapshots } from '@/lib/social/threadsAccount'
import { buildWeeklyBrief, BRIEF_DAYS } from '@/lib/social/weeklyBrief'
import { logger } from '@/lib/logger'

/** 최근 게시물 지표 표 — 최대 행 수 */
const RECENT_POSTS_MAX = 20
const ACCOUNT_DAYS = 14

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export const GET = withApiMiddleware(
  async (_req: NextRequest, _context: ApiContext) => {
    const dates = await listDraftDatesOrNull()
    const days = dates && (await Promise.all(dates.map((date) => getDraftsOrNull(date))))
    if (!dates || !days || days.includes(null)) {
      return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'insights_load_failed')
    }
    const all = dates.map((date, i) => ({ date, drafts: days[i] ?? [] }))
    const summary = summarizeDrafts(all)
    const now = new Date()
    const recent = new Set(recentSocialDayKeys(BRIEF_DAYS, now))
    const recentPosts = collectLearningRows(all.filter((d) => recent.has(d.date)))
      .sort(compareByRates)
      .slice(0, RECENT_POSTS_MAX)
    // 브리핑·계정 표·셀프 링크 비교는 덤 — 실패해도 요약은 보여 준다.
    const [threadsAccount, brief, selfLink] = await Promise.all([
      readThreadsAccountSnapshots(ACCOUNT_DAYS, now).catch(() => []),
      buildWeeklyBrief(now).catch((error: unknown) => {
        logger.warn('[admin/social/insights] weekly brief failed', {
          error: error instanceof Error ? error.message : 'unknown',
        })
        return null
      }),
      buildSelfLinkView(all, socialDayKey(now)).catch(() => null),
    ])
    return apiSuccess({
      summary,
      insightsConfigured: insightsConfigured(),
      recentPosts,
      threadsAccount,
      brief,
      selfLink,
    })
  },
  createAdminGuard({ route: 'admin/social/insights' })
)

const bodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export const POST = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    if (!insightsConfigured()) {
      return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'threads_not_configured')
    }
    let json: unknown
    try {
      json = await req.json()
    } catch {
      return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_json')
    }
    const parsed = bodySchema.safeParse(json)
    if (!parsed.success) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_payload')

    const { date } = parsed.data
    const { drafts, updated, firstError } = await refreshMetricsForDate(date)
    await logAdminButton(context, {
      action: 'social.insights.refresh',
      targetType: 'social_day',
      targetId: date,
      details: { updated },
      error: updated === 0 && firstError ? firstError : undefined,
    })
    logger.info('[admin/social/insights] refreshed', { date, updated, firstError })
    return apiSuccess({ drafts, updated, firstError })
  },
  createAdminGuard({ route: 'admin/social/insights-refresh' })
)
