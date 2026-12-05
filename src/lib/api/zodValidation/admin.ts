/**
 * Admin Zod Schemas - 어드민 통계/모니터링 라우트 쿼리 검증
 *
 * 어드민 GET 라우트들은 전부 `?days=N` 하나로 조회 기간을 받는다.
 * 예전엔 parseInt + clamp 로 잘못된 값을 조용히 기본값으로 흡수했는데,
 * 운영자가 오타(days=abc, days=0)를 내면 의도와 다른 기간이 그대로
 * 렌더되는 걸 알아챌 수 없었다 → 잘못된 값은 422 로 명시 거부한다.
 */

import { z } from 'zod'
import { isValidGregorianDate } from './common'

/** days 쿼리 스키마 팩토리 — 라우트마다 상한/기본값이 달라 파라미터화. */
function createAdminDaysQuerySchema(options: { maxDays: number; defaultDays: number }) {
  return z.object({
    days: z.coerce.number().int().min(1).max(options.maxDays).default(options.defaultDays),
  })
}

/** anomalies / audit-log / funnel / revenue / usage — 1~365일, 기본 30일 */
export const adminDaysQuerySchema = createAdminDaysQuerySchema({ maxDays: 365, defaultDays: 30 })

/** webhook-events — Stripe 이벤트 로그는 단기 모니터링 용도라 1~90일, 기본 7일 */
export const adminWebhookEventsQuerySchema = createAdminDaysQuerySchema({
  maxDays: 90,
  defaultDays: 7,
})

export type AdminDaysQueryValidated = z.infer<typeof adminDaysQuerySchema>

// ============ Social drafts (admin/social/*) ============

/**
 * 소셜 초안 날짜 키 — 'YYYY-MM-DD' 이면서 실제 있는 날짜(2026-02-30 거부).
 * 예전엔 정규식만 보고 어긋나면 조용히 '오늘(KST)'로 바꿔, 오타 난 날짜로 '다시 생성'을
 * 누르면 오늘 초안이 재생성(LLM 호출 + 미발행분 교체)됐다 → 이제 422 로 거부한다.
 */
const socialDateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  .refine(isValidGregorianDate, { message: 'Invalid date' })

/** GET /api/admin/social/drafts?date= — 비거나 없으면 오늘(KST). */
export const adminSocialDraftsQuerySchema = z.object({
  date: z.preprocess(
    (v) => (v === '' || v == null ? undefined : v),
    socialDateKeySchema.optional()
  ),
})

/** POST /api/admin/social/generate { date?, force? } — 본문이 없으면 오늘(KST) · force=false. */
export const adminSocialGenerateBodySchema = z.object({
  date: socialDateKeySchema.optional(),
  force: z.boolean().optional(),
})
