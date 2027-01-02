// /api/cron/anomaly-check — 이상징후 자동 경보.
//
// /admin/anomalies 는 운영자가 들여다봐야 보이는 수동 화면이다. 이 cron 은
// 같은 신호(창 안 과다 소비 / 무료 크레딧 과다 수령)를 임계값과 비교해, 넘으면
// 관리자 폰에 알리고(@/lib/admin/adminAlert: 종류별 하루 한 번) 로그·카운터를
// 남긴다. 무료 수령은 화면과 같은 정의(@/lib/admin/anomaly loadFreeGrantLots:
// 가입 보너스 제외, 회수분 차감).
//
// 개인정보: 폰 알림에는 종류별 문장과 관리자 주소만, 로그에는 종류와 기준값만 —
// 누구인지·몇 크레딧인지는 /admin/anomalies 에서 본다.
//
// 보안은 다른 cron 과 동일: IP 레이트리밋 → timing-safe CRON_SECRET.
// 임계값은 env(ANOMALY_*, @/lib/admin/anomaly), 미설정 시 기본값.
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
//
// 밤(한국시간 23:00~08:00)에 미뤄 둔 다른 관리자 알림도 이 실행(15:00 KST)이 배달한다.
//
// 순서: 돈을 먼저 살펴보고(@/lib/money/look: 읽고 알리기만 한다) 그다음 크레딧을 점검한다. 돈
// 알림이 더 급하고, 앞의 일이 늦어 돈을 못 보는 일이 없어야 한다. 맨 끝에 실행 표시
// (@/lib/watch/diary)를 남긴다. Redis 가 답하지 않아도 어느 일도 거기서 오래 기다리지 않는다.

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { recordCounter } from '@/lib/metrics/index'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { lookAtMoney } from '@/lib/money/look'
import { rateLimit } from '@/lib/rateLimit'
import { inTime, soon } from '@/lib/sales/soon'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { cacheGet, cacheSet } from '@/lib/cache/redis-cache'
import { writeRun } from '@/lib/watch/diary'
import { deliverHeldAdminAlerts, raiseAdminAlert } from '@/lib/admin/adminAlert'
import {
  countsAsFreeGrant,
  getAnomalyThresholds,
  loadFreeGrantLots,
  maxSlidingWindowSum,
  type Breach,
} from '@/lib/admin/anomaly'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// 돈 살펴보기는 25초까지, 크레딧 점검은 남은 시간 안에서. 실행 표시까지 60초 안에 끝난다.
const MONEY_LOOK_MS = 25_000
const ALL_OVER_BY_MS = 54_000
const REDIS_WAIT_MS = 1_500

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

/** 처음 보는 초과면 로그·카운터를 남기고 true, 이미 본 것이면 false. */
async function recordNewBreach(breach: Breach, dedupeTtlSeconds: number): Promise<boolean> {
  const key = dedupeKey(breach)
  if (await soon(cacheGet<string>(key), REDIS_WAIT_MS)) return false

  recordCounter('anomaly.detected', 1, { kind: breach.kind })
  // 종류와 기준값만 — 회원 번호와 쓴 양은 로그(Vercel·Sentry)로 내보내지 않는다.
  logger.warn('[Cron anomaly-check] breach', { kind: breach.kind, threshold: breach.threshold })
  await soon(cacheSet(key, '1', dedupeTtlSeconds), REDIS_WAIT_MS)
  return true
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

async function checkCredits() {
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
  const isNew = await Promise.all(breaches.map((b) => recordNewBreach(b, dedupeTtlSeconds)))
  const newKinds = new Set(breaches.filter((_b, i) => isNew[i]).map((b) => b.kind))
  const fresh = isNew.filter(Boolean).length

  // 알림 실패는 실행을 막지 않는다 — 초과는 위 로그와 화면에 이미 남았다.
  const held = await deliverHeldAdminAlerts()
  const [credit_use, free_credits] = await Promise.all([
    newKinds.has('consume') ? raiseAdminAlert('credit_use') : undefined,
    newKinds.has('free_grant') ? raiseAdminAlert('free_credits') : undefined,
  ])

  const result = {
    breaches: breaches.length,
    new: fresh,
    duplicate: breaches.length - fresh,
    alerts: {
      ...held,
      ...(credit_use ? { credit_use } : {}),
      ...(free_credits ? { free_credits } : {}),
    },
  }
  logger.warn('[Cron anomaly-check] completed', { ...result, windowHours, lookbackHours })
  return result
}

async function handle(request: Request): Promise<NextResponse> {
  const started = Date.now()
  const ip = getClientIp(request.headers)
  // 답이 없으면 지나간다 — 바로 아래 비밀 값이 문을 지킨다.
  const rl = await soon(
    rateLimit(`cron:anomaly-check:${ip}`, { limit: 5, windowSeconds: 60 }),
    REDIS_WAIT_MS
  )
  if (rl && !rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/anomaly-check',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const money = await lookAtMoney(new Date(), MONEY_LOOK_MS)
  let credits: Awaited<ReturnType<typeof checkCredits>> | undefined
  let failure: unknown
  try {
    credits = await inTime(checkCredits(), ALL_OVER_BY_MS - (Date.now() - started))
  } catch (err) {
    failure = err
  }
  await writeRun('anomaly-check', credits ? 'done' : 'failed', credits?.new)
  if (!credits) throw failure
  return NextResponse.json({
    success: true,
    ...credits,
    money: { kinds: money.kinds, unread: money.unread },
  })
}

export async function GET(request: Request) {
  return handle(request)
}
export async function POST(request: Request) {
  return handle(request)
}
