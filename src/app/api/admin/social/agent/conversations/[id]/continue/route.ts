// src/app/api/admin/social/agent/conversations/[id]/continue/route.ts
//
// 마감으로 멈춘 턴 이어가기 → SSE. 본문 {}. 미룬 도구(generate_drafts 등)를 새 300초 안에서
// 먼저 실행하고, 새 facts 와 함께 모델을 다시 부른다. 단계 예산은 턴 전체가 공유한다.

import { NextRequest } from 'next/server'
import { withApiMiddleware, createAdminGuard, type ApiContext } from '@/lib/api/middleware'
import { actorFromContext } from '@/lib/social/agent/audit'
import { startAgentTurnResponse } from '@/lib/social/agent/loop'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, routeContext: RouteContext) {
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (req: NextRequest, context: ApiContext) => {
      const routeStartMs = Date.now()
      return startAgentTurnResponse({
        conversationId: id,
        kind: 'continue',
        actor: actorFromContext(req, context),
        routeStartMs,
      })
    },
    createAdminGuard({ route: 'admin/social/agent/continue', limit: 12 })
  )

  return handler(request)
}
