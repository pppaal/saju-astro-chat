// src/app/api/admin/social/drafts/route.ts
//
// 소셜 초안 목록 — 한 날짜의 초안 배열 + 초안이 있는 최근 날짜 인덱스를 돌려준다.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { adminSocialDraftsQuerySchema } from '@/lib/api/zodValidation'
import { getDrafts, listDraftDates } from '@/lib/social/draftStore'
import { todayKeyKST } from '@/lib/social/generateDrafts'
import { autoPublishLocales, configuredPlatforms } from '@/lib/social/publish'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    // 날짜가 없거나 비면 오늘(KST). 형식이 틀리거나 없는 날짜면 조용히 오늘로 바꾸지 않고 422.
    const parsed = adminSocialDraftsQuerySchema.safeParse({
      date: new URL(req.url).searchParams.get('date'),
    })
    if (!parsed.success) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_date')
    const date = parsed.data.date ?? todayKeyKST()
    const [drafts, dates] = await Promise.all([getDrafts(date), listDraftDates()])
    return apiSuccess({
      date,
      drafts,
      dates,
      publishConfigured: configuredPlatforms(),
      autoPublish: autoPublishLocales(),
    })
  },
  createAdminGuard({ route: 'admin/social/drafts' })
)
