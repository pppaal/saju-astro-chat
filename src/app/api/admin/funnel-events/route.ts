/**
 * Admin Funnel Events API
 *
 * GET /api/admin/funnel-events?days=N
 *
 * FunnelEvent(영구) 를 미국 동부(America/New_York) 달력일 단위로 센다 — 어드민 방문자
 * 화면의 출처별 방문과 같은 경계. 결제 길목 단계(로그인 안내 → 크레딧 소진 → 스타터
 * 제안/클릭 → 결제창 이동 → 결제 완료 도착)와 무료 퍼널 비콘(유료 버튼 클릭 등)이
 * 유형별 일별 건수 + 기간 사람 수로 나온다. 테이블이 아직 없으면 self-heal 후 notReady.
 */

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { adminDaysQuerySchema, formatZodErrors } from '@/lib/api/zodValidation'
import { loadFunnelEventDaily } from '@/lib/funnel/funnelEventStore'

export const dynamic = 'force-dynamic'

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    const parsed = adminDaysQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams))
    if (!parsed.success) {
      return apiError(
        ErrorCodes.VALIDATION_ERROR,
        'days must be an integer between 1 and 365',
        formatZodErrors(parsed.error)
      )
    }
    try {
      const data = await loadFunnelEventDaily(prisma, { days: parsed.data.days, now: new Date() })
      return apiSuccess(data as unknown as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/funnel-events] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({ route: '/api/admin/funnel-events', limit: 30, windowSeconds: 60 })
)
