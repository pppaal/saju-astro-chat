// /api/cron/anomaly-check — 이상징후 자동 경보.
//
// /admin/anomalies 는 운영자가 들여다봐야 보이는 수동 화면이다. 이 cron 은
// 같은 신호(창 안 과다 소비 / 무료 크레딧 과다 수령)를 임계값과 비교해,
// 넘으면 자동으로 GitHub 이슈를 만들고 로그·카운터를 남긴다. 같은 유저·같은
// 종류는 lookback 동안 한 번만(Redis 디듀프).
//
// 개인정보: 이슈(제목·본문)와 로그에는 고객 이메일·이름을 절대 넣지 않는다 —
// 이슈 저장소는 외부 서비스(공개 저장소일 수 있음)이고 로그는 Vercel/Sentry 로
// 나간다. 불투명한 userId 와 어드민 유저 화면 링크만 싣는다. 이상징후는 코드
// 버그가 아니므로 자동수정 라벨(AUTOFIX_GITHUB_LABELS, 예: claude-fix)도 붙이지
// 않는다(ANOMALY_GITHUB_LABELS, 기본 'anomaly').
//
// 보안은 다른 cron 과 동일: IP 레이트리밋 → timing-safe CRON_SECRET.
// 임계값은 env(ANOMALY_*, @/lib/admin/anomaly), 미설정 시 기본값. GitHub
// 미설정이면 로그만.
//
// Vercel cron: 매일 06:00 UTC (15:00 KST) — Hobby 플랜은 크론당 하루 1회. 예전엔
// "매시간"을 가정하고 직전 24h 고정 창만 봐서, 06:00 을 걸친 폭주가 두 실행으로
// 쪼개져 양쪽 다 임계값 아래면 영영 안 잡혔다. 그래서 창 길이 + 실행 간격(24h)
// 만큼 거슬러 보고, 그 안의 임의 창(windowHours) 최대 합으로 판정한다.

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { recordCounter } from '@/lib/metrics/index'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { cacheGet, cacheSet } from '@/lib/cache/redis-cache'
import { createGithubIssue, isGithubAutofixConfigured } from '@/lib/ops/githubIssue'
import {
  anomalyLabels,
  buildAnomalyIssue,
  getAnomalyThresholds,
  maxSlidingWindowSum,
  type Breach,
} from '@/lib/admin/anomaly'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// 크론 실행 간격(시간) — vercel.json 의 anomaly-check 는 하루 1회.
const CRON_INTERVAL_HOURS = 24

// 같은 유저·종류는 lookback 동안 한 번만 경보 — 연속한 두 실행의 lookback 이
// 겹치므로(같은 폭주를 두 번 봄) 날짜 대신 lookback 길이 TTL 로 디듀프한다.
const dedupeKey = (kind: string, userId: string) => `anomaly:${kind}:${userId}`

