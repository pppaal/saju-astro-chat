// src/app/api/admin/social/agent/conversations/[id]/stop/route.ts
//
// 진행 중인 턴 중지 요청 — 중지 플래그(TTL 330초)만 세운다. 루프가 다음 단계 전에 읽고 멈춘다
// (이미 끝난 작업은 그대로). → 202

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { agentJsonError } from '@/lib/social/agent/sse'
import { isConversationId, setStopFlag } from '@/lib/social/agent/store'
import { ERROR_KO } from '@/lib/social/agent/view'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, routeContext: RouteContext) {
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (_req: NextRequest, _context: ApiContext) => {
      if (!isConversationId(id)) return agentJsonError(404, 'not_found', ERROR_KO.not_found)
      const ok = await setStopFlag(id)
      if (!ok) return agentJsonError(503, 'redis_unavailable', ERROR_KO.redis_unavailable)
      return apiSuccess({ stopping: true }, { status: 202 })
    },
    createAdminGuard({ route: 'admin/social/agent/stop', limit: 30 })
  )

  return handler(request)
}
