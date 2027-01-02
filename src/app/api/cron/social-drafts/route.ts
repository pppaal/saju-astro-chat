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
// 비주얼(IG 캐러셀·릴스 대상 고르기)은 그날 슬롯이 다 찼거나 마지막 실행일 때만 — 앞 실행이
// 먼저 만든 몇 개(시리즈·타로 A/B·사주 A)에서만 고르면 IG 가 같은 소재·카테고리로 쏠린다.
// 경보: 그날 초안 0 건 → no_drafts(500). 마지막 실행에 한 플랫폼만 나갈 초안 0 건 →
// platform_starved:ig|threads(500, 비주얼은 돈 뒤).
// 만화 날(SOCIAL_TOONS)에는 위 생성·비주얼 대신 그날 만화를 만든다(handleToons, 경보는 같다 —
// 몇 자리만 비면 toon_missing:instagram:sky,…). 그날 글 한 편(reach/texts.ts)도 저장하고, 시간이 남으면
// 내일 것을 미리 만든다 — 그래서 거절된 만화를 다시 그릴 하루가 있다. 글·내일 것이 없어도 경보는 없다.

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { socialDayKey } from '@/lib/social/dayKey'
import { appendDrafts, getDrafts } from '@/lib/social/draftStore'
import { fillDailyDrafts, moreDraftRunsToday } from '@/lib/social/generateDrafts'
import { isPaused } from '@/lib/social/pause'
import { starvedPlatforms } from '@/lib/social/schedule'
import { shiftDate, toonDay } from '@/lib/social/toon/pipeline/config'
import { fillToonDay, toonAlarm, type ToonFillReport } from '@/lib/social/toon/pipeline/make'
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
// 만화 날 — 작가는 이때까지, 그 뒤는 그림 확인과 저장.
const TOON_WRITER_DEADLINE_MS = 220_000
// 내일 만화는 이때까지만 시작한다 — 작가 한 번(80초)과 그림·저장이 마감 안에 끝나게.
const TOMORROW_START_MS = 130_000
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

/** Stores the written post of a day, once. Never throws: a missing text stops no comic. */
async function storeReachText(date: string, now: Date): Promise<void> {
  try {
    if (!toonDay(date) || (await getDrafts(date)).some((d) => d.extra?.kind === 'text')) return
    const { reachTextDraft } = await import('@/lib/social/reach/texts')
    const draft = await reachTextDraft(date, now)
    if (draft) await appendDrafts(date, [draft])
  } catch (error) {
    logger.warn('[Cron social-drafts] no written post', { date, error })
  }
}

/** Tomorrow's comics and text, while there is time. Never throws: tomorrow's own runs fill what is missing. */
async function prepareTomorrow(date: string, start: number): Promise<ToonFillReport | null> {
  const tomorrow = shiftDate(date, 1)
  const now = new Date(start)
  await storeReachText(tomorrow, now)
  if (!toonDay(tomorrow) || Date.now() - start > TOMORROW_START_MS) return null
  try {
    return await fillToonDay(tomorrow, {
      deadlineMs: start + TOON_WRITER_DEADLINE_MS,
      now,
      limitTries: true,
    })
  } catch (error) {
    logger.warn('[Cron social-drafts] tomorrow could not be prepared', { date: tomorrow, error })
    return null
  }
}

/**
 * 만화 날(SOCIAL_TOONS=hold|auto, 시작일부터) — 예전 초안·비주얼 대신 그날 만화만 만든다. 경보는 예전과 같다:
 * 마지막 실행 뒤에도 빈 자리가 있으면 오류 로그 + 500, 오너가 AI 를 끈 날은 경고 + 200.
 */
