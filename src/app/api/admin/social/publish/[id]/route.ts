// src/app/api/admin/social/publish/[id]/route.ts
//
// 소셜 초안 자동발행 — 설정된 플랫폼 어댑터로 실제 게시하고, 결과(URL/에러)를
// variant 에 기록한다. 하나라도 성공하면 초안 상태를 published 로.
// 키 미설정이면 어댑터가 스킵하므로 안전(수동 게시 폴백).
// 일시정지는 자동화를 멈출 뿐 어드민의 손 게시는 막지 않는다 — 응답에 pausedWarning 만 싣는다.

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
import { getDraftsOrNull } from '@/lib/social/draftStore'
import { publishAndRecord } from '@/lib/social/publish'
import { pausedWarningFor } from '@/lib/social/agent/cards'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 플랫폼을 차례로 게시한다 — IG 캐러셀(자식 4~8개 + 부모 + 게시 재시도 + 폴백)이나 릴스
// (인코딩 상태 대기 ≤ 75초 + 폴백)는 60초를 넘길 수 있다. 크론(social-publish)과 같은 300.
export const maxDuration = 300

type RouteContext = { params: Promise<{ id: string }> }

const platformList = z.array(z.enum(['instagram', 'threads', 'youtube'])).optional()
const bodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  platforms: platformList,
  /** 이미 올라갔을 수 있다는 말을 보고도 다시 올리겠다고 한 곳 — 없으면 그런 글은 건너뛴다. */
  again: platformList,
})

export async function POST(request: NextRequest, routeContext: RouteContext) {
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
      if (!parsed.success) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_payload')

      const { date, platforms, again } = parsed.data
      const drafts = await getDraftsOrNull(date)
      if (!drafts) return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'drafts_load_failed')
      const draft = drafts.find((d) => d.id === id)
      if (!draft) return apiError(ErrorCodes.NOT_FOUND, 'draft_not_found')

      // 정지 경고 (막지 않는다) — 읽기 실패도 경고로. 응답은 게시 *뒤* 에 보이므로 사후 문구.
      const pausedWarning = await pausedWarningFor(
        (platforms ?? ['threads', 'instagram']).filter(
          (p): p is 'threads' | 'instagram' => p === 'threads' || p === 'instagram'
        ),
        new Date(),
        'after'
      )

      // 발행 + 결과 기록은 자동 발행 크론과 동일한 헬퍼로 (기록 규칙 단일화).
      const { draft: updated, results } = await publishAndRecord(draft, platforms, { again })

      const failed = results.find((r) => !r.ok)
      await logAdminButton(context, {
        action: 'social.draft.publish_now',
        targetType: 'social_draft',
        targetId: id,
        details: {
          date,
          results: results.map(
            (r) =>
              `${r.platform}:${r.ok ? 'ok' : r.uncertain ? 'uncertain' : (r.skipped ?? 'failed')}`
          ),
        },
        error: results.some((r) => r.ok)
          ? undefined
          : (failed?.skipped ?? failed?.error ?? 'not_published'),
      })

      logger.info('[admin/social/publish]', {
        id,
        date,
        paused: pausedWarning !== null,
        results: results.map((r) => ({ p: r.platform, ok: r.ok, skipped: r.skipped })),
      })
      return apiSuccess({ draft: updated, results, pausedWarning })
    },
    createAdminGuard({ route: 'admin/social/publish' })
  )

  return handler(request)
}
