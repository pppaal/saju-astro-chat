// src/app/api/admin/social/shortkit/route.ts
//
// 숏폼 영상 키트 목록 — 한 날짜(기본: 오늘, 미국 동부 소셜 하루)의 초안마다 틱톡·유튜브 쇼츠에
// 수동으로 올릴 세로 영상(이미 만든 릴스 또는 즉석 렌더 가능)과 붙여 넣을 문구(결정론)를
// 돌려준다. 프로필 링크(utm_source=tiktok · youtube)와 최근 7일 날짜 목록도 함께.
// 읽기 전용 · 어드민 전용 · LLM 호출 없음.

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { recentSocialDayKeys, socialDayKey } from '@/lib/social/dayKey'
import { loadShortVideoKit } from '@/lib/social/shortVideoKit'
import { shortVideoBioLink } from '@/lib/social/shortVideoCopy'
import { siteBaseUrl } from '@/lib/tarot/shareLink'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// date 쿼리 — YYYY-MM-DD 가 아니면 오늘(ET)로(초안 목록 라우트와 같은 관용).
const querySchema = z
  .object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
  .partial()
  .catch({})

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    const now = new Date()
    const { date: qsDate } = querySchema.parse(Object.fromEntries(new URL(req.url).searchParams))
    const today = socialDayKey(now)
    const date = qsDate ?? today
    const items = await loadShortVideoKit(date)
    const base = siteBaseUrl()
    return apiSuccess({
      date,
      today,
      days: recentSocialDayKeys(7, now),
      bioLinks: {
        tiktok: shortVideoBioLink('tiktok', base),
        youtube: shortVideoBioLink('youtube', base),
      },
      items,
    })
  },
  createAdminGuard({ route: 'admin/social/shortkit' })
)
