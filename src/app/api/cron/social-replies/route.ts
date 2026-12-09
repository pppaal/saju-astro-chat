// src/app/api/cron/social-replies/route.ts
//
// 우리 Threads·Instagram 글에 달린 댓글에 짧은 답글을 자동으로 단다(하루 4회).
// 기본 off — SOCIAL_AUTO_REPLY=on 일 때만. 판단(답글/스킵/어드민 플래그)과 본문은
// Claude 가 쓰되 소셜 예산 가드를 지나고, 결정론 필터·검증이 앞뒤를 막는다
// (src/lib/social/replies). 답글은 리딩을 계산·언급하지 않고 출생 정보를 되풀이하지 않는다.
// 보안은 다른 cron 과 동일: IP 레이트리밋 → timing-safe CRON_SECRET. 겹치는 실행은
// 실행 락(social:lock:replies-run)이 막는다.
//
// Vercel cron: vercel.json — 14:40 / 18:40 / 22:40 / 02:40 UTC (≈ 미국 동부 오전~밤).

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { runReplies } from '@/lib/social/replies'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 댓글 조회 + 댓글당 Claude 1회 + 게시 — 순차 처리라 넉넉히.
export const maxDuration = 300

// 내부 마감(함수 시작 기준). 락 TTL(290초)보다 짧게.
const RUN_DEADLINE_MS = 270_000

function validateCronSecret(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    logger.error('[Cron social-replies] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(authHeader ?? '', `Bearer ${cronSecret}`)
}

async function handle(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request.headers)
  const rl = await rateLimit(`cron:social-replies:${ip}`, { limit: 5, windowSeconds: 60 })
  if (!rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/social-replies',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const start = Date.now()
  try {
    const report = await runReplies({ deadlineMs: start + RUN_DEADLINE_MS })
    if (report.skippedRun) {
      return NextResponse.json({
        success: true,
        skipped: report.skippedRun,
        dayKey: report.dayKey,
        mode: report.mode,
      })
    }
    return NextResponse.json({ success: true, report })
  } catch (error) {
    logger.error('[Cron social-replies] failed', {
      error: error instanceof Error ? error.message : 'unknown',
    })
    return NextResponse.json({ success: false, error: 'replies_failed' }, { status: 500 })
  }
}

// 크론 전용: 모든 작업 전에 CRON_SECRET bearer(timing-safe) + rateLimit 로 인증한다 —
// 다른 cron 라우트와 같은 감사된 방식(withApiMiddleware 의 사용자 인증 모델은 기계 호출자에 안 맞음).
// eslint-disable-next-line local/api-route-protection -- cron: CRON_SECRET bearer + rateLimit (see handle)
export async function GET(request: Request) {
  return handle(request)
}
// eslint-disable-next-line local/api-route-protection -- cron: CRON_SECRET bearer + rateLimit (see handle)
export async function POST(request: Request) {
  return handle(request)
}