function validateCronSecret(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    logger.error('[Cron anomaly-check] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(request.headers.get('authorization') ?? '', `Bearer ${cronSecret}`)
}

async function alertBreach(
  breach: Breach,
  windowHours: number,
  dedupeTtlSeconds: number
): Promise<'filed' | 'logged' | 'duplicate' | 'failed'> {
  const key = dedupeKey(breach.kind, breach.userId)
  if (await cacheGet<string>(key)) return 'duplicate'

  recordCounter('anomaly.detected', 1, { kind: breach.kind })
  // userId 만 — 이메일은 로그(Vercel·Sentry)로 내보내지 않는다.
  logger.warn('[Cron anomaly-check] breach', {
    kind: breach.kind,
    userId: breach.userId,
    value: breach.value,
    threshold: breach.threshold,
  })

  let filed: 'filed' | 'logged' | 'failed' = 'logged'
  if (isGithubAutofixConfigured()) {
    try {
      await createGithubIssue({
        ...buildAnomalyIssue(breach, windowHours),
        labels: anomalyLabels(),
        replaceDefaultLabels: true,
      })
      filed = 'filed'
    } catch (err) {
      logger.error('[Cron anomaly-check] github issue failed', err)
      filed = 'failed'
    }
  }
  // 이슈 생성에 실패했으면 디듀프를 남기지 않는다 — 다음 실행이 다시 시도.
  if (filed !== 'failed') await cacheSet(key, '1', dedupeTtlSeconds)
  return filed
}

/** 후보 유저들의 이벤트로 창 최대 합을 구해 임계값 이상인 것만 경보 대상으로. */
function slidingBreaches(
  kind: Breach['kind'],
  rows: { userId: string; createdAt: Date; amount: number }[],
  windowMs: number,
  threshold: number
): Breach[] {
  const byUser = new Map<string, { at: Date; value: number }[]>()
  for (const r of rows) {
    const list = byUser.get(r.userId) ?? []
    list.push({ at: r.createdAt, value: Math.abs(r.amount) })
    byUser.set(r.userId, list)
  }
  const out: Breach[] = []
  for (const [userId, events] of byUser) {
    const { max } = maxSlidingWindowSum(events, windowMs)
    if (max >= threshold) out.push({ kind, userId, value: max, threshold })
  }
  return out
}

async function handle(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request.headers)
  const rl = await rateLimit(`cron:anomaly-check:${ip}`, { limit: 5, windowSeconds: 60 })
  if (!rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/anomaly-check',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const {
    windowHours,
    consume: consumeThreshold,
    freeGrant: freeThreshold,
  } = getAnomalyThresholds()
  const lookbackHours = windowHours + CRON_INTERVAL_HOURS
  const since = new Date(Date.now() - lookbackHours * 60 * 60 * 1000)
  const windowMs = windowHours * 60 * 60 * 1000

  const [consumeGroups, grantGroups] = await Promise.all([
    prisma.creditTransaction.groupBy({
      by: ['userId'],
      where: { type: 'CONSUME', createdAt: { gte: since } },
      _sum: { amount: true },
    }),
    prisma.bonusCreditPurchase.groupBy({
      by: ['userId'],
      where: { stripePaymentId: null, createdAt: { gte: since } },
      _sum: { amount: true },
    }),
  ])

  // lookback 전체 합이 임계값 미만이면 그 안의 어떤 창도 넘을 수 없다 → 후보만
  // 건별로 읽어 미끄럼 창 최대값을 계산한다.
  const consumeCandidates = consumeGroups
    .filter((g) => Math.abs(g._sum.amount ?? 0) >= consumeThreshold)
    .map((g) => g.userId)
  const grantCandidates = grantGroups
    .filter((g) => (g._sum.amount ?? 0) >= freeThreshold)
    .map((g) => g.userId)

  const [consumeRows, grantRows] = await Promise.all([
    consumeCandidates.length
      ? prisma.creditTransaction.findMany({
          where: { type: 'CONSUME', createdAt: { gte: since }, userId: { in: consumeCandidates } },
          select: { userId: true, createdAt: true, amount: true },
        })
      : Promise.resolve([]),
    grantCandidates.length
      ? prisma.bonusCreditPurchase.findMany({
          where: {
            stripePaymentId: null,
            createdAt: { gte: since },
            userId: { in: grantCandidates },
          },
          select: { userId: true, createdAt: true, amount: true },
        })
      : Promise.resolve([]),
  ])

  const breaches: Breach[] = [
    ...slidingBreaches('consume', consumeRows, windowMs, consumeThreshold),
    ...slidingBreaches('free_grant', grantRows, windowMs, freeThreshold),
  ]

  const dedupeTtlSeconds = lookbackHours * 60 * 60
  let filed = 0
  let duplicate = 0
  let failed = 0
  for (const b of breaches) {
    const r = await alertBreach(b, windowHours, dedupeTtlSeconds)
    if (r === 'filed') filed += 1
    else if (r === 'duplicate') duplicate += 1
    else if (r === 'failed') failed += 1
  }

  logger.warn('[Cron anomaly-check] completed', {
    breaches: breaches.length,
    filed,
    duplicate,
    failed,
    windowHours,
    lookbackHours,
  })
  return NextResponse.json({
    success: true,
    breaches: breaches.length,
    filed,
    duplicate,
    failed,
    githubConfigured: isGithubAutofixConfigured(),
  })
}

export async function GET(request: Request) {
  return handle(request)
}
export async function POST(request: Request) {
  return handle(request)
}
