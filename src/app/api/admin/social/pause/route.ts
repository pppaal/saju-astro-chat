// src/app/api/admin/social/pause/route.ts
//
// 소셜 자동화 일시정지 — 버튼용 평범한 라우트 (LLM 없음). 에이전트가 꺼져 있거나 예산 off 거나
// Claude 키가 없어도 동작한다. 크론이 Redis 플래그를 직접 읽는다(pause.ts).
//   GET                       → PauseStateView
//   POST   { scope, until, reason? } → 설정 (감사 social.pause.set)
//   DELETE ?scope=<scope>     → 해제 ('all' 은 다섯 개 전부, 감사 social.pause.clear)
// 저장 실패(503): 쓰기가 실패해도 읽기는 될 수 있다(일시 오류·한 키만 실패). 그래서 실패 뒤
// 상태를 다시 읽어 보고, 읽지 못할 때만 "이미 멈춰 있어요"(읽기 실패 = 크론 정지)라고 말한다.
// 읽히면 write_failed_live — 자동 게시가 아직 돌고 있으니 다시 누르라고 알린다.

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
import {
  clearPause,
  isPauseScope,
  PAUSE_SCOPES,
  readPauseStateView,
  setPause,
} from '@/lib/social/pause'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const GUARD = createAdminGuard({ route: 'admin/social/pause', limit: 30 })
const WRITE_FAILED_KO = '저장하지 못했어요 — 저장소 장애 중이라 자동 게시·답글은 이미 멈춰 있어요.'
const WRITE_FAILED_LIVE_KO =
  '정지가 저장되지 않았어요 — 자동 게시는 아직 돌아가고 있어요. 다시 눌러 주세요. (계속 실패하면 Vercel 환경변수 SOCIAL_AUTO_PUBLISH 를 지우고 다시 배포하면 자동 게시가 꺼져요.)'

/** 쓰기 실패 뒤 — 지금 크론이 멈춘 상태인지(읽기 실패) 아닌지에 따라 다른 답. */
async function writeFailedResponse() {
  let readable = true
  try {
    readable = (await readPauseStateView()).readable
  } catch {
    readable = false
  }
  return readable
    ? agentJsonError(503, 'write_failed_live', WRITE_FAILED_LIVE_KO)
    : agentJsonError(503, 'write_failed', WRITE_FAILED_KO)
}

const bodySchema = z.object({
  scope: z.enum(PAUSE_SCOPES),
  until: z.string().nullable(),
  reason: z.string().max(200).optional(),
})

export const GET = withApiMiddleware(async (_req: NextRequest, _context: ApiContext) => {
  return apiSuccess(await readPauseStateView())
}, GUARD)

export const POST = withApiMiddleware(async (req: NextRequest, context: ApiContext) => {
  let json: unknown
  try {
    json = await req.json()
  } catch {
    return agentJsonError(400, 'invalid_json', '요청 형식이 맞지 않아요.')
  }
  const parsed = bodySchema.safeParse(json)
  if (!parsed.success)
    return agentJsonError(400, 'invalid_payload', '정지 범위나 기한 형식이 맞지 않아요.')
  const actor = actorFromContext(req, context)
  const { scope, until, reason } = parsed.data
  const res = await setPause({
    scope,
    until,
    reason: reason ?? '',
    setBy: actor.adminEmail,
    via: 'button',
  })
  await auditAgentAction({
    ctx: actor,
    action: 'social.pause.set',
    targetId: scope,
    via: 'button',
    success: res.ok,
    metadata: {
      until: res.flag?.until ?? until,
      reason: reason ?? '',
      // 덮어쓴 이전 정지 (없으면 null, 읽지 못했으면 undefined → 생략)
      ...(res.previous !== undefined
        ? {
            previous: res.previous
              ? {
                  scope: res.previous.scope,
                  until: res.previous.until,
                  via: res.previous.via,
                  setBy: res.previous.setBy,
                }
              : null,
          }
        : {}),
    },
    ...(res.ok ? {} : { errorMessage: res.error ?? 'write_failed' }),
  })
  if (!res.ok) {
    if (res.error === 'invalid_until') {
      return agentJsonError(400, 'invalid_until', '기한은 1분 뒤부터 14일 안이어야 해요.')
    }
    return writeFailedResponse()
  }
  return apiSuccess(await readPauseStateView())
}, GUARD)

export const DELETE = withApiMiddleware(async (req: NextRequest, context: ApiContext) => {
  const scope = new URL(req.url).searchParams.get('scope')
  if (!isPauseScope(scope))
    return agentJsonError(400, 'invalid_scope', '재개할 범위가 맞지 않아요.')
  const actor = actorFromContext(req, context)
  const res = await clearPause(scope)
  await auditAgentAction({
    ctx: actor,
    action: 'social.pause.clear',
    targetId: scope,
    via: 'button',
    success: res.ok,
    metadata: { until: null, reason: '', cleared: res.cleared },
    ...(res.ok ? {} : { errorMessage: 'write_failed' }),
  })
  if (!res.ok)
    return agentJsonError(503, 'write_failed', '재개를 저장하지 못했어요. 다시 눌러 주세요.')
  return apiSuccess(await readPauseStateView())
}, GUARD)
