// src/app/api/admin/social/status/route.ts
//
// 소셜 자동화 상태 — 어드민 소셜 페이지 상태 패널용. 이번 달 Claude 예산(모드 포함),
// 오늘 답글/플래그 댓글, 오늘 만든 캐러셀·릴스, 초안 집계, 플레이북, 발행 진행(오늘 몇 건
// 나갔고 지금까지 몇 건 나갔어야 하는지). 읽기 전용, 외부(Claude·Meta) 호출 없음,
// 비밀값 없음 — 조립은 src/lib/social/status.ts.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { buildSocialStatus } from '@/lib/social/status'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const GET = withApiMiddleware(
  async (_req: NextRequest, _context: ApiContext) => {
    const status = await buildSocialStatus()
    return apiSuccess({ status })
  },
  createAdminGuard({ route: 'admin/social/status' })
)
