// src/app/api/cron/social-publish/route.ts
//
// 시간 분산 자동 발행(Threads·Instagram) — 미국 동부 기준 하루 9개 슬롯(UTC 12·13·
// 15·17·19·21·23·01·03시)에 돌면서, 슬롯마다 "지금까지 나갔어야 할 수
// (duePublishCount) − 오늘 발행 수"만큼만 게시한다(회당 플랫폼별 최대 3). 놓친
// 슬롯은 다음 슬롯이 따라잡는다. 기본 상한은 Threads 4 · IG 2(IG 는 15·19·23 UTC
// 슬롯만) — SOCIAL_THREADS_DAILY_LIMIT / SOCIAL_IG_DAILY_LIMIT 로 조절. 자동모드
// (SOCIAL_AUTO_PUBLISH)가 꺼져 있으면 no-op(어드민 수동 발행만). 유튜브는 수동 유지.
//
// 순서: Instagram 먼저(릴스·캐러셀 몫) → Threads(같은 시간대 교차 게시 제외가
// 방금 나간 IG 게시를 보도록). 실행 락(social:lock:publish-run)으로 겹치는 실행을
// 막고, 게시 자체는 초안×플랫폼 락 + 발행 마커로 멱등(publish/index.ts).
//
// 일시정지(pause.ts): 플랫폼 배치 시작에 한 번, 그리고 매 게시 직전에 다시 본다. 멈췄으면
// (읽지 못해도) 아무것도 게시하지 않는다. 오너가 건 정지라면 *정지가 시작된 뒤* 새로 생긴 몫만
// forfeit 으로 기록한다 — 재개 뒤 지나간 슬롯을 한꺼번에 따라잡지 않게(effectiveDue = due −
// forfeit). 정지 전부터 밀려 있던 몫(초안이 늦게 온 경우 등)은 그대로 따라잡는다. 정지 상태를
// 읽지 못해 멈춘 경우(by 'unknown')는 기록하지 않는다 — Redis 가 돌아오면 다음 실행이 따라잡는다.
// 이번 주 방향(direction.ts)의 집중 카테고리는 다음 초안 고르기에 넘긴다.
//
// 셀프 링크 댓글(selfLinkReply.ts): 플랫폼 배치가 끝난 뒤, Threads 가 대상이면 그날 첫 Threads
// 글에 무료 페이지 링크 답글 1개(하루 1번·글당 1번, SOCIAL_SELF_LINK_REPLY, 일시정지 존중).
// 이미 단 날은 락만 보고 끝난다. 실패해도 발행 결과에는 영향이 없다.
//
// IG 스토리(stories.ts): 맨 끝에, IG 가 대상일 때만 — 아침 일진(13–17 UTC) · 새 피드 글 알림(19–23 UTC) ·
// 타로 날 저녁 타로(01–03 UTC). 하루 2~3장(SOCIAL_IG_STORIES_PER_DAY, SOCIAL_IG_STORIES=off 로 끔).
// 피드 상한(IG 3)에 들어가지 않고, 실패해도 피드·응답 코드에 영향이 없다. 크론 항목은 늘리지 않는다.
//
// 만화 날(SOCIAL_TOONS, toon/pipeline/config.ts): 고르기·몫만 만화 것으로 바뀐다 — 그날 자리(만화, 예시 카드,
// 글)와 상한은 toon/pipeline/pick.ts toonPlaces 가 정하고, 실행마다 플랫폼별 1건. 정지·forfeit·락·마커는 그대로.
// 새로 시작된 것(Threads 자리, AI 가 그림을 보고 내보낸 만화)은 처음 한 번 판매 AI 의 기록에 남긴다.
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
import { noteFixedChange } from '@/lib/sales/store'
import { getDrafts } from '@/lib/social/draftStore'
import {
  autoPublishLocales,
  configuredPlatforms,
  publishAndRecord,
  recordUnconfirmed,
} from '@/lib/social/publish'
import { readPublishMarkers } from '@/lib/social/publish/marker'
import { getDirection } from '@/lib/social/direction'
import { runSelfLinkReply, type SelfLinkResult } from '@/lib/social/selfLinkReply'
import { runIgStories, type StoryRunSummary } from '@/lib/social/stories'
import {
  isPaused,
  readForfeit,
  recordForfeitUnits,
  type EffectivePause,
  type PauseScope,
} from '@/lib/social/pause'
import {
  MAX_PUBLISH_PER_RUN,
  duePublishCount,
  pickNextPlatformDraft,
  publishedPlatformCount,
  type AutoPublishPlatform,
} from '@/lib/social/schedule'
import { sayToonNews } from '@/lib/social/toon/pipeline/alert'
import { lookReleases, shiftDate, toonDay, type ToonDay } from '@/lib/social/toon/pipeline/config'
import { MAX_TOONS_PER_RUN, pickNextToonDraft, toonPlaces } from '@/lib/social/toon/pipeline/pick'
import type { SocialCategory, SocialPostDraft } from '@/lib/social/types'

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
// 셀프 링크 댓글(요청 2번)을 시작하지 않는 마감 — maxDuration(300초) 안에 여유 있게.
const SELF_LINK_DEADLINE_MS = 240_000
// 새 스토리 게시를 시작하지 않는 마감 — 스토리 1장(컨테이너 + 게시 재시도 ≈ 15~30초)이 300초 안에.
const STORY_DEADLINE_MS = 250_000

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
  /** reason 'paused' 일 때 — 어떤 정지가 막았는지('unknown' = 상태를 읽지 못함) */
  by?: PauseScope | 'unknown' | null
  until?: string | null
  /** 정지로 포기한 오늘 슬롯 수 (재개 후 따라잡지 않는다) */
  forfeited?: number
}

