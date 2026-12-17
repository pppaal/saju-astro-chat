// src/app/api/cron/social-learn/route.ts
//
// 주간 학습 루프 — 지난 14일 발행 게시물의 성과 지표를 Claude 에 한 번 보여주고
// "무엇이 먹혔고 무엇을 피할지" 플레이북(최대 6줄, 근거 포함)을 받아 저장한다
// (src/lib/social/learn.ts). 다음 초안부터 시스템 프롬프트에 데이터 블록으로 들어간다.
// 기본 on — SOCIAL_LEARNING=off 면 아무것도 하지 않는다. 지표가 붙은 게시물이 10건
// 미만이면 Claude 를 부르지 않는다. 비용은 소셜 예산 가드(llm.ts)를 지난다.
// 보안은 다른 cron 과 동일: IP 레이트리밋 → timing-safe CRON_SECRET. 겹치는 실행은
// 실행 락(social:lock:learn)이 막는다.
// 학습 뒤에 주간 오너 브리핑(weeklyBrief.ts — 베스트/아쉬운 글, 링크 클릭 추세, 광고 후보)을
// 만들어 응답 brief 에 싣는다. 결정론·Claude 없음이라 학습이 꺼져 있거나 실패해도 만든다.
//
// Vercel cron: vercel.json — 매주 월·목 10:20 UTC (≈ 미국 동부 새벽, 그날 초안 마지막 실행 전).
// 월요일은 늘, 목요일은 지출 조절기(spend.ts getSocialBoost)가 부스트일 때만 Claude 를 부른다
// (requireBoost — 아니면 skipped_governor). 주간 브리핑(결정론)은 두 실행 모두 만든다.

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { runWeeklyLearning } from '@/lib/social/learn'
import { buildWeeklyBrief } from '@/lib/social/weeklyBrief'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 학습 호출 1회(effort high, 정책 timeout 200초, 재시도 없음, 280초에 abort) — Vercel Pro 상한.
export const maxDuration = 300

const RUN_LOCK_KEY = 'social:lock:learn'
const RUN_LOCK_TTL_SECONDS = 290
// 진행 중인 Claude 호출을 abort 하는 내부 마감(함수 시작 기준) — catch/finally·로그가 돈다.
const CALL_DEADLINE_MS = 280_000

function validateCronSecret(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    logger.error('[Cron social-learn] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(authHeader ?? '', `Bearer ${cronSecret}`)
}

async function handle(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request.headers)
  const rl = await rateLimit(`cron:social-learn:${ip}`, { limit: 5, windowSeconds: 60 })
  if (!rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/social-learn',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // false = 다른 실행이 진행 중 → 건너뜀. null = 락 확인 불가(Redis 없음) → 단일 실행 가정
  // (그 경우 예산 장부도 읽을 수 없어 off 모드 — Claude 호출은 어차피 막힌다).
  const start = Date.now()
  const lock = await cacheSetNx(RUN_LOCK_KEY, String(start), RUN_LOCK_TTL_SECONDS)
  if (lock === false) {
    return NextResponse.json({ success: true, skipped: 'locked' })
  }
  try {
    // 월요일(UTC) 이 아닌 실행 = 목요일 추가 실행 → 조절기가 부스트일 때만.
    const extraRun = new Date(start).getUTCDay() !== 1
    const result = await runWeeklyLearning(new Date(start), {
      deadlineMs: start + CALL_DEADLINE_MS,
      ...(extraRun ? { requireBoost: true } : {}),
    })
    let brief: { linesKo: string[]; postsWithMetrics: number; boostPicked: boolean } | null = null
    try {
      const b = await buildWeeklyBrief(new Date(start))
      brief = {
        linesKo: b.linesKo,
        postsWithMetrics: b.postsWithMetrics,
        boostPicked: b.boost.ok,
      }
    } catch (error) {
      logger.warn('[Cron social-learn] weekly brief failed', {
        error: error instanceof Error ? error.message : 'unknown',
      })
    }
    logger.info('[Cron social-learn] done', {
      status: result.status,
      posts: result.posts,
      usd: result.usd,
      reason: result.reason,
      briefPosts: brief?.postsWithMetrics ?? null,
      boostPicked: brief?.boostPicked ?? null,
    })
    return NextResponse.json({ success: true, ...result, brief })
  } catch (error) {
    logger.error('[Cron social-learn] failed', {
      error: error instanceof Error ? error.message : 'unknown',
    })
    return NextResponse.json({ success: false, error: 'learning_failed' }, { status: 500 })
  } finally {
    if (lock === true) await cacheDel(RUN_LOCK_KEY)
  }
}

// 크론 전용: 모든 작업 전에 CRON_SECRET bearer(timing-safe) + rateLimit 로 인증한다 —
// 다른 cron 라우트와 같은 감사된 방식(공용 API 미들웨어의 사용자 인증 모델은 기계 호출자에 안 맞음).
// eslint-disable-next-line local/api-route-protection -- cron: CRON_SECRET bearer + rateLimit (see handle)
export async function GET(request: Request) {
  return handle(request)
}
// eslint-disable-next-line local/api-route-protection -- cron: CRON_SECRET bearer + rateLimit (see handle)
export async function POST(request: Request) {
  return handle(request)
}
