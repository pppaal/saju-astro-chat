// src/lib/admin/adminAlert.ts
//
// 관리자 폰 알림 — 사이트가 스스로 알아챈 일을 관리자 기기에 알린다(웹푸시). 서버 전용.
//
//   - 문구는 아래 ADMIN_ALERTS 의 문장이 전부다. 회원 번호·이름·이메일·금액·오류 원문은 이
//     파일에 들어오지도 않는다(raiseAdminAlert 는 종류만 받는다). 내용은 관리자 화면에서 본다.
//   - 같은 종류는 한국 날짜로 하루 한 번(Redis SET NX). 확인하지 못하면(Redis 불가) 보내지 않는다.
//   - 한국시간 23:00~08:00 에는 울리지 않는다. 미뤄 두었다가 낮에 도는 작업
//     (deliverHeldAdminAlerts: 08:40 댓글 답글, 15:00 크레딧 점검)이 보낸다. 하루가 지나면 버린다.
//     보낸 알림도 23:00 이 지나면 기기에 늦게 도착하지 않도록 유효 시간을 그때까지로 둔다.
//   - 받을 기기가 없거나 실패해도 알아챈 일은 남는다: 로그 + 마지막으로 찾은 시각
//     (lastAdminFinding, 자동화 상태 화면이 보여 준다).
//   - 어떤 실패도 throw 하지 않는다. 로그는 warn 에 문자열만 — Error 를 넘기거나 error 로 찍으면
//     오류 기록(Sentry)에 새 오류가 되고, 그 오류가 다시 이 알림을 부른다.

import { cacheDel, cacheGet, cacheSet, cacheSetNx } from '@/lib/cache/redis-cache'
import { KST_OFFSET_MS, kstDayKey } from '@/lib/admin/businessDay'
import { logger } from '@/lib/logger'
import { adminPushTargets } from '@/lib/push/adminTargets'
import type { PushPayload, PushSendSummary, PushTarget } from '@/lib/push/sender'

export type AdminAlertKind = 'credit_use' | 'free_credits' | 'site_error'

export const ADMIN_ALERTS: Record<AdminAlertKind, { body: string; url: string }> = {
  credit_use: {
    body: '크레딧 사용이 평소보다 많아요. 눌러서 확인해 주세요.',
    url: '/admin/anomalies?days=1',
  },
  free_credits: {
    body: '무료 크레딧을 평소보다 많이 받은 회원이 있어요. 눌러서 확인해 주세요.',
    url: '/admin/anomalies?days=1',
  },
  site_error: {
    body: '사이트에 새 오류가 생겼어요. 눌러서 확인해 주세요.',
    url: '/admin/automation',
  },
}

export const ADMIN_ALERT_KINDS = Object.keys(ADMIN_ALERTS) as AdminAlertKind[]

export type AdminAlertOutcome =
  | 'sent'
  /** 오늘 같은 종류를 이미 보냈다. */
  | 'already_sent'
  /** 밤이라 미뤘다 — 낮에 도는 작업이 보낸다. */
  | 'held'
  | 'no_device'
  | 'not_configured'
  /** 하루 한 번인지 확인할 수 없어 보내지 않았다. */
  | 'lock_unavailable'
  | 'failed'

const HOUR_SECONDS = 3600
const DAY_SECONDS = 24 * HOUR_SECONDS
const QUIET_FROM_HOUR = 23
const QUIET_UNTIL_HOUR = 8
const SENT_TTL_SECONDS = 2 * DAY_SECONDS
const HELD_TTL_SECONDS = DAY_SECONDS
const FINDING_TTL_SECONDS = 90 * DAY_SECONDS

const sentKey = (kind: AdminAlertKind, now: Date) => `admin:alert:sent:${kind}:${kstDayKey(now)}`
const heldKey = (kind: AdminAlertKind) => `admin:alert:held:${kind}`
const findingKey = (kind: AdminAlertKind) => `admin:alert:last:${kind}`

const errorName = (error: unknown) => (error instanceof Error ? error.name : 'unknown')

/** 한국시간 하루 중 몇 초째인지. */
function kstSecondOfDay(now: Date): number {
  return Math.floor((now.getTime() + KST_OFFSET_MS) / 1000) % DAY_SECONDS
}

/** 알림이 울리지 않는 시간(한국시간 23:00~08:00)인지. */
export function inQuietHours(now: Date): boolean {
  const hour = Math.floor(kstSecondOfDay(now) / HOUR_SECONDS)
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR
}

