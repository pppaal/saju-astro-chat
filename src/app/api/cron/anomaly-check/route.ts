// /api/cron/anomaly-check — 이상징후 자동 경보.
//
// /admin/anomalies 는 운영자가 들여다봐야 보이는 수동 화면이다. 이 cron 은
// 같은 신호(창 안 과다 소비 / 무료 크레딧 과다 수령)를 임계값과 비교해,
// 넘으면 자동으로 GitHub 이슈를 만들고 로그·카운터를 남긴다. 무료 수령은 화면과
// 같은 정의(@/lib/admin/anomaly loadFreeGrantLots: 가입 보너스 제외, 회수분 차감).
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
// 쪼개져 양쪽 다 임계값 아래면 영영 안 잡혔다. 그래서 임의 창(windowHours) 최대
// 합으로 판정하되, 지난 실행 이후(실행 간격 24h + 여유) 새 이벤트에서 끝나는 창만
// 본다. 이전 실행이 이미 본 폭주를 다시 올리지 않으면서, 다음 날에도 계속 기준을
// 넘게 쓰는 유저는 그날 다시 경보한다.
//
// 디듀프: 유저·종류·창 끝(마지막 이벤트 시각)별 한 번. 여유 구간 때문에 두 실행이
// 같은 창을 볼 수 있는데 그때만 막는다. (예전엔 유저·종류별 48h TTL 이라 다음 날
// 새 폭주가 묻혔고, TTL 이 다음 실행 직전·직후에 끝나 경보가 들쭉날쭉했다.)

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
  countsAsFreeGrant,
  getAnomalyThresholds,
  loadFreeGrantLots,
  maxSlidingWindowSum,
  type Breach,
} from '@/lib/admin/anomaly'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// 크론 실행 간격(시간) — vercel.json 의 anomaly-check 는 하루 1회.
const CRON_INTERVAL_HOURS = 24
// 실행 시각 흔들림 여유(시간) — Hobby 크론은 지정한 시(hour) 안 아무 때나 돈다.
// 두 실행 사이가 24h 보다 길어도 빈틈 없이 보도록 조금 겹치게 본다.
const RUN_SLACK_HOURS = 2

// 유저·종류·기준 초과 창의 끝(마지막 이벤트)별 한 번. 겹쳐 보는 여유 구간에서
// 같은 창을 두 실행이 볼 때만 막고, 그 뒤 새 활동으로 생긴 창은 새 경보다.
const dedupeKey = (b: Breach) =>
  `anomaly:${b.kind}:${b.userId}:${b.windowEnd ? b.windowEnd.getTime() : 'na'}`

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
  const key = dedupeKey(breach)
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

/**
 * 유저별 이벤트로 창 최대 합을 구해 임계값 이상인 것만 경보 대상으로. endFrom 이후
 * 이벤트에서 끝나는 창만 본다(지난 실행 이후 새 활동이 들어간 창).
 */
function slidingBreaches(
  kind: Breach['kind'],
  rows: { userId: string; createdAt: Date; amount: number }[],
  windowMs: number,
  threshold: number,
  endFrom: Date
): Breach[] {
  const byUser = new Map<string, { at: Date; value: number }[]>()
  for (const r of rows) {
    const list = byUser.get(r.userId) ?? []
    list.push({ at: r.createdAt, value: Math.abs(r.amount) })
    byUser.set(r.userId, list)
  }
  const out: Breach[] = []
  for (const [userId, events] of byUser) {
    const { max, windowEnd } = maxSlidingWindowSum(events, windowMs, { endFrom })
    if (max >= threshold && windowEnd) out.push({ kind, userId, value: max, threshold, windowEnd })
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
  const HOUR_MS = 60 * 60 * 1000
  const windowMs = windowHours * HOUR_MS
  // 지난 실행(≈24h 전, 흔들림 여유 포함) 이후 이벤트에서 끝나는 창만 본다 → 그 창의
  // 시작까지 거슬러 읽는다.
  const endFrom = new Date(Date.now() - (CRON_INTERVAL_HOURS + RUN_SLACK_HOURS) * HOUR_MS)
  const since = new Date(endFrom.getTime() - windowMs)
  const lookbackHours = windowHours + CRON_INTERVAL_HOURS + RUN_SLACK_HOURS

  const [consumeGroups, freeLots] = await Promise.all([
    prisma.creditTransaction.groupBy({
      by: ['userId'],
      where: { type: 'CONSUME', createdAt: { gte: since } },
      _sum: { amount: true },
    }),
    // 화면(/admin/anomalies)과 같은 무료 수령 정의 — 가입 보너스 제외, 회수분 차감.
    loadFreeGrantLots(since),
  ])

  // lookback 전체 합이 임계값 미만이면 그 안의 어떤 창도 넘을 수 없다 → 후보만
  // 건별로 읽어 미끄럼 창 최대값을 계산한다.
  const consumeCandidates = consumeGroups
    .filter((g) => Math.abs(g._sum.amount ?? 0) >= consumeThreshold)
    .map((g) => g.userId)

  const consumeRows = consumeCandidates.length
    ? await prisma.creditTransaction.findMany({
        where: { type: 'CONSUME', createdAt: { gte: since }, userId: { in: consumeCandidates } },
        select: { userId: true, createdAt: true, amount: true },
      })
    : []
  const grantRows = freeLots
    .filter((l) => countsAsFreeGrant(l.source) && l.net > 0)
    .map((l) => ({ userId: l.userId, createdAt: l.createdAt, amount: l.net }))

  const breaches: Breach[] = [
    ...slidingBreaches('consume', consumeRows, windowMs, consumeThreshold, endFrom),
    ...slidingBreaches('free_grant', grantRows, windowMs, freeThreshold, endFrom),
  ]

  // 창 끝별 키라 TTL 은 그 창을 다시 볼 수 있는 기간(실행 간격 + 여유)만 넘으면 된다.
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
