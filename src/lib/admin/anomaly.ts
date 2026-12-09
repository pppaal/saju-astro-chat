/**
 * 이상징후 공용 — /api/cron/anomaly-check(자동 경보)와 /admin/anomalies(수동
 * 화면)가 같은 임계값을 보도록 한 곳에 둔다. env(ANOMALY_*) 로 조정, 미설정 시
 * 기본값. 경보 이슈 본문도 여기서 만든다(고객 이메일·이름 없이).
 */

export interface Breach {
  kind: 'consume' | 'free_grant'
  userId: string
  value: number
  threshold: number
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
 * 반환: { max, windowStart, windowEnd } (이벤트가 없으면 max 0).
 */
export function maxSlidingWindowSum(
  events: { at: Date; value: number }[],
  windowMs: number
): { max: number; windowStart: Date | null; windowEnd: Date | null } {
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
    if (sum > best) {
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
