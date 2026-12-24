/**
 * POST /api/year-report/[id]/share — 내 신년 리포트의 공유 링크(기존 SharedResult) 만들기.
 *
 * 공유 내용은 제목 + 엔진 사실 요약(입춘 시각 · 세운 · 일간 한 줄 · 눈여겨볼 달)뿐 — 모델이 쓴
 * 본문은 싣지 않는다(출생 정보가 새지 않게). resultData 는 비운다.
 * 판매 플래그와 무관(산 사람은 판매가 끝나도 공유할 수 있다). 로그인 필수 · CSRF · 사용자 rate
 * limit(withApiMiddleware).
 * 남의 리포트 · 없는 리포트 → 404(존재를 드러내지 않는다). 완성 전 → 409. 과금 없음.
 */
import { NextRequest, NextResponse } from 'next/server'
import { withApiMiddleware, createAuthenticatedGuard, type ApiContext } from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { enabledLocale } from '@/i18n/localeSwitch'
import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { snapshotToFactsInput } from '@/lib/destiny/yearReport/input'
import { findForOwner } from '@/lib/destiny/yearReport/store'
import { buildYearReportShare } from '@/lib/destiny/yearReport/share'
import { memberExists } from '@/lib/user/memberExists'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ id: string }> }

const ID_RE = /^[a-z0-9]{12,40}$/i
/** 공유 링크 보관 기간 — 다음 해 리포트가 나올 즈음까지. */
const SHARE_TTL_MS = 400 * 24 * 60 * 60 * 1000

const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status })

export async function POST(request: NextRequest, routeContext: RouteContext) {
  const { id } = await routeContext.params

  const handler = withApiMiddleware(
    async (_req: NextRequest, context: ApiContext) => {
      const userId = context.userId
      if (!userId) return json({ error: 'not_authenticated' }, 401)
      if (!ID_RE.test(id)) return json({ error: 'not_found' }, 404)
      const rec = await findForOwner(id, userId)
      if (!rec) return json({ error: 'not_found' }, 404)
      if (rec.status !== 'completed') return json({ error: 'not_ready' }, 409)

      if (!rec.birthSnapshot) return json({ error: 'nothing_to_share' }, 422)

      const lang = enabledLocale(rec.locale)
      try {
        // 점성 없이 사주만(빠르고 결정론) — 요약에 쓰는 건 입춘 시각·세운·월 경계·관계뿐.
        const facts = await buildYearReportFacts(snapshotToFactsInput(rec.birthSnapshot), {
          now: new Date(),
          targetYear: YEAR_REPORT_TARGET_YEAR,
          astro: false,
        })
        const payload = buildYearReportShare(facts, lang)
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
        // 만드는 사이 계정이 지워졌으면 링크도 남기지 않는다.
        if ((await memberExists(userId)) === false) {
          await prisma.sharedResult.deleteMany({ where: { id: shared.id } })
          return json({ error: 'not_found' }, 404)
        }
        return json({ shareId: shared.id, url: `/shared/${shared.id}` })
      } catch (err) {
        // 출생 값은 남기지 않는다 — id 와 오류 메시지만.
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
