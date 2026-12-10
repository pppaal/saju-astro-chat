// src/lib/social/replies/crisisAlert.ts
//
// 위기 댓글 즉시 알림 — 답글 파이프라인(runReplies)이 댓글을 'crisis'(자해·자살 신호)로
// 플래그하면 관리자 기기로 웹푸시 1건을 보낸다. 서버 전용, Claude 호출 없음.
//
//   - 푸시 본문에 댓글 원문·작성자·발췌 없음: "Crisis comment on threads — open admin" 뿐.
//     내용은 /admin/social 의 플래그 목록(마스킹 발췌)에서만 본다.
//   - 댓글당 1번: Redis SET NX `social:reply:crisis-alert:{platform}:{commentId}` (30일).
//     락을 확인하지 못하면(Redis 불가) 보내지 않는다 — 플래그 목록에는 그대로 남는다.
//     보내지 못한 경우(관리자 구독 없음 · VAPID 없음 · 푸시 서비스 실패 · 예외)는 락을 풀어
//     다음 답글 실행이 다시 보낸다(runReplies 의 재시도 — 최근 72시간 위기 플래그).
//   - 하루 상한 20건(ET 하루, `social:reply:crisis-alert-count:{dayKey}`, 실제로 보낸 수) — 넘으면
//     푸시 없이 플래그만(락 유지). 한꺼번에 몰려오는 댓글이 알림 폭탄이 되지 않게.
//   - 밤 시간 제한 없음 — 마케팅 푸시와 달리 바로 보낸다.
//   - 대상: 관리자(역할 admin/superadmin 또는 ADMIN_EMAILS)의 푸시 구독. 없으면 경고 로그만
//     (관리자 기기에서 사이트 알림을 한 번 허용해야 받는다).
//   - 킬 스위치 SOCIAL_CRISIS_ALERT=off|false|0 (기본 on).
//   - 봇은 이 댓글에 여전히 답하지 않는다. 답은 사람이(관리자 화면의 988 템플릿).
//   - 어떤 실패도 throw 하지 않는다 — 알림 실패가 답글 실행을 멈추지 않게.

import { cacheDel, cacheIncr, cacheMGetNumbers, cacheSetNx } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import type { ReplyPlatform } from './classify'

export const CRISIS_ALERT_TTL_SECONDS = 30 * 86400
export const CRISIS_ALERT_COUNTER_TTL_SECONDS = 3 * 86400
export const CRISIS_ALERT_DAILY_CAP = 20
/** 관리자 구독 최대 수(관리자 몇 명 × 기기 몇 대). */
const MAX_ADMIN_TARGETS = 20
/** 기기가 꺼져 있어도 이 시간 안에 켜지면 받는다. */
const ALERT_TTL_SECONDS = 12 * 3600

export type CrisisAlertOutcome =
  | 'sent'
  | 'disabled'
  | 'duplicate'
  | 'lock_unavailable'
  | 'cap'
  | 'no_subscription'
  | 'not_configured'
  | 'failed'

export function crisisAlertKey(platform: ReplyPlatform, commentId: string): string {
  return `social:reply:crisis-alert:${platform}:${commentId}`
}

export function crisisAlertCountKey(dayKey: string): string {
  return `social:reply:crisis-alert-count:${dayKey}`
}

/** SOCIAL_CRISIS_ALERT — 기본 on. off|false|0 이면 푸시 없음(플래그 목록은 그대로). */
export function crisisAlertEnabled(): boolean {
  const v = (process.env.SOCIAL_CRISIS_ALERT ?? '').trim().toLowerCase()
  return !(v === 'off' || v === 'false' || v === '0')
}

/** 푸시 문구 — 댓글 내용 없이 플랫폼만. */
export function crisisAlertPayload(
  platform: ReplyPlatform,
  commentId: string
): { title: string; body: string; url: string; tag: string } {
  return {
    title: 'DestinyPal admin',
    body: `Crisis comment on ${platform} — open admin`,
    url: '/admin/social',
    // 댓글마다 다른 tag — 두 번째 위기 알림이 첫 알림을 덮어 지우지 않게.
    tag: `social-crisis-${platform}-${commentId}`,
  }
}

interface AdminTarget {
  id: string
  endpoint: string
  p256dh: string
  auth: string
  failCount: number
}

