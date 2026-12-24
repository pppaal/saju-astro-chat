// src/app/api/admin/social/comments/route.ts
//
// 봇이 숨긴 댓글(사기·사칭 자동 숨김) — 어드민 목록 + 숨김 해제 버튼용. LLM 없음.
//   GET                                   → { hidden: HiddenComment[], autoHide: {...} }
//   POST { platform, commentId }          → 숨김 해제(hide=false). 봇이 숨긴 댓글만 — 목록(최신
//                                            200) 또는 댓글당 기록(30일)에 있거나, 숨김 락이 'hidden'
//                                            인 댓글. 임의 댓글을 조작하는 통로가 아니다. 그림자 모드
//                                            기록(실제로 숨기지 않음)은 해제할 것이 없다.
//                                            해제한 댓글은 봇이 다시 숨기지 않는다(락 'unhidden').
// 감사: social.comment.unhide (성공·실패 모두). 관리자 인증 + CSRF(변경 요청) = 미들웨어.
// 일시정지는 사람의 클릭을 막지 않는다(손 게시와 같은 규칙).

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { logger } from '@/lib/logger'
import { actorFromContext, auditAgentAction } from '@/lib/social/agent/audit'
import { agentJsonError } from '@/lib/social/agent/sse'
import { socialDayKey } from '@/lib/social/dayKey'
import { getIgAccessToken } from '@/lib/social/igToken'
import {
  autoHideDailyLimit,
  autoHideMode,
  autoReplyEnabled,
  listHiddenComments,
  readHideCount,
} from '@/lib/social/replies'
import { isSafeMetaId } from '@/lib/social/replies/classify'
import {
  getHiddenComment,
  markCommentUnhidden,
  readHideLock,
  setHideLockValue,
  type HiddenComment,
} from '@/lib/social/replies/hiddenStore'
import { setIgCommentHidden } from '@/lib/social/replies/igComments'
import { setThreadsReplyHidden } from '@/lib/social/replies/threadsReplies'
import { getThreadsAccessToken } from '@/lib/social/threadsToken'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const GUARD = createAdminGuard({ route: 'admin/social/comments', limit: 30 })

const bodySchema = z.object({
  platform: z.enum(['threads', 'instagram']),
  commentId: z.string().refine((v) => isSafeMetaId(v), 'invalid_comment_id'),
})

async function listView() {
  const dayKey = socialDayKey()
  const [hidden, today] = await Promise.all([
    listHiddenComments().catch(() => []),
    readHideCount(dayKey).catch(() => 0),
  ])
  const mode = autoHideMode()
  return {
    hidden,
    autoHide: {
      // 숨김은 답글 실행 안에서만 돈다 — SOCIAL_AUTO_REPLY 가 꺼져 있으면 실제로는 꺼짐.
      enabled: mode !== 'off' && autoReplyEnabled() && autoHideDailyLimit() > 0,
      // shadow = 규칙에 걸린 댓글을 기록만 하고 숨기지 않음(기본), on = 실제 숨김.
      mode,
      dailyLimit: autoHideDailyLimit(),
      today,
      dayKey,
    },
  }
}

export const GET = withApiMiddleware(async (_req: NextRequest, _context: ApiContext) => {
  return apiSuccess(await listView())
}, GUARD)

export const POST = withApiMiddleware(async (req: NextRequest, context: ApiContext) => {
  let json: unknown
  try {
    json = await req.json()
  } catch {
    return agentJsonError(400, 'invalid_json', '요청 형식이 맞지 않아요.')
  }
  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) return agentJsonError(400, 'invalid_payload', '댓글 정보가 맞지 않아요.')
  const { platform, commentId } = parsed.data
  const actor = actorFromContext(req, context)

  const listed = await getHiddenComment(platform, commentId)
  // 목록·기록이 모두 사라졌어도(쓰기 실패) 봇이 숨긴 댓글이면 락이 'hidden' 으로 남아 있다.
  const lock = listed ? null : await readHideLock(platform, commentId)
  if (!listed && lock === 'unhidden') {
    return agentJsonError(409, 'already_unhidden', '이미 숨김을 해제한 댓글이에요.')
  }
  if (!listed && lock !== 'hidden') {
    return agentJsonError(404, 'not_found', '봇이 숨긴 목록에 없는 댓글이에요.')
  }
  const entry: HiddenComment = listed ?? {
    platform,
    commentId,
    postExternalId: '',
    rule: 'unknown',
    excerpt: '',
    at: '',
  }
  if (entry.unhiddenAt) {
    return agentJsonError(409, 'already_unhidden', '이미 숨김을 해제한 댓글이에요.')
  }
  if (entry.shadow) {
    return agentJsonError(
      409,
      'not_hidden',
      '숨기지 않고 적어만 둔 댓글이에요. 다시 보이게 할 것이 없어요.'
    )
  }

  const token = platform === 'threads' ? await getThreadsAccessToken() : await getIgAccessToken()
  if (!token) {
    return agentJsonError(
      503,
      'not_configured',
      `${platform === 'threads' ? '쓰레드가' : '인스타그램이'} 사이트에 연결돼 있지 않아요.`
    )
  }
  const res =
    platform === 'threads'
      ? await setThreadsReplyHidden({ replyId: commentId, token, hide: false })
      : await setIgCommentHidden({ commentId, token, hide: false })

  const at = new Date().toISOString()
  await auditAgentAction({
    ctx: actor,
    action: 'social.comment.unhide',
    targetId: `${platform}:${commentId}`,
    via: 'button',
    success: res.ok,
    metadata: {
      platform,
      commentId,
      rule: entry.rule,
      hiddenAt: entry.at,
      ...(res.ok ? {} : { detail: res.detail }),
    },
    ...(res.ok ? {} : { errorMessage: `meta_${res.kind}` }),
  })

  if (!res.ok) {
    logger.warn('[admin/social/comments] unhide failed', {
      platform,
      commentId,
      kind: res.kind,
      detail: res.detail,
    })
    const message =
      res.kind === 'permission' || res.kind === 'token'
        ? // 다시 연결할 때 필요한 권한: threads_manage_replies / instagram_business_manage_comments
          '댓글을 다룰 권한이 없어요. 새로 연결한 뒤에 다시 눌러 주세요.'
        : '잠시 뒤에 다시 눌러 주세요.'
    return agentJsonError(502, `meta_${res.kind}`, message)
  }

  // 봇이 다시 숨기지 않게 락을 'unhidden' 으로(30일), 목록 항목에 해제 기록.
  await setHideLockValue(platform, commentId, 'unhidden')
  await markCommentUnhidden(platform, commentId, actor.adminEmail, at)
  return apiSuccess(await listView())
}, GUARD)
