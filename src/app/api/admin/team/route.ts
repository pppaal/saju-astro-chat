/**
 * Admin AI Team API
 *
 * GET /api/admin/team
 *
 * "AI 팀" 화면의 다섯 숫자(어제·7일·28일, 한국시간)와 사이트 상태 하나. 읽기만 한다 — 아무것도
 * 쓰거나 바꾸지 않는다. 숫자를 못 읽으면 그 숫자만 null 이고 상태가 '볼 수 없다'가 된다. DB 가 통째로
 * 안 되면 한 번만 기다린다. 지금 방법으로 세기 시작한 날(counting)도 준다 — 그날까지는 결과를 본
 * 사람이 0 이어도 고장이라 하지 않는다.
 *
 * 화면 열어 보기 · 시험 저장 · 지어낸 생일 · 돈 낸 사람의 크레딧 확인은 아직 만들지 않았다 —
 * 'not_checked' 로 넣어서 화면이 "잘 돌아간다"고 말하지 않게 한다.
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
import { isTransientDbError } from '@/lib/db/retry'
import { logger } from '@/lib/logger'
import { kstDayKey } from '@/lib/admin/businessDay'
import { countedSince, countingFrom, loadTeamNumbers, teamWindows } from '@/lib/team/numbers'
import { teamState, type TeamData } from '@/lib/team/state'

export const dynamic = 'force-dynamic'

export const GET = withApiMiddleware(
  async (_req: NextRequest, _context: ApiContext) => {
    try {
      const now = new Date()
      const { yesterday } = teamWindows(now)
      const notRead = (which: string, err: unknown) => {
        const code = (err as { code?: string } | null)?.code
        logger.error('[admin/team] number not read', { which, code })
        return isTransientDbError(err)
      }
      const numbers = await loadTeamNumbers(prisma, now, notRead)
      let since: Date | null = null
      if (numbers.results) {
        try {
          since = await countedSince(prisma)
        } catch (err) {
          notRead('since', err)
        }
      }
      const state = teamState({
        numbers,
        countedAllDay: since !== null && since < yesterday,
        checks: {
          storage: 'not_checked',
          pages: 'not_checked',
          birthday: 'not_checked',
          credits: 'not_checked',
        },
      })
      const data: TeamData = {
        day: kstDayKey(yesterday),
        numbers,
        counting: countingFrom(since, now),
        state,
      }
      return apiSuccess(data as unknown as Record<string, unknown>)
    } catch (err) {
      logger.error('[admin/team] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({ route: '/api/admin/team', limit: 30, windowSeconds: 60 })
)
