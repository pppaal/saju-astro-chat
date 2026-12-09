// src/app/api/cron/social-publish/route.ts
//
// 시간 분산 자동 발행(Threads·Instagram) — 미국 동부 기준 하루 9개 슬롯(UTC 12·13·
// 15·17·19·21·23·01·03시)에 돌면서, 슬롯마다 "지금까지 나갔어야 할 수
// (duePublishCount) − 오늘 발행 수"만큼만 게시한다(회당 플랫폼별 최대 3). 놓친
// 슬롯은 다음 슬롯이 따라잡는다. 기본 상한은 Threads 8 · IG 3(IG 는 15·17·01 UTC
// 슬롯만) — SOCIAL_THREADS_DAILY_LIMIT / SOCIAL_IG_DAILY_LIMIT 로 조절. 자동모드
// (SOCIAL_AUTO_PUBLISH)가 꺼져 있으면 no-op(어드민 수동 발행만). 유튜브는 수동 유지.
//
// 순서: Instagram 먼저(릴스·캐러셀 몫) → Threads(같은 시간대 교차 게시 제외가
// 방금 나간 IG 게시를 보도록). 실행 락(social:lock:publish-run)으로 겹치는 실행을
// 막고, 게시 자체는 초안×플랫폼 락 + 발행 마커로 멱등(publish/index.ts).
//
// Vercel cron: vercel.json — 매일 위 9개 시각의 5분. 보안은 다른 cron 과 동일.

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { cacheDel, cacheSetNx } from '@/lib/cache/redis-cache'
import { socialDayKey } from '@/lib/social/dayKey'
import { getDrafts } from '@/lib/social/draftStore'
import { autoPublishLocales, configuredPlatforms, publishAndRecord } from '@/lib/social/publish'
import { readPublishMarkers } from '@/lib/social/publish/marker'
import {
  MAX_PUBLISH_PER_RUN,
  duePublishCount,
  pickNextPlatformDraft,
  publishedPlatformCount,
  type AutoPublishPlatform,
} from '@/lib/social/schedule'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// 캐러셀·릴스 게시는 Meta 측 처리 대기가 길다(릴스 ~50초) — Vercel Pro 상한.
export const maxDuration = 300

// Instagram 먼저 — Threads 의 "다른 플랫폼 60분 내 게시 제외"가 방금 나간 IG 를 보도록.
const AUTO_PLATFORMS: readonly AutoPublishPlatform[] = ['instagram', 'threads']

const RUN_LOCK_KEY = 'social:lock:publish-run'
const RUN_LOCK_TTL_SECONDS = 280
// 새 게시를 시작하지 않는 내부 마감(함수 시작 기준) — 릴스 1건(인코딩 대기 ≤ 75초 +
// 게시 재시도 + 이미지 폴백 ≈ 105초)이 들어가도 maxDuration(300초) 안에 끝나게.
const START_DEADLINE_MS = 175_000

