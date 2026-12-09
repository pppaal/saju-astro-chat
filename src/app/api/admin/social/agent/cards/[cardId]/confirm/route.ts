// src/app/api/admin/social/agent/cards/[cardId]/confirm/route.ts
//
// 게시 확인 카드의 [지금 게시] — 에이전트에서 게시로 가는 유일한 길. 사람이 누를 때만 불린다.
// 클레임(두 번 클릭 → 409) → 대기·기한 확인(만료 410) → 초안이 그대로인지(바뀌면 409
// draft_changed) → 어드민 발행 라우트·크론과 같은 publishAndRecord. 대화 문서는 건드리지 않는다.
// 일시정지는 막지 않는다 — 응답에 pausedWarning.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { actorFromContext } from '@/lib/social/agent/audit'
import { confirmCard, toCardView } from '@/lib/social/agent/cards'
import { agentJsonError } from '@/lib/social/agent/sse'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

type RouteContext = { params: Promise<{ cardId: string }> }

export async function POST(request: NextRequest, routeContext: RouteContext) {
  const { cardId } = await routeContext.params

  const handler = withApiMiddleware(
    async (req: NextRequest, context: ApiContext) => {
      const r = await confirmCard(cardId, actorFromContext(req, context))
      if (!r.ok) {
        return agentJsonError(
          r.status,
          r.code,
          r.message,
          r.card ? { card: toCardView(r.card, null) } : undefined
        )
      }
      return apiSuccess({ card: toCardView(r.card, null), pausedWarning: r.pausedWarning })
    },
    createAdminGuard({ route: 'admin/social/agent/card-confirm', limit: 10 })
  )

  return handler(request)
}
