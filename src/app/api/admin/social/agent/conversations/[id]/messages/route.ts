// src/app/api/admin/social/agent/conversations/[id]/messages/route.ts
//
// 어드민 메시지 → SSE 턴. 본문 { text (1..4000), clientMessageId (uuid) }.
// 스트림 전 실패(검증·404·409 busy/closed/duplicate·503 예산/에이전트/Redis)는 JSON.
// 스트림은 턴 상태를 저장한 뒤에만 열린다. 클라이언트는 히스토리를 보내지 않는다(서버 저장).

import { NextRequest } from 'next/server'
import { z } from 'zod'
import { withApiMiddleware, createAdminGuard, type ApiContext } from '@/lib/api/middleware'
import { actorFromContext } from '@/lib/social/agent/audit'
import { MESSAGE_MAX_CHARS, startAgentTurnResponse } from '@/lib/social/agent/loop'
import { agentJsonError } from '@/lib/social/agent/sse'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

type RouteContext = { params: Promise<{ id: string }> }

const bodySchema = z.object({
  text: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(1).max(MESSAGE_MAX_CHARS)),
  clientMessageId: z.uuid(),
})

export async function POST(request: NextRequest, routeContext: RouteContext) {
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (req: NextRequest, context: ApiContext) => {
      const routeStartMs = Date.now()
      let json: unknown
      try {
        json = await req.json()
      } catch {
        return agentJsonError(400, 'invalid_json', '요청 형식이 맞지 않아요.')
      }
      const parsed = bodySchema.safeParse(json)
      if (!parsed.success) {
        return agentJsonError(400, 'invalid_payload', `메시지는 1~${MESSAGE_MAX_CHARS}자여야 해요.`)
      }
      return startAgentTurnResponse({
        conversationId: id,
        kind: 'message',
        message: { text: parsed.data.text, clientMessageId: parsed.data.clientMessageId },
        actor: actorFromContext(req, context),
        routeStartMs,
      })
    },
    createAdminGuard({ route: 'admin/social/agent/messages', limit: 12 })
  )

  return handler(request)
}
