// src/app/api/admin/social/toons/route.ts
//
// 어드민 만화 칸 — 하루치 만화와 상태(GET ?date=), 단추 두 개(POST { date, id, choice }):
// ok = 올려도 돼요, drop = 빼기. 규칙은 src/lib/social/toon/pipeline/day.ts. AI·Meta 호출 없음.

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { logger } from '@/lib/logger'
import { actorFromContext, auditAgentAction } from '@/lib/social/agent/audit'
import { socialDayKey } from '@/lib/social/dayKey'
import { chooseToon, readToonDay } from '@/lib/social/toon/pipeline/day'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const GUARD = createAdminGuard({ route: 'admin/social/toons' })

const bodySchema = z.object({
  date: z.string().regex(DATE_RE),
  id: z.string().uuid(),
  choice: z.enum(['ok', 'drop']),
})

export const GET = withApiMiddleware(async (req: NextRequest, _context: ApiContext) => {
  const asked = new URL(req.url).searchParams.get('date')
  const date = asked && DATE_RE.test(asked) ? asked : socialDayKey()
  return apiSuccess({ toons: await readToonDay(date) })
}, GUARD)

export const POST = withApiMiddleware(async (req: NextRequest, context: ApiContext) => {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_payload')
  const { date, id, choice } = parsed.data
  const result = await chooseToon(date, id, choice)
  await auditAgentAction({
    ctx: actorFromContext(req, context),
    action: 'social.toon.choose',
    targetId: id,
    via: 'button',
    success: result === 'saved',
    metadata: { date, choice },
    ...(result === 'saved' ? {} : { errorMessage: result }),
  })
  if (result === 'not_found') return apiError(ErrorCodes.NOT_FOUND, 'comic_not_found')
  if (result === 'not_saved') return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'not_saved')
  logger.info('[admin/social/toons] choice saved', { date, id, choice })
  return apiSuccess({ toons: await readToonDay(date) })
}, GUARD)
