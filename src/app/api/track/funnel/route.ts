/**
 * Funnel Event Beacon
 *
 * POST /api/track/funnel  { event, pack?, surface?, cards? }
 *
 * 클라이언트(무료 리포트 결과 화면·CTA 클릭)에서 부르는 경량 퍼널 비콘.
 * 서버 인메모리 카운터(recordCounter)는 클라에서 직접 못 부르므로, 화이트리스트된
 * 이벤트만 받아 `funnel.<event>` 카운터로 집계한다(Prometheus/OTLP 스크랩).
 *
 * 카디널리티 폭주를 막으려고 event 는 고정 allowlist 로만 받는다 — 임의 문자열
 * 금지. best-effort 라 실패해도 사용자 페이지에 영향 주지 않게 200 으로 흡수한다.
 */

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  withApiMiddleware,
  createSimpleGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { recordCounter } from '@/lib/metrics'
import {
  FUNNEL_EVENTS,
  FUNNEL_MAX_CARDS,
  FUNNEL_PACKS,
  FUNNEL_SURFACES,
  pickFunnelLabels,
} from '@/lib/metrics/funnelEvents'

export const dynamic = 'force-dynamic'

// 허용 이벤트 — funnelEvents.ts 의 FUNNEL_EVENTS(SSOT). 새 단계는 거기 추가해야만 집계된다.
// 라벨도 고정 값만(팩 id · 표면 · 1..10 장) — 그 밖의 키는 zod 가 버리고, 이벤트가 허용하지
// 않는 라벨은 pickFunnelLabels 가 버린다. 값이 틀리면 이벤트째 skipped(조용히 흡수).
const funnelSchema = z.object({
  event: z.enum(FUNNEL_EVENTS),
  pack: z.enum(FUNNEL_PACKS).optional(),
  surface: z.enum(FUNNEL_SURFACES).optional(),
  cards: z.number().int().min(1).max(FUNNEL_MAX_CARDS).optional(),
})

// 비로그인 공개 비콘 — 본문은 `{ event, … }` 한 줄(수십 바이트)이다. 상한이 없으면 익명
// 호출자가 거대 본문을 보내 req.json() 버퍼링을 강제할 수 있으므로 4KB 로 413 선차단.
const FUNNEL_MAX_BODY_BYTES = 4 * 1024

export const POST = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    const raw = await req.json().catch(() => ({}))
    const parsed = funnelSchema.safeParse(raw)
    // 형식 불일치(허용 외 이벤트 등)는 422 대신 조용히 흡수 — 비콘 best-effort.
    if (!parsed.success) return apiSuccess({ skipped: true } as Record<string, unknown>)

    const { event, ...labels } = parsed.data
    const picked = pickFunnelLabels(event, labels)
    // 라벨 없는 이벤트는 예전과 같은 시리즈(`funnel.<event>`, 라벨 없음)로 센다.
    if (picked) recordCounter(`funnel.${event}`, 1, picked)
    else recordCounter(`funnel.${event}`, 1)
    return apiSuccess({ ok: true } as Record<string, unknown>)
  },
  createSimpleGuard({
    route: '/api/track/funnel',
    limit: 120,
    windowSeconds: 60,
    maxBodyBytes: FUNNEL_MAX_BODY_BYTES,
  })
)
