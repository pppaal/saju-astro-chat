/**
 * POST /api/year-report/[id]/share — 내 신년 리포트의 공유 링크(기존 SharedResult) 만들기.
 *
 * 공유 내용은 제목 + "한눈에" 부분만(출생 정보가 보이는 문장은 빼고, resultData 는 비운다).
 * 기능 플래그 꺼짐 → 404. 로그인 필수 · CSRF · 사용자 rate limit(withApiMiddleware).
 * 남의 리포트 · 없는 리포트 → 404(존재를 드러내지 않는다). 완성 전 → 409. 과금 없음.
 */
import { NextRequest, NextResponse } from 'next/server'
import { withApiMiddleware, createAuthenticatedGuard, type ApiContext } from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { enabledLocale } from '@/i18n/localeSwitch'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { findForOwner } from '@/lib/destiny/yearReport/store'
import { buildYearReportShare } from '@/lib/destiny/yearReport/share'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ id: string }> }

const ID_RE = /^[a-z0-9]{12,40}$/i
/** 공유 링크 보관 기간 — 다음 해 리포트가 나올 즈음까지. */
const SHARE_TTL_MS = 400 * 24 * 60 * 60 * 1000

const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status })

export async function POST(request: NextRequest, routeContext: RouteContext) {
  if (!isYearReportEnabled()) return json({ error: 'not_found' }, 404)
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (_req: NextRequest, context: ApiContext) => {
      const userId = context.userId
      if (!userId) return json({ error: 'not_authenticated' }, 401)
      if (!ID_RE.test(id)) return json({ error: 'not_found' }, 404)
      const rec = await findForOwner(id, userId)
      if (!rec) return json({ error: 'not_found' }, 404)
      if (rec.status !== 'completed') return json({ error: 'not_ready' }, 409)

      const lang = enabledLocale(rec.locale)
      const payload = buildYearReportShare(rec.content, rec.birthSnapshot, lang)
      if (!payload) return json({ error: 'nothing_to_share' }, 422)

      try {
        const shared = await prisma.sharedResult.create({
          data: {
            userId,
            resultType: 'year-report',
            title: payload.title,
            description: payload.description,
            expiresAt: new Date(Date.now() + SHARE_TTL_MS),
          },
          select: { id: true },
        })
        return json({ shareId: shared.id, url: `/shared/${shared.id}` })
      } catch (err) {
        logger.error('[year-report/share] create failed', {
          reportId: id,
          err: err instanceof Error ? err.message : String(err),
        })
        return json({ error: 'share_failed' }, 500)
      }
    },
    createAuthenticatedGuard({ route: '/api/year-report/share', limit: 10, windowSeconds: 60 })
  )

  return handler(request)
}
