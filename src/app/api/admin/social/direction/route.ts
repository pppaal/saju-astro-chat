// src/app/api/admin/social/direction/route.ts
//
// 이번 주 방향 — 버튼용 평범한 라우트 (LLM 없음).
//   GET                                     → { direction: DirectionView | null }
//   POST { text, focusCategories, until }   → 설정 (영어만·링크·마크업 금지, 감사 social.direction.set)
//   DELETE                                  → 해제 (감사 social.direction.clear)

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { actorFromContext, auditAgentAction } from '@/lib/social/agent/audit'
import { agentJsonError } from '@/lib/social/agent/sse'
import { clearDirection, getDirection, setDirection, toDirectionView } from '@/lib/social/direction'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const GUARD = createAdminGuard({ route: 'admin/social/direction', limit: 30 })

const bodySchema = z.object({
  text: z.string().max(2000),
  focusCategories: z.array(z.string()).max(10).default([]),
  until: z.string().nullable().default(null),
})

export const GET = withApiMiddleware(async (_req: NextRequest, _context: ApiContext) => {
  return apiSuccess({ direction: toDirectionView(await getDirection()) })
}, GUARD)

export const POST = withApiMiddleware(async (req: NextRequest, context: ApiContext) => {
  let json: unknown
  try {
    json = await req.json()
  } catch {
    return agentJsonError(400, 'invalid_json', '요청 형식이 맞지 않아요.')
  }
  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) return agentJsonError(400, 'invalid_payload', '방향 형식이 맞지 않아요.')
  const actor = actorFromContext(req, context)
  const { text, focusCategories, until } = parsed.data
  const res = await setDirection({
    text,
    focusCategories,
    until,
    setBy: actor.adminEmail,
    via: 'button',
  })
  await auditAgentAction({
    ctx: actor,
    action: 'social.direction.set',
    targetId: 'direction',
    via: 'button',
    success: res.ok,
    metadata: { text, focusCategories, until: res.direction?.until ?? until },
    ...(res.ok ? {} : { errorMessage: (res.problems ?? []).join(',') || 'invalid' }),
  })
  if (!res.ok || !res.direction) {
    const problems = res.problems ?? []
    if (problems.length === 1 && problems[0] === 'write_failed') {
      return agentJsonError(503, 'write_failed', '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    }
    return agentJsonError(400, 'validation_failed', '방향 문구가 검사를 통과하지 못했어요.', {
      problems,
    })
  }
  return apiSuccess({ direction: toDirectionView(res.direction) })
}, GUARD)

export const DELETE = withApiMiddleware(async (req: NextRequest, context: ApiContext) => {
  const actor = actorFromContext(req, context)
  const ok = await clearDirection()
  await auditAgentAction({
    ctx: actor,
    action: 'social.direction.clear',
    targetId: 'direction',
    via: 'button',
    success: ok,
    metadata: { text: '', focusCategories: [], until: null },
    ...(ok ? {} : { errorMessage: 'write_failed' }),
  })
  if (!ok) return agentJsonError(503, 'write_failed', '해제를 저장하지 못했어요. 다시 눌러 주세요.')
  return apiSuccess({ direction: null })
}, GUARD)
