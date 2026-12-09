/**
 * Admin Active Users (today) API
 *
 * GET /api/admin/active-users
 *
 * 개요 페이지의 "오늘 활성 유저" 카드를 클릭했을 때, 그 유저들이 누구인지
 * 보여주기 위한 목록. 카드 숫자와 개수가 정확히 일치하도록 overview 의
 * activeToday 와 같은 정의(@/lib/admin/activeToday: 오늘 타로·상담 메시지·크레딧
 * 소비 중 하나라도 한 유저)를 쓴다. 소비 크레딧 많은 순 → 활동 횟수 → 최근 순.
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
import { kstStartOfDay } from '@/lib/admin/businessDay'
import { loadActiveToday } from '@/lib/admin/activeToday'

export const dynamic = 'force-dynamic'

export const GET = withApiMiddleware(
  async (_req: NextRequest, _context: ApiContext) => {
    try {
      // overview 의 activeToday 와 같은 한국시간(KST) 자정 기준.
      const startOfToday = kstStartOfDay(new Date())
      const agg = await loadActiveToday(startOfToday)

      const userIds = Array.from(agg.keys())
      const users = userIds.length
        ? await prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, email: true, name: true },
          })
        : []
      const userMap = new Map(users.map((u) => [u.id, u]))

      const list = userIds
        .map((id) => {
          const u = userMap.get(id)
          const a = agg.get(id)!
          return {
            id,
            email: u?.email ?? null,
            name: u?.name ?? null,
            // 오늘 타로 리딩 + 메시지가 오간 상담 세션 수
            readings: a.readings + a.chats,
            creditsUsed: a.creditsUsed,
            lastActiveAt: a.last ? a.last.toISOString() : null,
          }
        })
        .sort((a, b) => {
          if (b.creditsUsed !== a.creditsUsed) return b.creditsUsed - a.creditsUsed
          if (b.readings !== a.readings) return b.readings - a.readings
          return (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? '')
        })

      return apiSuccess({
        generatedAt: new Date().toISOString(),
        count: list.length,
        users: list,
      } as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/active-users] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({
    route: '/api/admin/active-users',
    limit: 30,
    windowSeconds: 60,
  })
)