function validateCronSecret(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    logger.error('[Cron social-publish] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(authHeader ?? '', `Bearer ${cronSecret}`)
}

interface PlatformOutcome {
  platform: AutoPublishPlatform
  published: number
  /** 지금 시각까지 나가 있어야 할 수(슬롯 기준). */
  due: number
  id?: string
  error?: string
  reason?: string
}

async function publishedCountFor(date: string, platform: AutoPublishPlatform): Promise<number> {
  const drafts = await getDrafts(date)
  const markers = await readPublishMarkers(drafts, [platform])
  return publishedPlatformCount(drafts, platform, markers)
}

async function publishBatchFor(
  platform: AutoPublishPlatform,
  date: string,
  locales: Array<'ko' | 'en'>,
  now: Date,
  deadline: number
): Promise<PlatformOutcome> {
  const due = duePublishCount(platform, now)
  let published = 0
  let lastId: string | undefined
  let lastErr: string | undefined
  let reason: string | undefined

  while (published < MAX_PUBLISH_PER_RUN) {
    // 매 회 다시 센다 — 어드민 수동 발행이 끼어들어도 슬롯 몫을 넘지 않게.
    const already = await publishedCountFor(date, platform)
    if (already >= due) {
      if (published === 0) reason = due === 0 ? 'no_slot_yet' : 'limit'
      break
    }
    if (Date.now() > deadline) {
      reason = 'deadline'
      break
    }
    const draft = await pickNextPlatformDraft(date, locales, platform, now)
    if (!draft) {
      if (published === 0) reason = 'none_pending'
      break
    }
    const { results } = await publishAndRecord(draft, [platform])
    const r = results.find((x) => x.platform === platform)
    const ok = Boolean(r?.ok)
    logger.info('[Cron social-publish] published', {
      date,
      platform,
      id: draft.id,
      ok,
      mediaKind: r?.mediaKind,
      skipped: r?.skipped,
      err: r?.error,
    })
    lastId = draft.id
    if (ok) {
      published += 1
      continue
    }
    // 발행 실패(토큰 만료 등)는 반복해도 같은 결과 — 이번 run 은 이 플랫폼을
    // 중단하고 다음 크론/수동에서 재시도. 스킵(락·이미 발행)도 같은 초안을 다시
    // 고르지 않도록 이번 run 은 멈춘다. 초안은 미발행으로 남는다.
    if (r?.error) lastErr = r.error
    else reason = r?.skipped ?? 'failed'
    break
  }
  return { platform, published, due, id: lastId, error: lastErr, reason }
}

async function handle(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request.headers)
  const rl = await rateLimit(`cron:social-publish:${ip}`, { limit: 5, windowSeconds: 60 })
  if (!rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/social-publish',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const locales = autoPublishLocales()
  const configured = configuredPlatforms()
  const targets = AUTO_PLATFORMS.filter((p) => configured.includes(p))
  // 자동모드 OFF 또는 자동 발행 가능 플랫폼 미설정이면 no-op(수동 발행 흐름).
  if (locales.length === 0 || targets.length === 0) {
    return NextResponse.json({ success: true, skipped: 'auto_publish_off' })
  }

  const start = Date.now()
  const now = new Date(start)
  const date = socialDayKey(now)
  // false = 다른 실행이 진행 중 → 건너뜀. null = 락 확인 불가(Redis 없음) → 단일 실행 가정.
  const lock = await cacheSetNx(RUN_LOCK_KEY, String(start), RUN_LOCK_TTL_SECONDS)
  if (lock === false) {
    return NextResponse.json({ success: true, date, skipped: 'locked' })
  }

  try {
    const outcomes: PlatformOutcome[] = []
    let anyThrew = false
    for (const platform of targets) {
      try {
        outcomes.push(
          await publishBatchFor(platform, date, locales, now, start + START_DEADLINE_MS)
        )
      } catch (error) {
        // 한 플랫폼 실패가 다른 플랫폼 발행을 막지 않게 — 초안은 남아 다음
        // 크론/수동 발행에서 재시도된다.
        anyThrew = true
        logger.error('[Cron social-publish] publish failed', { date, platform, error })
        outcomes.push({
          platform,
          published: 0,
          due: duePublishCount(platform, now),
          error: 'publish_failed',
        })
      }
    }

    // 전 플랫폼이 예외로 죽었으면 5xx — 조용한 미발행보다 알람이 낫다.
    if (anyThrew && outcomes.every((o) => o.published === 0)) {
      return NextResponse.json({ success: false, date, outcomes }, { status: 500 })
    }
    return NextResponse.json({
      success: true,
      date,
      published: outcomes.reduce((n, o) => n + o.published, 0),
      outcomes,
    })
  } finally {
    if (lock === true) await cacheDel(RUN_LOCK_KEY)
  }
}

export async function GET(request: Request) {
  return handle(request)
}
export async function POST(request: Request) {
  return handle(request)
}
