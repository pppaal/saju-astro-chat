/**
 * Paywall / Funnel Event Beacon
 *
 * POST /api/track/event  { type, path?, source?, context?, pack? }
 *
 * 결제 길목 단계(로그인 안내·인앱 구글 막힘·크레딧 소진·스타터 제안/클릭·결제창 이동·
 * 결제 완료 도착)를 FunnelEvent 테이블에 영구 저장한다. 어드민 무료 퍼널 화면이 미국
 * 동부(ET) 하루 단위로 센다. 클라이언트는 src/lib/metrics/trackFunnelEvent.ts.
 *
 * 공개 비콘 — 로그인 불필요. withApiMiddleware 가 CSRF(Origin 검증, POST)·IP/사용자별
 * 레이트리밋을 건다. 본문은 zod 로 고정 목록·고정 라벨만 받는다(자유 텍스트 금지).
 * 개인정보 없음: 사람은 userId(로그인) 또는 일별 회전 익명 해시(visitorId), 경로는
 * pathname 만이고 경로 문자(영숫자 / _ . ~ -) 외가 섞이면 버린다(sanitizeEventPath — 자유
 * 텍스트 차단), 인앱 표시는 UA 토큰(원본 UA 미저장). 누구를 세지 않는지는
 * analytics/countedVisitor(로봇·테스트 브라우저·방문 수에서 뺀 기기·로그인한 관리자).
 */

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createSimpleGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { CREDIT_PACKS, type CreditPackType } from '@/lib/config/pricing'
import {
  FUNNEL_EVENT_CONTEXTS,
  FUNNEL_EVENT_SOURCE_RE,
  FUNNEL_EVENT_TYPES,
} from '@/lib/metrics/funnelEventTypes'
import { recordFunnelEvent, sanitizeEventPath } from '@/lib/funnel/funnelEventStore'
import { isCountedVisitor } from '@/lib/analytics/countedVisitor'
import { dailyVisitorHash } from '@/lib/analytics/visitorHash'
import { detectSocialInApp } from '@/lib/auth/detectInAppBrowser'
import { formatZodErrors } from '@/lib/api/zodValidation'

export const dynamic = 'force-dynamic'

const PACK_IDS = Object.keys(CREDIT_PACKS) as [CreditPackType, ...CreditPackType[]]

const funnelEventBodySchema = z
  .object({
    type: z.enum(FUNNEL_EVENT_TYPES),
    path: z.string().max(300).optional(),
    source: z.string().regex(FUNNEL_EVENT_SOURCE_RE).optional(),
    context: z.enum(FUNNEL_EVENT_CONTEXTS).optional(),
    pack: z.enum(PACK_IDS).optional(),
  })
  .strict()

export const POST = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    const raw = await req.json().catch(() => null)
    const parsed = funnelEventBodySchema.safeParse(raw)
    if (!parsed.success) {
      return apiError(
        ErrorCodes.VALIDATION_ERROR,
        'invalid funnel event',
        formatZodErrors(parsed.error)
      )
    }
    const body = parsed.data
    if (!(await isCountedVisitor(req, context))) {
      return apiSuccess({ skipped: true } as Record<string, unknown>)
    }
    const ua = req.headers.get('user-agent') || ''

    const meta: Record<string, string> = {}
    if (body.context) meta.context = body.context
    if (body.pack) meta.pack = body.pack
    const inApp = detectSocialInApp(ua)
    if (inApp !== 'none') meta.inApp = inApp

    // best-effort — DB 쓰기 실패(테이블 부재 포함 — 공개 경로라 DDL 없이 건너뜀)도 200 으로 흡수.
    const ok = await recordFunnelEvent(prisma, {
      type: body.type,
      visitorId: dailyVisitorHash(context.ip || 'unknown', ua),
      userId: context.userId ?? null,
      path: sanitizeEventPath(body.path),
      source: body.source ?? null,
      meta,
    })
    return apiSuccess((ok ? { ok: true } : { skipped: true }) as Record<string, unknown>)
  },
  {
    ...createSimpleGuard({ route: '/api/track/event', limit: 60, windowSeconds: 60 }),
    // 이벤트 1건은 수백 바이트 — 큰 본문은 버퍼링 전에 413.
    maxBodyBytes: 2048,
  }
)
