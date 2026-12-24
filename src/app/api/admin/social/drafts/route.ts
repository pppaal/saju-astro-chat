// src/app/api/admin/social/drafts/route.ts
//
// 소셜 초안 목록 — 한 날짜의 초안 배열 + 초안이 있는 최근 날짜 인덱스를 돌려준다.
// 기본 날짜는 소셜 데이(America/New_York, dayKey.ts).
// 저장소를 읽지 못하면 503 drafts_load_failed — 빈 배열은 "그날 글이 없음"일 때만.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { getDraftsOrNull, listDraftDates } from '@/lib/social/draftStore'
import { socialDayKey } from '@/lib/social/dayKey'
import { autoPublishLocales, configuredPlatforms } from '@/lib/social/publish'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    const qsDate = new URL(req.url).searchParams.get('date') || ''
    const date = DATE_RE.test(qsDate) ? qsDate : socialDayKey()
    const [drafts, dates] = await Promise.all([getDraftsOrNull(date), listDraftDates()])
    if (!drafts) return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'drafts_load_failed')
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