/** 관리자(역할 또는 ADMIN_EMAILS)의 살아 있는 푸시 구독. */
async function adminPushTargets(): Promise<AdminTarget[]> {
  const [{ prisma }, { getAdminEmails }] = await Promise.all([
    import('@/lib/db/prisma'),
    import('@/lib/auth/admin'),
  ])
  const emails = [...getAdminEmails()]
  return prisma.pushSubscription.findMany({
    where: {
      failCount: { lt: 5 },
      user: {
        OR: [
          { role: { in: ['admin', 'superadmin'] } },
          ...emails.map((email) => ({ email: { equals: email, mode: 'insensitive' as const } })),
        ],
      },
    },
    select: { id: true, endpoint: true, p256dh: true, auth: true, failCount: true },
    take: MAX_ADMIN_TARGETS,
  })
}

/** 보내지 못한 알림의 락을 푼다 — 다음 답글 실행이 다시 보낸다. 실패해도 throw 하지 않는다. */
async function releaseAlertLock(platform: ReplyPlatform, commentId: string): Promise<void> {
  try {
    await cacheDel(crisisAlertKey(platform, commentId))
  } catch {
    logger.warn('[social/replies] crisis alert lock release failed', { platform, commentId })
  }
}

/**
 * 위기 댓글 1건의 관리자 푸시. 댓글당 한 번, 하루 20건까지. throw 하지 않는다.
 * 보내지 못하면(구독 없음·VAPID 없음·실패·예외) 락을 풀어 다음 실행이 다시 시도한다.
 * 로그에는 플랫폼·댓글 id·결과만 — 댓글 원문은 이 함수에 들어오지도 않는다.
 */
export async function sendCrisisAlert(input: {
  platform: ReplyPlatform
  commentId: string
  dayKey: string
}): Promise<CrisisAlertOutcome> {
  const { platform, commentId, dayKey } = input
  const fields = { platform, commentId }
  let locked = false
  try {
    if (!crisisAlertEnabled()) return 'disabled'
    const lock = await cacheSetNx(
      crisisAlertKey(platform, commentId),
      new Date().toISOString(),
      CRISIS_ALERT_TTL_SECONDS
    )
    if (lock === false) return 'duplicate'
    if (lock === null) {
      logger.warn('[social/replies] crisis alert lock unavailable — no push', fields)
      return 'lock_unavailable'
    }
    locked = true

    const targets = await adminPushTargets()
    if (targets.length === 0) {
      await releaseAlertLock(platform, commentId)
      locked = false
      logger.warn('[social/replies] crisis comment flagged but no admin push subscription', fields)
      return 'no_subscription'
    }
    // 하루 상한은 실제로 보낸 수로 센다 — 실패한 시도가 상한을 갉아먹지 않게. 답글 실행은 실행
    // 락으로 한 번에 하나라 읽고-보내고-올리는 사이에 경쟁이 없다. 못 읽으면 0(보낸다).
    const [sentToday] = await cacheMGetNumbers([crisisAlertCountKey(dayKey)])
    if ((sentToday ?? 0) >= CRISIS_ALERT_DAILY_CAP) {
      logger.warn('[social/replies] crisis alert daily cap reached — flagged only', fields)
      return 'cap'
    }
    const { sendPushToTargets } = await import('@/lib/push/sender')
    const payload = crisisAlertPayload(platform, commentId)
    const summary = await sendPushToTargets(targets, () => payload, {
      ttlSeconds: ALERT_TTL_SECONDS,
      label: 'social-crisis',
    })
    if (summary.notConfigured) {
      await releaseAlertLock(platform, commentId)
      locked = false
      logger.warn('[social/replies] crisis alert not sent — VAPID not configured', fields)
      return 'not_configured'
    }
    if (summary.sent === 0) {
      await releaseAlertLock(platform, commentId)
      locked = false
      logger.warn('[social/replies] crisis alert push failed — will retry next run', {
        ...fields,
        ...summary,
      })
      return 'failed'
    }
    locked = false
    await cacheIncr(crisisAlertCountKey(dayKey), CRISIS_ALERT_COUNTER_TTL_SECONDS)
    logger.info('[social/replies] crisis alert sent', { ...fields, sent: summary.sent })
    return 'sent'
  } catch (error) {
    if (locked) await releaseAlertLock(platform, commentId)
    logger.error('[social/replies] crisis alert failed', {
      ...fields,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return 'failed'
  }
}
