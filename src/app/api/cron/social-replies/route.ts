// src/app/api/cron/social-replies/route.ts
//
// 우리 Threads·Instagram 글에 달린 댓글에 짧은 답글을 자동으로 단다(하루 8회, 약 2시간마다).
// 기본 off — SOCIAL_AUTO_REPLY=on 일 때만. 꺼져 있거나 정지·예산 off 여도 위기 전용 스캔(읽기 +
// 위기 댓글 관리자 푸시, 답글·숨김·Claude 없음)은 돈다(SOCIAL_CRISIS_ALERT=off 면 그것도 없음).
// 판단(답글/스킵/어드민 플래그)과 본문은
// Claude 가 쓰되 소셜 예산 가드를 지나고, 결정론 필터·검증이 앞뒤를 막는다
// (src/lib/social/replies). 답글은 리딩을 계산·언급하지 않고 출생 정보를 되풀이하지 않는다.
// 보안은 다른 cron 과 동일: IP 레이트리밋 → timing-safe CRON_SECRET. 겹치는 실행은
// 실행 락(social:lock:replies-run)이 막는다.
//
// Vercel cron: vercel.json — 13:40 / 15:40 / 17:40 / 19:40 / 21:40 / 23:40 / 01:40 / 03:40 UTC
// (≈ 미국 동부 오전 8:40 ~ 밤 10:40, 서머타임엔 +1시간; 발행 :05 의 35분 뒤). Hobby 플랜은 하루 1회
// 크론을 그 시(hour) 안 아무 때나 실행하므로 실제 간격은 1~3시간으로 흔들릴 수 있다 — 실행 락이
// 겹침을 막고, 새 댓글이 없으면 Claude 호출 0회(runReplies).
//
// 23:40 UTC 실행(한국시간 08:40)이 낮에 처음 도는 작업이라, 밤에 미뤄 둔 관리자 폰 알림도
// 여기서 배달한다(@/lib/admin/adminAlert — 답글 설정과 무관, 실패해도 throw 하지 않음).

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { deliverHeldAdminAlerts } from '@/lib/admin/adminAlert'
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
  await deliverHeldAdminAlerts()
  try {
    const report = await runReplies({ deadlineMs: start + RUN_DEADLINE_MS })
    if (report.skippedRun) {
      return NextResponse.json({
        success: true,
        skipped: report.skippedRun,
        dayKey: report.dayKey,
        mode: report.mode,
        // 답글은 건너뛰어도 위기 전용 스캔(읽기 + 위기 플래그 + 관리자 푸시)은 돌았을 수 있다.
        ...(report.crisisOnly
          ? {
              crisisScan: {
                scanned: report.scanned,
                flagged: report.flaggedSensitive,
                crisisAlerts: report.crisisAlerts,
              },
            }
          : {}),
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
