// src/app/api/cron/social-insights/route.ts
//
// 발행된 Threads·Instagram 게시물의 조회수/좋아요를 매일 자동 수집 — 어드민이 버튼을
// 누르지 않아도 대시보드가 항상 최신이 되도록. 최근 7일(인덱스 기준)만 갱신
// — 그 이후 글은 수치가 사실상 굳는다. 보안은 다른 cron 과 동일.
// 주간 학습 루프(social-learn)가 이 지표로 플레이북을 만든다. 저장은 metrics 만 병합
// (insights.ts) — 발행 크론과 겹쳐도 발행 기록을 덮지 않는다. IG 지표 요청이 종류별로
// 거절되면 한 실행 동안 기억해(igMemo) 같은 실패를 게시물마다 되풀이하지 않는다.
// 끝으로 Threads 계정 스냅샷(팔로워 수 + 최근 24시간 링크 클릭, threadsAccount.ts)을
// 그날 하나 저장한다 — 읽기만, Claude 호출 없음. Last: how many people our posts reached (reach/numbers.ts).
//
// Vercel cron: vercel.json — 매일 22:30 UTC (≈ 미국 동부 오후 5:30/6:30).

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { listDraftDates } from '@/lib/social/draftStore'
import { insightsConfigured, newIgFetchMemo, refreshMetricsForDate } from '@/lib/social/insights'
import { snapshotReach } from '@/lib/social/reach/numbers'
import { snapshotThreadsAccount, threadsAccountConfigured } from '@/lib/social/threadsAccount'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 하루 기본 6건(Threads 4 + IG 2, env 로 각 최대 10) × 7일 × 게시물당 1~2회 조회 — 순차라 넉넉히.
export const maxDuration = 300

const REFRESH_RECENT_DATES = 7
// 내부 마감(함수 시작 기준) — 이후엔 새 날짜를 시작하지 않는다(남은 날짜는 다음 날 갱신).
const RUN_DEADLINE_MS = 250_000

function validateCronSecret(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    logger.error('[Cron social-insights] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(authHeader ?? '', `Bearer ${cronSecret}`)
}

async function handle(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request.headers)
  const rl = await rateLimit(`cron:social-insights:${ip}`, { limit: 5, windowSeconds: 60 })
  if (!rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/social-insights',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!insightsConfigured()) {
    return NextResponse.json({ success: true, skipped: 'not_configured' })
  }

  const start = Date.now()
  const dates = (await listDraftDates()).slice(0, REFRESH_RECENT_DATES)
  let totalUpdated = 0
  let firstError: string | null = null
  let refreshedDates = 0
  const igMemo = newIgFetchMemo()
  for (const date of dates) {
    if (Date.now() - start > RUN_DEADLINE_MS) break
    refreshedDates += 1
    const { updated, firstError: err } = await refreshMetricsForDate(date, { igMemo })
    totalUpdated += updated
    if (err && !firstError) firstError = err
  }

  // 계정 스냅샷 — 게시물 갱신이 마감에 걸렸어도 남은 시간이 있으면 한다(호출 2번).
  let threadsAccount: string = 'not_configured'
  if (threadsAccountConfigured() && Date.now() - start <= RUN_DEADLINE_MS) {
    try {
      threadsAccount = (await snapshotThreadsAccount()).status
    } catch (error) {
      threadsAccount = 'error'
      logger.warn('[Cron social-insights] threads account snapshot failed', {
        error: error instanceof Error ? error.message : 'unknown',
      })
    }
  }

  // How many people our posts reached: after the posts and the followers, because it adds them up.
  const reachDays =
    Date.now() - start <= RUN_DEADLINE_MS
      ? await snapshotReach(new Date(), { deadlineMs: start + RUN_DEADLINE_MS })
      : 0

  logger.info('[Cron social-insights] done', {
    dates: refreshedDates,
    totalUpdated,
    firstError,
    threadsAccount,
    reachDays,
    igCoreOnly: [...igMemo.coreOnly],
    igTapsUnsupported: igMemo.tapsUnsupported,
  })
  // 부분 실패(권한 등)는 200 + 필드로 보고 — 게시물 0건인 날이 섞여 있는 게
  // 정상 상태라, 여기서 5xx 를 내면 노이즈 알람이 된다.
  return NextResponse.json({
    success: true,
    dates: refreshedDates,
    updated: totalUpdated,
    firstError,
    threadsAccount,
    reachDays,
  })
}

export async function GET(request: Request) {
  return handle(request)
}
export async function POST(request: Request) {
  return handle(request)
}
