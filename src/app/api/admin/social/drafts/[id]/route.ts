// src/app/api/admin/social/drafts/[id]/route.ts
//
// 소셜 초안 단건 수정 — 텍스트 편집(variants/hook) 또는 상태 변경
// (승인/반려/발행). date 는 배열 키라 body 로 받는다.
// 답은 저장된 초안이거나 오류다: 없는 초안 404 draft_not_found, 저장 실패 503 draft_save_failed.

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
import { logAdminButton } from '@/lib/admin/buttonLog'
import type { AuditActionCode } from '@/lib/admin/auditActions'
import { tryUpdateDraft } from '@/lib/social/draftStore'
import { SOCIAL_PLATFORMS, type SocialDraftStatus } from '@/lib/social/types'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ id: string }> }

// 편집이 바꾸는 칸만 받는다 — 화면은 초안 전체를 보내지만 발행 기록·"다시 올리지 말 것" 표시·
// 성과는 저장된 값을 쓴다(draftStore.mergeVariants).
const variantSchema = z.object({
  platform: z.enum(['instagram', 'threads', 'youtube']),
  caption: z.string().max(4000),
  hashtags: z.array(z.string().max(60)).max(30),
  script: z.string().max(4000).optional(),
})

const bodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['pending', 'approved', 'rejected', 'published']).optional(),
  hook: z.string().max(280).optional(),
  variants: z.array(variantSchema).max(SOCIAL_PLATFORMS.length).optional(),
})

const STATUS_ACTION: Record<SocialDraftStatus, AuditActionCode> = {
  approved: 'social.draft.approve',
  rejected: 'social.draft.reject',
  published: 'social.draft.mark_published',
  pending: 'social.draft.reopen',
}

export async function PATCH(request: NextRequest, routeContext: RouteContext) {
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (req: NextRequest, context: ApiContext) => {
      if (!id) return apiError(ErrorCodes.VALIDATION_ERROR, 'id_required')
      let json: unknown
      try {
        json = await req.json()
      } catch {
        return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_json')
      }
      const parsed = bodySchema.safeParse(json)
      if (!parsed.success) {
        return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_payload')
      }
      const { date, ...patch } = parsed.data
      const saved = await tryUpdateDraft(date, id, patch)
      const error = saved.ok
        ? undefined
        : saved.reason === 'not_found'
          ? 'draft_not_found'
          : 'draft_save_failed'

      const actions: AuditActionCode[] = []
      if (patch.variants || patch.hook !== undefined) actions.push('social.draft.edit')
      if (patch.status) actions.push(STATUS_ACTION[patch.status])
      for (const action of actions) {
        await logAdminButton(context, {
          action,
          targetType: 'social_draft',
          targetId: id,
          details: { date },
          error,
        })
      }

      if (!saved.ok) {
        return apiError(
          saved.reason === 'not_found' ? ErrorCodes.NOT_FOUND : ErrorCodes.SERVICE_UNAVAILABLE,
          error
        )
      }
      const { draft } = saved
      logger.info('[admin/social] draft updated', { id, date, status: draft.status })
      return apiSuccess({ draft })
    },
    createAdminGuard({ route: 'admin/social/draft-update' })
  )

  return handler(request)
}
