/**
 * 이상징후 경보 공용 — 경보 이슈 본문을 만든다(고객 이메일·이름 없이).
 */

export interface Breach {
  kind: 'consume' | 'free_grant'
  userId: string
  value: number
  threshold: number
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