async function handleToons(date: string, start: number): Promise<NextResponse> {
  const now = new Date(start)
  const toons = await fillToonDay(date, {
    deadlineMs: start + TOON_WRITER_DEADLINE_MS,
    now,
    limitTries: true,
  })
  await storeReachText(date, now)
  const ahead = await prepareTomorrow(date, start)
  const tomorrow = ahead ? { tomorrow: ahead } : {}
  if (toons.missing.length > 0 && OWNER_OFF_REASONS.has(toons.budgetReason ?? '')) {
    logger.warn('[Cron social-drafts] social AI is switched off — comics missing', {
      date,
      reason: toons.budgetReason,
      missing: toons.missing,
    })
    return NextResponse.json({ success: true, date, skipped: 'llm_off', toons, ...tomorrow })
  }
  const error = moreDraftRunsToday(start) ? null : toonAlarm(toons)
  if (error) {
    logger.error('[Cron social-drafts] comics missing — these slots will not post', {
      date,
      error,
      reasons: toons.reasons,
    })
    return NextResponse.json({ success: false, date, error, toons, ...tomorrow }, { status: 500 })
  }
  return NextResponse.json({ success: true, date, toons, ...tomorrow })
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
    if (toonDay(date)) return await handleToons(date, start)
    // 생성만 담당 — 실제 발행은 social-publish 크론이 하루 상한 내에서 시간
    // 분산으로 처리한다("한 번에 우르르" 방지).
    const moreRuns = moreDraftRunsToday(start)
    const fill = await fillDailyDrafts(date, {
      deadlineMs: start + FILL_DEADLINE_MS,
      callDeadlineMs: start + FILL_CALL_DEADLINE_MS,
      allowDefer: moreRuns,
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
    // 부스트 슬롯을 다음 실행으로 미뤘고 실행이 남았다 — 아직 0 건이어도 "오늘 게시 0" 이 아니다.
    if (fill.total === 0 && (fill.deferred ?? 0) > 0 && moreRuns) {
      logger.warn('[Cron social-drafts] no drafts yet — slots deferred to the next run', {
        date,
        fill,
      })
      return NextResponse.json({ success: true, date, skipped: 'deferred', fill })
    }
    if (fill.total === 0) {
      logger.error('[Cron social-drafts] no drafts saved for the day — nothing will post', {
        date,
        fill,
      })
      return NextResponse.json({ success: false, date, error: 'no_drafts', fill }, { status: 500 })
    }
    // 빈 슬롯이 남았고 뒤 실행이 있으면 비주얼은 다음 실행에 — IG 대상은 그날 초안 전체에서 고른다.
    if (fill.missingSlots.length > 0 && moreRuns) {
      logger.info('[Cron social-drafts] visuals wait for the remaining slots', {
        date,
        missing: fill.missingSlots.length,
      })
      return NextResponse.json({ success: true, date, fill, visuals: null, visualsDeferred: true })
    }
    let visuals: VisualRunReport | null = null
    try {
      // 뒤 실행이 남았으면 일시적인 안전 검사 실패는 Ken Burns 폴백 대신 다음 실행이 다시 본다.
      visuals = await renderDailyVisuals(date, {
        deadlineMs: start + VISUALS_DEADLINE_MS,
        moreRunsToday: moreRuns,
      })
    } catch (error) {
      // 비주얼 실패는 초안에 영향 없음(이미지 발행 폴백) — 리포트만 null.
      logger.error('[Cron social-drafts] visuals failed', { date, error })
    }
    // 마지막 실행인데 한 플랫폼이 나갈 초안 0 건 — 그 플랫폼은 오늘 게시 0 (심사·안전 검사 보류가
    // 한쪽에 몰림). no_drafts 와 같은 경보(오류 로그 + 500). 뒤 실행이 남았으면 아직 채울 수 있어
    // 내지 않는다. 비주얼은 다른 플랫폼 초안으로 이미 돌았다.
    const starved = moreRuns ? [] : starvedPlatforms(fill.platformDrafts, fill.total)
    if (starved.length > 0) {
      const error = `platform_starved:${starved.join(',')}`
      logger.error(
        '[Cron social-drafts] a platform has no postable drafts today — it will not post',
        {
          date,
          error,
          platformDrafts: fill.platformDrafts,
          vetoedSlots: fill.vetoedSlots ?? 0,
          missing: fill.missingSlots.length,
        }
      )
      return NextResponse.json({ success: false, date, error, fill, visuals }, { status: 500 })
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