async function publishedCountFor(date: string, platform: AutoPublishPlatform): Promise<number> {
  const drafts = await getDrafts(date)
  const markers = await readPublishMarkers(drafts, [platform])
  return publishedPlatformCount(drafts, platform, markers)
}

/** 지금까지 나갔어야 할 수 — 만화 날은 그날 만화·카드·글의 자리로 센다. */
async function dueCount(
  platform: AutoPublishPlatform,
  date: string,
  now: Date,
  toons: ToonDay | null
): Promise<number> {
  return toons ? (await toonPlaces(date, platform, now)).due : duePublishCount(platform, now)
}

/** What has begun to work with this post and is no lever: kept once, so that the numbers around it can be read. */
async function noteBegun(draft: SocialPostDraft, now: Date): Promise<void> {
  const { toon, extra } = draft
  if (extra?.on === 'threads') await noteFixedChange('threads_places', now)
  const byLook = lookReleases() && toon?.look?.ok === true && toon.source !== 'starter'
  if (byLook && toon.choice !== 'ok' && draft.status !== 'approved') {
    await noteFixedChange('look_release', now)
  }
}

/** 오늘(ET) 초안이 하나라도 있는지. 읽기 실패는 true(기존 사유 유지). */
async function dayHasDrafts(date: string): Promise<boolean> {
  try {
    return (await getDrafts(date)).length > 0
  } catch {
    return true
  }
}

/**
 * 정지 중 — 정지가 시작된 뒤(since) 오늘 새로 생긴 몫 번호 (due(since), due(now)] 를 forfeit 으로
 * 남긴다(합집합). 단 아직 안 나간 몫(due − 발행 수)보다 많이는 아니다 — 정지 중 손 게시가 그
 * 몫을 채웠으면 포기할 것이 없다. 읽지 못해 멈춘 경우(by 'unknown')는 기록하지 않는다.
 * 그날 총 포기 수를 돌려준다.
 */
async function forfeitWhilePaused(
  platform: AutoPublishPlatform,
  date: string,
  now: Date,
  paused: EffectivePause,
  toons: ToonDay | null
): Promise<number> {
  if (paused.by === 'unknown') return readForfeit(platform, date)
  const due = await dueCount(platform, date, now, toons)
  const sinceMs = paused.since ? Date.parse(paused.since) : NaN
  // 정지가 오늘(ET) 시작됐으면 그때의 몫부터, 어제 이전이거나 모르면 오늘 0 부터.
  const dueAtStart =
    Number.isFinite(sinceMs) && sinceMs <= now.getTime() && socialDayKey(new Date(sinceMs)) === date
      ? await dueCount(platform, date, new Date(sinceMs), toons)
      : 0
  const already = await publishedCountFor(date, platform)
  const cap = Math.max(0, due - already)
  const units: number[] = []
  for (let k = dueAtStart + 1; k <= due && units.length < cap; k++) units.push(k)
  try {
    return await recordForfeitUnits(platform, date, units)
  } catch (error) {
    logger.warn('[Cron social-publish] forfeit not recorded', { date, platform, error })
    return readForfeit(platform, date)
  }
}

