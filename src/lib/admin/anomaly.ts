/**
 * 이상징후 공용 — /api/cron/anomaly-check(자동 경보)와 /admin/anomalies(수동
 * 화면)가 같은 임계값·같은 "무료 수령" 정의를 보도록 한 곳에 둔다. env(ANOMALY_*)
 * 로 조정, 미설정 시 기본값. 경보 이슈 본문도 여기서 만든다(고객 이메일·이름 없이).
 */

import { prisma } from '@/lib/db/prisma'

export interface Breach {
  kind: 'consume' | 'free_grant'
  userId: string
  value: number
  threshold: number
  /** 기준을 넘은 창의 마지막 이벤트 시각(경보 디듀프 키). */
  windowEnd?: Date
}

/**
 * 무료 수령 이상징후에서 빼는 출처 — 가입 보너스는 계정당 1회 소액이라 어뷰즈
 * 신호가 아니다(그래서 화면도 따로 센다). 크론과 화면이 같이 쓴다.
 */
export const FREE_GRANT_EXCLUDED_SOURCES: readonly string[] = ['signup']

export function countsAsFreeGrant(source: string): boolean {
  return !FREE_GRANT_EXCLUDED_SOURCES.includes(source)
}

/** 무료(비결제) 크레딧 lot 하나 — 회수분을 뺀 순수령(net) 포함. */
export interface FreeGrantLot {
  id: string
  userId: string
  createdAt: Date
  source: string
  amount: number
  /** 환불 등으로 회수된 양(REVOKE metadata.purchaseId 로 연결). */
  revoked: number
  /** amount − revoked. */
  net: number
}

/**
 * since 이후 발행된 무료 lot(stripePaymentId 없음)을 회수분과 함께 읽는다. 가입
 * 보너스도 돌려주므로(화면 분류용) 이상징후 합계엔 countsAsFreeGrant 로 거른다.
 * lot 은 since 이후에 생겼으니 그 회수도 since 이후다.
 */
export async function loadFreeGrantLots(since: Date): Promise<FreeGrantLot[]> {
  const [lots, revokes] = await Promise.all([
    prisma.bonusCreditPurchase.findMany({
      where: { stripePaymentId: null, createdAt: { gte: since } },
      select: { id: true, userId: true, amount: true, source: true, createdAt: true },
    }),
    prisma.creditTransaction.findMany({
      where: { type: 'REVOKE', createdAt: { gte: since } },
      select: { amount: true, metadata: true },
    }),
  ])
  const revokedByLot = new Map<string, number>()
  for (const r of revokes) {
    const meta = r.metadata
    const lotId =
      meta && typeof meta === 'object' && !Array.isArray(meta)
        ? (meta as Record<string, unknown>).purchaseId
        : null
    if (typeof lotId === 'string')
      revokedByLot.set(lotId, (revokedByLot.get(lotId) ?? 0) + Math.abs(r.amount))
  }
  return lots.map((lot) => {
    const revoked = Math.min(lot.amount, revokedByLot.get(lot.id) ?? 0)
    return {
      id: lot.id,
      userId: lot.userId,
      createdAt: lot.createdAt,
      source: lot.source,
      amount: lot.amount,
      revoked,
      net: lot.amount - revoked,
    }
  })
}

function envNum(name: string, fallback: number): number {
  const v = Number((process.env[name] || '').trim())
  return Number.isFinite(v) && v > 0 ? v : fallback
}

export interface AnomalyThresholds {
  /** 판정 창(시간). 이 길이의 어느 구간이든 임계값 이상이면 경보. */
  windowHours: number
  /** 창 안 소비 크레딧 합 임계값. */
  consume: number
  /** 창 안 무료 크레딧 수령 합 임계값. */
  freeGrant: number
}

export function getAnomalyThresholds(): AnomalyThresholds {
  return {
    windowHours: envNum('ANOMALY_WINDOW_HOURS', 24),
    consume: envNum('ANOMALY_CONSUME_THRESHOLD', 1000),
    freeGrant: envNum('ANOMALY_FREE_THRESHOLD', 500),
  }
}

/**
 * 시간순 이벤트(at, value≥0)에서 길이 windowMs 인 임의 구간의 최대 합.
 * 크론이 하루 한 번(고정 24h 창)만 보면 실행 시각을 걸친 폭주가 양쪽으로 쪼개져
 * 둘 다 임계값 아래로 보일 수 있다 → 미끄럼 창 최대값으로 판정한다.
 * endFrom 이 있으면 그 시각 이후 이벤트에서 끝나는 창만 본다(= 그 이후 새 활동이
 * 들어간 창) — 이미 지난 실행이 본 창을 다음 실행이 다시 경보하지 않게.
 * 반환: { max, windowStart, windowEnd } (이벤트가 없으면 max 0).
 */
export function maxSlidingWindowSum(
  events: { at: Date; value: number }[],
  windowMs: number,
  opts: { endFrom?: Date } = {}
): { max: number; windowStart: Date | null; windowEnd: Date | null } {
  const endFromMs = opts.endFrom?.getTime() ?? -Infinity
  const sorted = events.slice().sort((a, b) => a.at.getTime() - b.at.getTime())
  let best = 0
  let bestStart: Date | null = null
  let bestEnd: Date | null = null
  let sum = 0
  let lo = 0
  for (let hi = 0; hi < sorted.length; hi++) {
    sum += sorted[hi].value
    while (sorted[hi].at.getTime() - sorted[lo].at.getTime() >= windowMs) {
      sum -= sorted[lo].value
      lo += 1
    }
    if (sum > best && sorted[hi].at.getTime() >= endFromMs) {
      best = sum
      bestStart = sorted[lo].at
      bestEnd = sorted[hi].at
    }
  }
  return { max: best, windowStart: bestStart, windowEnd: bestEnd }
}

/** 이슈 라벨 — 자동수정 기본 라벨과 섞지 않는다. */
export function anomalyLabels(): string[] {
  const raw = (process.env.ANOMALY_GITHUB_LABELS || 'anomaly').trim()
  const labels = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return labels.length ? labels : ['anomaly']
}

/** 어드민 유저 화면 딥링크(이메일 대신 이것으로 대상 확인). */
function adminUserLink(userId: string): string {
  const base = (process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '')
  const path = `/admin/users?q=${encodeURIComponent(userId)}`
  return base ? `${base}${path}` : path
}

/** 이슈 제목·본문 — 고객 이메일·이름 없이 userId·수치·링크만. */
export function buildAnomalyIssue(
  breach: Breach,
  windowHours: number
): { title: string; body: string } {
  const label = breach.kind === 'consume' ? '과다 소비' : '무료 크레딧 과다 수령'
  return {
    title: `[Anomaly] ${label} — user …${breach.userId.slice(-6)}`,
    body: [
      `**Automated anomaly alert** (any ${windowHours}h window)`,
      '',
      `- **Type:** ${label} (${breach.kind})`,
      `- **User ID:** \`${breach.userId}\``,
      `- **Value:** ${breach.value} (threshold ${breach.threshold})`,
      `- **Admin:** ${adminUserLink(breach.userId)}`,
      '',
      'Review for abuse in the admin user page (credit ledger and recent activity).',
      'If legitimate, raise the threshold via the ANOMALY_* env vars.',
    ].join('\n'),
  }
}
