// src/app/api/admin/year-report/route.ts
//
// 신년 리포트(2027) 운영 지표 — 미국 동부(ET) 날짜별 생성 · 완성 · 환불 건수.
// 판매 플래그(YEAR_REPORT_2027)와 무관하게 연다(어드민 전용) — 판매를 닫은 뒤에도 환불·완성
// 건수를 보고, 멈춘 시도를 정리할 수 있어야 한다. salesOpen 으로 판매 상태를 알려 준다(패널은
// 판매가 닫혔고 건수가 0 이면 숨는다).
// 열 때마다 오래 멈춘 생성 시도를 먼저 정리한다(실패 + 1회 환불) — 함수가 생성 도중 죽은
// 시도가 '차감됐는데 리포트 없음'으로 남지 않게. 출생 정보·본문은 읽지 않는다(건수만).

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { adminDaysQuerySchema, formatZodErrors } from '@/lib/api/zodValidation'
import { logger } from '@/lib/logger'
import { recentSocialDayKeys, SOCIAL_DAY_TIMEZONE } from '@/lib/social/dayKey'
import {
  isYearReportEnabled,
  YEAR_REPORT_PRICE_CREDITS,
  YEAR_REPORT_TARGET_YEAR,
} from '@/lib/destiny/yearReport/config'
import { dailyCountsEt } from '@/lib/destiny/yearReport/store'
import { settleStaleYearReports } from '@/lib/destiny/yearReport/service'

export const dynamic = 'force-dynamic'

const DAY_MS = 24 * 60 * 60 * 1000

const guarded = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    const parsed = adminDaysQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams))
    if (!parsed.success) {
      return apiError(
        ErrorCodes.VALIDATION_ERROR,
        'days must be an integer between 1 and 365',
        formatZodErrors(parsed.error)
      )
    }
    const { days } = parsed.data
    const now = new Date()
    try {
      const settled = await settleStaleYearReports(now, { limit: 20 })
      const keys = recentSocialDayKeys(days, now)
      // ET 하루는 최대 25시간(DST) — 하루 여유를 두고 읽고 날짜 키로 거른다.
      const since = new Date(now.getTime() - (days + 1) * DAY_MS)
      const counts = await dailyCountsEt(since)
      const byDay = new Map(counts.map((c) => [c.day, c]))
      const daily = keys.map(
        (day) => byDay.get(day) ?? { day, created: 0, completed: 0, refunded: 0 }
      )
      const totals = daily.reduce(
        (t, d) => ({
          created: t.created + d.created,
          completed: t.completed + d.completed,
          refunded: t.refunded + d.refunded,
        }),
        { created: 0, completed: 0, refunded: 0 }
      )
      return apiSuccess({
        year: YEAR_REPORT_TARGET_YEAR,
        priceCredits: YEAR_REPORT_PRICE_CREDITS,
        timeZone: SOCIAL_DAY_TIMEZONE,
        rangeDays: days,
        salesOpen: isYearReportEnabled(),
        settledStale: settled,
        totals,
        daily,
      })
    } catch (err) {
      logger.error('[admin/year-report] failed', {
        err: err instanceof Error ? err.message : String(err),
      })
      return apiError(ErrorCodes.INTERNAL_ERROR, 'year report stats failed')
    }
  },
  createAdminGuard({ route: 'admin/year-report', limit: 30 })
)

export async function GET(req: NextRequest) {
  return guarded(req)
}
