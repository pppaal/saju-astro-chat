// src/app/api/admin/social/agent/cards/[cardId]/cancel/route.ts
//
// 게시 확인 카드 [취소] — 클레임 후 cancelled. 게시하지 않는다.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { actorFromContext } from '@/lib/social/agent/audit'
import { cancelCard, toCardView } from '@/lib/social/agent/cards'
import { agentJsonError } from '@/lib/social/agent/sse'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ cardId: string }> }

export async function POST(request: NextRequest, routeContext: RouteContext) {
  const { cardId } = await routeContext.params

  const handler = withApiMiddleware(
    async (req: NextRequest, context: ApiContext) => {
      const r = await cancelCard(cardId, actorFromContext(req, context))
      if (!r.ok) {
        return agentJsonError(
          r.status,
          r.code,
          r.message,
          r.card ? { card: toCardView(r.card, null) } : undefined
        )
      }
      return apiSuccess({ card: toCardView(r.card, null), pausedWarning: null })
    },
    createAdminGuard({ route: 'admin/social/agent/card-cancel', limit: 30 })
  )

  return handler(request)
}