export function adminAlertPayload(kind: AdminAlertKind): PushPayload {
  return { title: 'DestinyPal 관리자', ...ADMIN_ALERTS[kind], tag: `admin-${kind}` }
}

/** 마지막으로 이 일을 찾은 시각(ISO). 기록이 없으면 null. */
export async function lastAdminFinding(kind: AdminAlertKind): Promise<string | null> {
  const at = await cacheGet<unknown>(findingKey(kind))
  return typeof at === 'string' ? at : null
}

/** 다음 낮 실행이 보내도록 표시한다. */
async function hold(kind: AdminAlertKind, now: Date): Promise<boolean> {
  return cacheSet(heldKey(kind), now.toISOString(), HELD_TTL_SECONDS)
}

async function deliver(kind: AdminAlertKind, now: Date): Promise<AdminAlertOutcome> {
  const lockKey = sentKey(kind, now)
  const lock = await cacheSetNx(lockKey, now.toISOString(), SENT_TTL_SECONDS)
  if (lock === null) {
    logger.warn('[admin/alert] once-a-day check unavailable, not sent', { kind })
    return 'lock_unavailable'
  }
  const dropHeld = () => cacheDel(heldKey(kind))
  if (lock === false) {
    await dropHeld()
    return 'already_sent'
  }
  // 보내지 않은 것이 확실할 때만 오늘 몫을 돌려놓는다 — 다음 실행이 다시 보낼 수 있게.
  const giveBack = () => cacheDel(lockKey)

  let targets: PushTarget[]
  try {
    targets = await adminPushTargets()
  } catch (error) {
    await giveBack()
    await hold(kind, now)
    logger.warn('[admin/alert] devices could not be read, a later run tries again', {
      kind,
      reason: errorName(error),
    })
    return 'failed'
  }
  if (targets.length === 0) {
    await giveBack()
    await dropHeld()
    logger.warn('[admin/alert] no admin device has phone alerts turned on', { kind })
    return 'no_device'
  }

  let summary: PushSendSummary
  try {
    const { sendPushToTargets } = await import('@/lib/push/sender')
    const payload = adminAlertPayload(kind)
    const untilQuiet = QUIET_FROM_HOUR * HOUR_SECONDS - kstSecondOfDay(now)
    summary = await sendPushToTargets(targets, () => payload, {
      ttlSeconds: Math.max(60, untilQuiet),
      label: `admin-${kind}`,
    })
  } catch (error) {
    // 보낸 뒤 구독 표를 고치다 실패했을 수 있다 — 하루 한 번이 먼저이므로 다시 보내지 않는다.
    await dropHeld()
    logger.warn('[admin/alert] result unknown, not sent again today', {
      kind,
      reason: errorName(error),
    })
    return 'failed'
  }
  if (summary.notConfigured) {
    await giveBack()
    await dropHeld()
    logger.warn('[admin/alert] push keys are not set, not sent', { kind })
    return 'not_configured'
  }
  if (summary.sent === 0) {
    await giveBack()
    await hold(kind, now)
    logger.warn('[admin/alert] push failed, a later run tries again', {
      kind,
      failed: summary.failed,
      pruned: summary.pruned,
    })
    return 'failed'
  }
  await dropHeld()
  logger.info('[admin/alert] sent', { kind, devices: summary.sent })
  return 'sent'
}

/**
 * 관리자에게 알린다. 종류만 받는다 — 누구인지·얼마인지·무슨 오류인지는 부르는 쪽이 자기
 * 화면과 로그에 남긴다. throw 하지 않는다.
 */
export async function raiseAdminAlert(
  kind: AdminAlertKind,
  now: Date = new Date()
): Promise<AdminAlertOutcome> {
  await cacheSet(findingKey(kind), now.toISOString(), FINDING_TTL_SECONDS)
  if (!inQuietHours(now)) return deliver(kind, now)
  if (await hold(kind, now)) return 'held'
  logger.warn('[admin/alert] found at night and could not be kept for the morning', { kind })
  return 'lock_unavailable'
}

/** 밤에 미뤄 둔(또는 실패한) 알림을 보낸다. 낮에 도는 작업이 부른다. throw 하지 않는다. */
export async function deliverHeldAdminAlerts(
  now: Date = new Date()
): Promise<Partial<Record<AdminAlertKind, AdminAlertOutcome>>> {
  const out: Partial<Record<AdminAlertKind, AdminAlertOutcome>> = {}
  if (inQuietHours(now)) return out
  for (const kind of ADMIN_ALERT_KINDS) {
    if (await cacheGet<string>(heldKey(kind))) out[kind] = await deliver(kind, now)
  }
  return out
}
