// src/app/api/cron/year-report-settle/route.ts
//
// 신년 리포트 — 멈춘 구매 시도 정리 크론. 서버 함수가 생성 도중 죽으면(시간 초과·플랫폼 종료)
// 스트림 콜백이 돌지 않아 '차감됐는데 리포트 없음'으로 남는다. 보기 페이지·같은 사용자의 다음
// 요청·어드민 화면도 정리하지만, 탭을 닫고 다시 오지 않는 사람을 위해 하루 네 번 전체를 훑어
// 실패 처리 + 1회 환불한다(settleStaleYearReports — 환불 잠금은 행의 refundedAt).
// 판매 플래그(YEAR_REPORT_2027)와 무관하게 돈다 — 판매를 닫아도 받은 돈은 정리돼야 한다.
// 보안은 다른 cron 과 같다: IP 레이트리밋 → timing-safe CRON_SECRET. 출생 정보는 읽지 않는다.
//
// Vercel cron: vercel.json — 매일 00:50 / 06:50 / 12:50 / 18:50 UTC.

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { settleStaleYearReports } from '@/lib/destiny/yearReport/service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** 한 번에 정리할 최대 시도 수 — 남으면 다음 실행이 이어서 한다. */
const SETTLE_LIMIT = 100

function validateCronSecret(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    logger.error('[Cron year-report-settle] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(authHeader ?? '', `Bearer ${cronSecret}`)
}

async function handle(request: Request, now: Date = new Date()): Promise<NextResponse> {
  const ip = getClientIp(request.headers)
  const rl = await rateLimit(`cron:year-report-settle:${ip}`, { limit: 5, windowSeconds: 60 })
  if (!rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/year-report-settle',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const settled = await settleStaleYearReports(now, { limit: SETTLE_LIMIT })
  if (settled > 0) logger.info('[Cron year-report-settle] settled stale attempts', { settled })
  return NextResponse.json({ success: true, settled })
}

export async function GET(request: Request) {
  return handle(request)
}

export async function POST(request: Request) {
  return handle(request)
}
