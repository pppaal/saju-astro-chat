/**
 * Funnel Event Beacon
 *
 * POST /api/track/funnel  { event }
 *
 * 클라이언트(무료 리포트 결과 화면·CTA 클릭)에서 부르는 경량 퍼널 비콘.
 * 서버 인메모리 카운터(recordCounter)는 클라에서 직접 못 부르므로, 화이트리스트된
 * 이벤트만 받아 `funnel.<event>` 카운터로 집계한다(Prometheus/OTLP 스크랩).
 *
 * 카디널리티 폭주를 막으려고 event 는 고정 allowlist 로만 받는다 — 임의 문자열
 * 금지. best-effort 라 실패해도 사용자 페이지에 영향 주지 않게 200 으로 흡수한다.
 *
 * 인메모리 카운터는 재시작마다 사라지고 인스턴스마다 따로라, 같은 이벤트를 FunnelEvent
 * 테이블에도 남긴다(어드민 무료 퍼널 화면이 ET 하루 단위로 읽음). 사람 키는 userId 또는
 * 일별 회전 익명 해시(visitorId)뿐 — 경로·본문 없이 이벤트 이름만.
 */

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createSimpleGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { recordCounter } from '@/lib/metrics/index'
import { prisma } from '@/lib/db/prisma'
import { recordFunnelEvent } from '@/lib/funnel/funnelEventStore'
import { dailyVisitorHash } from '@/lib/analytics/visitorHash'

export const dynamic = 'force-dynamic'

// 허용 이벤트 — 무료 퍼널 단계. 새 단계는 여기 추가해야만 집계된다.
const FUNNEL_EVENTS = [
  'integrated_report.viewed',
  'integrated_report.counselor_cta',
  'compat_free.report_viewed',
  'compat_free.counselor_cta',
  'referral.link_clicked',
  'referral.invite_clicked',
  // 바이럴 루프 계측 — trackFunnel.ts 의 FunnelEvent 와 동일하게 유지.
  'compat_free.share_clicked',
  'compat_free.share_link',
  'compat_free.share_image',
  'compat_free.invite_landed',
  'compat_free.invite_prefilled',
  'compat_free.invite_converted',
  'integrated_report.share_clicked',
  'integrated_report.invite_landed',
  'integrated_report.invite_converted',
  // /destiny 인생유형 공유 — trackFunnel.ts 의 FunnelEvent 와 동일하게 유지.
  'destiny.share_link',
  'destiny.share_image',
  // 무료 결과(/destiny·/calendar) → 상담사 — 기본 버튼 vs 추천 첫 질문(입력창 미리 채움).
  'destiny.counselor_cta',
  'destiny.counselor_question',
  'calendar.counselor_cta',
  'calendar.counselor_question',
  'calendar.day_open',
  'calendar.add_to_calendar',
  'calendar.counselor_day',
  // 성장 계획 #3 — 무료 달력 · 무료 2027 미리보기 단계. trackFunnel.ts 의 FunnelEvent 와 동일하게 유지.
  'calendar.form_view',
  'calendar.shown',
  'calendar.why_open',
  'calendar.share',
  'calendar.month_switch',
  'year.form_view',
  'year.preview_view',
  'year.unlock_click',
  'year.card_saved',
  'calendar.year_click',
  'year.calendar_click',
  'home_new.view',
  'home_new.calendar',
  'home_new.door_ask',
  'home_new.door_tarot',
  'home_new.door_year',
  'home_new.door_pair',
  'home_new.more',
  'home_back.view',
  'home_back.calendar',
  'home_back.door_ask',
  'home_back.door_tarot',
  'home_back.door_year',
  'home_back.door_pair',
  'home_back.more',
  'home_back.not_you',
] as const

const funnelSchema = z.object({ event: z.enum(FUNNEL_EVENTS) })

export const POST = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    const raw = await req.json().catch(() => ({}))
    const parsed = funnelSchema.safeParse(raw)
    // 형식 불일치(허용 외 이벤트 등)는 422 대신 조용히 흡수 — 비콘 best-effort.
    if (!parsed.success) return apiSuccess({ skipped: true } as Record<string, unknown>)

    recordCounter(`funnel.${parsed.data.event}`, 1)
    // 영구 저장(best-effort — 실패해도 throw 하지 않음). 봇 UA 는 카운터와 달리 DB 엔 안 남긴다.
    const ua = req.headers.get('user-agent') || ''
    if (!/bot|crawl|spider|slurp|bingpreview|facebookexternalhit/i.test(ua)) {
      await recordFunnelEvent(prisma, {
        type: parsed.data.event,
        visitorId: dailyVisitorHash(context.ip || 'unknown', ua),
        userId: context.userId ?? null,
      })
    }
    return apiSuccess({ ok: true } as Record<string, unknown>)
  },
  createSimpleGuard({ route: '/api/track/funnel', limit: 120, windowSeconds: 60 })
)
