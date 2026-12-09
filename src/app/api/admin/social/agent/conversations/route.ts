// src/app/api/admin/social/agent/conversations/route.ts
//
// 새 에이전트 대화 — 빈 문서를 만들고 목록 인덱스에 올린다. → { id }

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { ERROR_KO } from '@/lib/social/agent/view'
import { agentJsonError } from '@/lib/social/agent/sse'
import {
  newConversation,
  saveConversation,
  upsertConversationIndex,
} from '@/lib/social/agent/store'
import { PROMPT_HASH } from '@/lib/social/agent/tools'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const POST = withApiMiddleware(
  async (_req: NextRequest, context: ApiContext) => {
    const conv = newConversation({
      createdBy: context.session?.user?.email || 'unknown',
      promptHash: PROMPT_HASH,
    })
    const saved = await saveConversation(conv)
    if (saved !== 'ok') {
      return agentJsonError(503, 'redis_unavailable', ERROR_KO.redis_unavailable)
    }
    await upsertConversationIndex(conv).catch(() => false)
    return apiSuccess({ id: conv.id })
  },
  createAdminGuard({ route: 'admin/social/agent/new', limit: 10 })
)
