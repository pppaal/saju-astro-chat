// src/app/api/admin/social/agent/conversations/[id]/route.ts
//
// 대화 상세 — 서버가 만든 보기 항목 + 카드 + 상태(idle / running / can_continue).
// raw messages·thinking·도구 입력은 절대 내보내지 않는다.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { buildConversationDetail } from '@/lib/social/agent/loop'
import { agentJsonError } from '@/lib/social/agent/sse'
import { isConversationLocked, loadConversation } from '@/lib/social/agent/store'
import { ERROR_KO } from '@/lib/social/agent/view'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, routeContext: RouteContext) {
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (_req: NextRequest, _context: ApiContext) => {
      const loaded = await loadConversation(id)
      if (!loaded.ok) return agentJsonError(503, 'redis_unavailable', ERROR_KO.redis_unavailable)
      if (!loaded.conv) return agentJsonError(404, 'not_found', ERROR_KO.not_found)
      const locked = await isConversationLocked(id)
      return apiSuccess(await buildConversationDetail(loaded.conv, locked))
    },
    createAdminGuard({ route: 'admin/social/agent/conversation', limit: 60 })
  )

  return handler(request)
}