async function publishBatchFor(
  platform: AutoPublishPlatform,
  date: string,
  locales: Array<'ko' | 'en'>,
  now: Date,
  deadline: number,
  focus: readonly SocialCategory[] = [],
  toons: ToonDay | null = null
): Promise<PlatformOutcome> {
  const due = await dueCount(platform, date, now, toons)

  // 일시정지 — 배치 시작에 한 번. 읽지 못해도 멈춘다(pause.ts fail mode).
  const paused = await isPaused(platform, now)
  if (paused.paused) {
    const forfeited = await forfeitWhilePaused(platform, date, now, paused, toons)
    logger.info('[Cron social-publish] paused', { date, platform, by: paused.by, forfeited })
    return {
      platform,
      published: 0,
      due,
      reason: 'paused',
      by: paused.by,
      until: paused.until,
      forfeited,
    }
  }
  const forfeited = await readForfeit(platform, date)
  const effectiveDue = Math.max(0, due - forfeited)

  let published = 0
  let lastId: string | undefined
  let lastErr: string | undefined
  let reason: string | undefined
  let pausedBy: PlatformOutcome['by']
  let pausedUntil: string | null | undefined

  while (published < (toons ? MAX_TOONS_PER_RUN : MAX_PUBLISH_PER_RUN)) {
    // 매 회 다시 센다 — 어드민 수동 발행이 끼어들어도 슬롯 몫을 넘지 않게.
    const already = await publishedCountFor(date, platform)
    if (already >= effectiveDue) {
      if (published === 0) {
        reason = due === 0 ? 'no_slot_yet' : already < due ? 'forfeited' : 'limit'
      }
      break
    }
    if (Date.now() > deadline) {
      reason = 'deadline'
      break
    }
    let draft: SocialPostDraft | null
    if (toons) {
      const pick = await pickNextToonDraft(date, platform, toons, now)
      if (!pick.draft) {
        if (published === 0) reason = pick.reason
        break
      }
      draft = pick.draft
    } else {
      draft = await pickNextPlatformDraft(date, locales, platform, now, focus)
    }
    if (!draft) {
      // 오늘 초안이 아예 없으면(초안 크론이 정지 등으로 건너뜀) 구분해서 알린다 —
      // 어드민 [이 날짜 초안 생성]으로 채울 수 있다.
      if (published === 0) reason = (await dayHasDrafts(date)) ? 'none_pending' : 'no_drafts_today'
      break
    }
    // 게시 직전 재확인 — 실행 도중 걸린 정지도 다음 게시부터 막는다.
    const again = await isPaused(platform)
    if (again.paused) {
      await forfeitWhilePaused(platform, date, now, again, toons)
      reason = 'paused'
      pausedBy = again.by
      pausedUntil = again.until
      logger.info('[Cron social-publish] paused mid-run', { date, platform, by: again.by })
      break
    }
    // 만화는 고른 그대로일 때만 — 고르는 사이 오너가 "빼기"를 눌렀으면 올리지 않는다.
    const { results } = toons
      ? await publishAndRecord(draft, [platform], { expectUpdatedAt: draft.updatedAt })
      : await publishAndRecord(draft, [platform])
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
      if (toons) await noteBegun(draft, now)
      continue
    }
    // 발행 실패(토큰 만료 등)는 반복해도 같은 결과 — 이번 run 은 이 플랫폼을
    // 중단하고 다음 크론/수동에서 재시도. 스킵(락·이미 발행)도 같은 초안을 다시
    // 고르지 않도록 이번 run 은 멈춘다. 초안은 미발행으로 남는다.
    if (r?.error) lastErr = r.error
    else reason = r?.skipped ?? 'failed'
    break
  }
  return {
    platform,
    published,
    due,
    id: lastId,
    error: lastErr,
    reason,
    ...(reason === 'paused' ? { by: pausedBy, until: pausedUntil ?? null } : {}),
    ...(forfeited > 0 ? { forfeited } : {}),
  }
}

