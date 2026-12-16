// src/app/api/cron/social-drafts/route.ts
//
// 매일 소셜 초안(카테고리 × 각도 = 기본 12건)을 미리 생성하고, 이어서 코드 렌더
// 비주얼(캐러셀 슬라이드·키네틱 릴스)을 만든다. 보안은 다른 cron 과 동일: IP
// 레이트리밋 → timing-safe CRON_SECRET. 멱등 — 없는 슬롯만 채우므로 같은 날 여러 번
// 돌아도 중복 생성 없음(1차 실행이 마감 안에 못 끝낸 슬롯은 2·3차 실행이 채운다).
// 실행 락(social:lock:drafts-cron:{date})으로 겹치는 실행을 막는다.
// 일시정지('drafts', pause.ts)면 초안·비주얼을 건너뛴다. 'all'(전체 정지)은 초안을 멈추지 않는다 —
// 이 크론은 하루 한 창에만 돌아 그 창을 놓치면 그날 게시가 0 이 된다. 정지 상태를 읽지 못하면
// 진행한다 — 초안은 내부·되돌릴 수 있는 일이라 Redis 한 번의 실패로 내일 큐를 비우지 않는다.
//
// Vercel cron: vercel.json — 08:35 / 09:05 / 09:35 / 10:05 / 10:35 UTC (≈ 미국 동부 새벽, 첫 발행
// 슬롯 12 UTC 전). 지출 조절기가 부스트인 날의 슬롯(deep 후보 high + high 심사)은 150초 창이
// 필요해서, 마지막 실행 전까지는 창이 모자란 슬롯을 다음 실행에 남긴다(allowDefer). 마지막
// 실행(10:30 UTC 이후)은 미루지 않고 보통 슬롯으로 내려서 만든다.

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { socialDayKey } from '@/lib/social/dayKey'
import { fillDailyDrafts, moreDraftRunsToday } from '@/lib/social/generateDrafts'
import { isPaused } from '@/lib/social/pause'
import { renderDailyVisuals, type VisualRunReport } from '@/lib/social/visuals'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 초안(best-of-N + 심사) + 비주얼 렌더까지 — Vercel Pro 상한.
export const maxDuration = 300

// 내부 마감(함수 시작 기준) — 초안은 200초(새 슬롯은 140초까지 시작, 진행 중인 Claude
// 호출은 250초에 abort), 비주얼은 275초까지(호출도 그때 abort). maxDuration 300 안에서
// catch/finally·로그가 반드시 돈다. 락 TTL 은 그보다 길게.
const FILL_DEADLINE_MS = 200_000
const FILL_CALL_DEADLINE_MS = 250_000
const VISUALS_DEADLINE_MS = 275_000
const RUN_LOCK_TTL_SECONDS = 290
// 오너가 일부러 소셜 AI 를 끈 예산 사유(spend.ts evaluateMode) — 초안 0 건이어도 오류가 아니다.
const OWNER_OFF_REASONS = new Set(['kill_switch', 'budget_zero'])

function validateCronSecret(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    logger.error('[Cron social-drafts] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(authHeader ?? '', `Bearer ${cronSecret}`)
}

async function handle(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request.headers)
  const rl = await rateLimit(`cron:social-drafts:${ip}`, { limit: 5, windowSeconds: 60 })
  if (!rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/social-drafts',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const start = Date.now()
  const date = socialDayKey()
  const lockKey = `social:lock:drafts-cron:${date}`
  // false = 다른 실행이 진행 중 → 건너뜀. null = 락 확인 불가(Redis 없음) → 단일 실행 가정.
  const lock = await cacheSetNx(lockKey, String(start), RUN_LOCK_TTL_SECONDS)
  if (lock === false) {
    return NextResponse.json({ success: true, date, skipped: 'locked' })
  }
  try {
    const paused = await isPaused('drafts')
    if (paused.paused) {
      logger.info('[Cron social-drafts] paused — drafts and visuals skipped', {
        date,
        by: paused.by,
        until: paused.until,
      })
      return NextResponse.json({ success: true, date, skipped: 'paused' })
    }
    // 생성만 담당 — 실제 발행은 social-publish 크론이 하루 상한 내에서 시간
    // 분산으로 처리한다("한 번에 우르르" 방지).
    const fill = await fillDailyDrafts(date, {
      deadlineMs: start + FILL_DEADLINE_MS,
      callDeadlineMs: start + FILL_CALL_DEADLINE_MS,
      allowDefer: moreDraftRunsToday(start),
    })
    // 그날 초안이 하나도 없다 = 오늘 게시 0 건. 200 성공으로 숨기지 않고 오류로 남긴다 —
    // 로그·크론 기록에 실패로 보인다(같은 창의 2·3차 실행은 원래대로 빈 슬롯을 다시 채운다).
    // 그릴 초안이 없으니 비주얼은 건너뛴다. (원인은 [social/llm] 경고의 reason·detail·apiError 에.)
    // 단 오너가 일부러 끈 경우(SOCIAL_LLM=off · 월 예산 0)는 오류가 아니다 — 경고 + 200 skipped.
    if (fill.total === 0 && fill.mode === 'off' && OWNER_OFF_REASONS.has(fill.budgetReason ?? '')) {
      logger.warn('[Cron social-drafts] social AI is switched off — no drafts today', {
        date,
        reason: fill.budgetReason,
      })
      return NextResponse.json({ success: true, date, skipped: 'llm_off', fill })
    }
    if (fill.total === 0) {
      logger.error('[Cron social-drafts] no drafts saved for the day — nothing will post', {
        date,
        fill,
      })
      return NextResponse.json({ success: false, date, error: 'no_drafts', fill }, { status: 500 })
    }
    let visuals: VisualRunReport | null = null
    try {
      visuals = await renderDailyVisuals(date, { deadlineMs: start + VISUALS_DEADLINE_MS })
    } catch (error) {
      // 비주얼 실패는 초안에 영향 없음(이미지 발행 폴백) — 리포트만 null.
      logger.error('[Cron social-drafts] visuals failed', { date, error })
    }
    return NextResponse.json({ success: true, date, fill, visuals })
  } catch (error) {
    logger.error('[Cron social-drafts] generation failed', { date, error })
    return NextResponse.json({ success: false, error: 'generation_failed' }, { status: 500 })
  } finally {
    if (lock === true) await cacheDel(lockKey)
  }
}

export async function GET(request: Request) {
  return handle(request)
}
export async function POST(request: Request) {
  return handle(request)
}