/**
 * 지난 실행이 답을 듣기 전에 끊긴 게시 — 나갔는지 모르니 다시 올리지 않고 "확인 필요"로 적어 알린다.
 * 하루의 마지막 실행이 끊긴 경우도 있어 어제 것도 본다. 실패해도 오늘 게시는 그대로 간다.
 */
async function noteCutOffPosts(date: string, now: Date): Promise<void> {
  for (const day of [shiftDate(date, -1), date]) {
    try {
      const posts = await recordUnconfirmed(day, now)
      if (posts.length > 0) {
        logger.error('[Cron social-publish] cut off while posting — may be out, not sent again', {
          date: day,
          posts,
        })
      }
    } catch (error) {
      logger.warn('[Cron social-publish] cut-off posts not checked', { date: day, error })
    }
  }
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
    const toons = toonDay(date)
    await noteCutOffPosts(date, now)
    // 이번 주 방향의 집중 카테고리 — 읽지 못하면 없음(기존 순서).
    const focus = (await getDirection(now))?.focusCategories ?? []
    for (const platform of targets) {
      try {
        outcomes.push(
          await publishBatchFor(
            platform,
            date,
            locales,
            now,
            start + START_DEADLINE_MS,
            focus,
            toons
          )
        )
      } catch (error) {
        // 한 플랫폼 실패가 다른 플랫폼 발행을 막지 않게 — 초안은 남아 다음
        // 크론/수동 발행에서 재시도된다.
        anyThrew = true
        logger.error('[Cron social-publish] publish failed', { date, platform, error })
        outcomes.push({
          platform,
          published: 0,
          due: await dueCount(platform, date, now, toons).catch(() => 0),
          error: 'publish_failed',
        })
      }
    }

    // 만화 날 소식(기다리는 만화·플랫폼이 거절한 만화·만화 없음)은 하루 한 번만 — 실행마다 되풀이하지 않게.
    if (toons) await sayToonNews(date, now, outcomes)

    // 전 플랫폼이 예외로 죽었으면 5xx — 조용한 미발행보다 알람이 낫다(스토리 결과는 상관없다).
    const feedFailed = anyThrew && outcomes.every((o) => o.published === 0)
    // 그날 첫 Threads 글에 셀프 링크 답글(하루 1번). 절대 throw 하지 않는다.
    let selfLink: SelfLinkResult | undefined
    if (!feedFailed && targets.includes('threads') && Date.now() - start < SELF_LINK_DEADLINE_MS) {
      selfLink = await runSelfLinkReply({ date, getDrafts })
      if (selfLink.status === 'posted' || selfLink.status === 'failed') {
        logger.info('[Cron social-publish] self-link reply', { date, ...selfLink })
      }
    }
    // IG 스토리 — 피드가 다 끝난 뒤, 자기 슬롯·클레임·상태로. 절대 throw 하지 않고, 피드 몫·응답 코드·
    // 경보에 들어가지 않는다(stories.ts). 마감 뒤면 시작하지 않는다(다음 슬롯이 따라잡는다).
    let stories: StoryRunSummary | undefined
    if (targets.includes('instagram') && Date.now() - start < STORY_DEADLINE_MS) {
      stories = await runIgStories({ date, now, deadlineMs: start + STORY_DEADLINE_MS })
      if (stories.frames.length > 0) {
        logger.info('[Cron social-publish] stories', {
          date,
          status: stories.status,
          frames: stories.frames,
        })
      }
    }
    if (feedFailed) {
      return NextResponse.json(
        { success: false, date, outcomes, ...(stories ? { stories } : {}) },
        { status: 500 }
      )
    }
    return NextResponse.json({
      success: true,
      date,
      published: outcomes.reduce((n, o) => n + o.published, 0),
      outcomes,
      ...(selfLink ? { selfLink } : {}),
      ...(stories ? { stories } : {}),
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
