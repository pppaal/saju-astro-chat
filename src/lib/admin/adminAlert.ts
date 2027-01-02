// src/lib/admin/adminAlert.ts
//
// 관리자 폰 알림 — 사이트가 스스로 알아챈 일을 관리자 기기에 알린다(웹푸시). 서버 전용.
//
//   - 문구는 alertTexts.ts 의 문장이 전부다. 내용은 관리자 화면에서 본다.
//   - 알리는 길은 둘이다.
//       낮에 알리는 일(raiseAdminAlert): 같은 종류는 한국 날짜로 하루 한 번(Redis SET NX). 확인하지
//       못하면 보내지 않는다. 한국시간 23:00~08:00 에는 울리지 않고, 미뤄 두었다가 낮에 도는 작업
//       (deliverHeldAdminAlerts: 15:00 크레딧 점검)이 보낸다. 하루가 지나면 버린다. 보낸 알림도
//       23:00 이 지나면 기기에 늦게 도착하지 않도록 유효 시간을 그때까지로 둔다.
//       돈 알림(ringMoneyAlerts): 찾은 즉시, 밤에도. 같은 일은 한 번만 — 이미 알린
//       일은 감사로그에서 읽고, 읽지 못하면 울린다. 못 듣는 것보다 두 번 듣는 편이 낫다.
//   - 보냈든 못 보냈든 감사로그(/admin/audit)에 한 줄이 남는다(action 'admin_alert'). 그래서 알림을
//     켠 기기가 없어도 찾은 일은 거기서 보인다.
//   - 어떤 실패도 throw 하지 않는다. 로그는 warn 에 문자열만 — Error 를 넘기거나 error 로 찍으면
//     오류 기록(Sentry)에 새 오류가 된다.

import { cacheDel, cacheGet, cacheSet, cacheSetNx } from '@/lib/cache/redis-cache'
import {
  ADMIN_ALERTS,
  ALERT_AUDIT,
  DAY_ALERT_KINDS,
  alertOf,
  type AdminAlertKind,
  type DayAlertKind,
} from '@/lib/admin/alertTexts'
import { DAY_MS, KST_OFFSET_MS, kstDayKey } from '@/lib/admin/businessDay'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { MONEY_KINDS, type MoneyFinding, type MoneyKind } from '@/lib/money/kinds'
import { adminPushTargets } from '@/lib/push/adminTargets'
import type { PushPayload, PushSendSummary, PushTarget } from '@/lib/push/sender'
import { inTime, soon } from '@/lib/sales/soon'

export type AdminAlertOutcome =
  | 'sent'
  /** 이미 알린 일이다. */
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

const sentKey = (kind: DayAlertKind, now: Date) => `admin:alert:sent:${kind}:${kstDayKey(now)}`
const heldKey = (kind: DayAlertKind) => `admin:alert:held:${kind}`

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

export function adminAlertPayload(kind: AdminAlertKind, firstCase?: string): PushPayload {
  return {
    title: 'DestinyPal 관리자',
    ...(alertOf(kind, firstCase) ?? ADMIN_ALERTS[kind]),
    tag: `admin-${kind}`,
  }
}

// ── 감사로그에 남기는 한 줄 ───────────────────────────────────────────────────

const NOTE_MS = 2_000

/** 감사로그 화면이 그대로 보여 준다. 오류 원문이 아니라 정해 둔 문장이다. */
const NOT_SENT: Partial<Record<AdminAlertOutcome, string>> = {
  no_device: '알림을 받을 기기가 없어요. 푸시 진단 화면에서 켜 주세요.',
  not_configured: '폰 알림이 아직 설정되지 않았어요.',
  lock_unavailable: '이미 보냈는지 확인할 수 없어 보내지 않았어요.',
  failed: '폰으로 못 갔을 수 있어요.',
}

/** 누구인지·얼마인지는 적지 않는다. cases 는 결제 번호·날짜·설정 이름이다. */
async function keepNote(
  kind: AdminAlertKind,
  cases: string[],
  outcome: AdminAlertOutcome
): Promise<void> {
  const notSent = NOT_SENT[outcome]
  if (outcome !== 'sent' && !notSent) return
  try {
    await inTime(
      prisma.adminAuditLog.create({
        data: {
          adminEmail: 'DestinyPal',
          ...ALERT_AUDIT,
          targetId: kind,
          metadata: { cases },
          success: outcome === 'sent',
          errorMessage: notSent ?? null,
        },
      }),
      NOTE_MS
    )
  } catch (error) {
    logger.warn('[admin/alert] could not be written down', { kind, reason: errorName(error) })
  }
}

// ── 낮에 알리는 일 ────────────────────────────────────────────────────────────

/** 다음 낮 실행이 보내도록 표시한다. */
async function hold(kind: DayAlertKind, now: Date): Promise<boolean> {
  return cacheSet(heldKey(kind), now.toISOString(), HELD_TTL_SECONDS)
}

async function deliverOnce(kind: DayAlertKind, now: Date): Promise<AdminAlertOutcome> {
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

async function deliver(kind: DayAlertKind, now: Date): Promise<AdminAlertOutcome> {
  const outcome = await deliverOnce(kind, now)
  await keepNote(kind, [kstDayKey(now)], outcome)
  return outcome
}

/**
 * 관리자에게 알린다. 종류만 받는다 — 누구인지·얼마인지는 부르는 쪽이 자기 화면과 로그에 남긴다.
 * throw 하지 않는다.
 */
export async function raiseAdminAlert(
  kind: DayAlertKind,
  now: Date = new Date()
): Promise<AdminAlertOutcome> {
  if (!inQuietHours(now)) return deliver(kind, now)
  if (await hold(kind, now)) return 'held'
  logger.warn('[admin/alert] found at night and could not be kept for the morning', { kind })
  await keepNote(kind, [kstDayKey(now)], 'lock_unavailable')
  return 'lock_unavailable'
}

/** 밤에 미뤄 둔(또는 실패한) 알림을 보낸다. 낮에 도는 작업이 부른다. throw 하지 않는다. */
export async function deliverHeldAdminAlerts(
  now: Date = new Date()
): Promise<Partial<Record<AdminAlertKind, AdminAlertOutcome>>> {
  const out: Partial<Record<AdminAlertKind, AdminAlertOutcome>> = {}
  if (inQuietHours(now)) return out
  for (const kind of DAY_ALERT_KINDS) {
    if (await cacheGet<string>(heldKey(kind))) out[kind] = await deliver(kind, now)
  }
  return out
}

// ── 돈 알림 ───────────────────────────────────────────────────────────────────

const TOLD_BACK_MS = 180 * DAY_MS
const MAX_TOLD = 1_000
const READ_MS = 2_500
const LOCK_MS = 1_000
const SEND_MS = 5_000
/** 두 점검이 같은 때에 돌 때만 막는다. 기억은 감사로그가 한다. */
const LOCK_SECONDS = 120
/** 보내지 못한 같은 일은 하루에 한 줄만 적는다. */
const NOTE_AGAIN_MS = 20 * 60 * 60 * 1000

/** MONEY_ALERTS=off 면 돈 알림은 울리지 않는다(찾는 일은 계속한다). 기본은 켜짐. */
export function moneyAlertsOff(env: Record<string, string | undefined> = process.env): boolean {
  return ['off', '0', 'false'].includes((env.MONEY_ALERTS ?? '').trim().toLowerCase())
}

interface Told {
  kind: string | null
  cases: string[]
  at: number
  sent: boolean
}

/** 그동안 알린 일. null: 읽지 못했다. */
async function readTold(now: Date): Promise<Told[] | null> {
  const rows = await soon(
    prisma.adminAuditLog.findMany({
      where: {
        action: ALERT_AUDIT.action,
        createdAt: { gte: new Date(now.getTime() - TOLD_BACK_MS) },
      },
      select: { targetId: true, metadata: true, createdAt: true, success: true },
      orderBy: { createdAt: 'desc' },
      take: MAX_TOLD,
    }),
    READ_MS
  )
  if (!rows) return null
  return rows.map((row) => {
    const cases = (row.metadata as { cases?: unknown } | null)?.cases
    return {
      kind: row.targetId,
      cases: Array.isArray(cases) ? cases.filter((id) => typeof id === 'string') : [],
      at: row.createdAt.getTime(),
      sent: row.success,
    }
  })
}

type Sender = Pick<typeof import('@/lib/push/sender'), 'sendPushToTargets'>

async function sendNow(
  kind: MoneyKind,
  cases: string[],
  targets: PushTarget[] | null,
  sender: Sender | null
): Promise<AdminAlertOutcome> {
  if (!targets || !sender) return 'failed'
  if (targets.length === 0) return 'no_device'
  const payload = adminAlertPayload(kind, cases[0])
  const summary = await soon(
    sender.sendPushToTargets(targets, () => payload, {
      ttlSeconds: DAY_SECONDS,
      label: `admin-${kind}`,
    }),
    SEND_MS
  )
  // 답이 없으면 갔는지 모른다. 다음 점검이 다시 보낸다.
  if (!summary) return 'failed'
  if (summary.notConfigured) return 'not_configured'
  return summary.sent > 0 ? 'sent' : 'failed'
}

/**
 * 돈 알림. 종류마다 한 번 울린다 — 같은 종류의 일이 여럿이어도 한 번에. 이미 알린 일은 빼고,
 * 무엇을 이미 알렸는지 읽지 못하면 울린다. throw 하지 않는다.
 */
export async function ringMoneyAlerts(
  findings: readonly MoneyFinding[],
  now: Date = new Date()
): Promise<Partial<Record<MoneyKind, AdminAlertOutcome>>> {
  if (findings.length === 0 || moneyAlertsOff()) return {}
  const [told, targets, sender] = await Promise.all([
    readTold(now),
    soon(adminPushTargets(), READ_MS),
    import('@/lib/push/sender').catch(() => null),
  ])

  const ring = async ({ kind, cases }: MoneyFinding): Promise<AdminAlertOutcome> => {
    const own = (told ?? []).filter((one) => one.kind === kind)
    const { againAfterMs } = MONEY_KINDS[kind]
    const fresh = cases.filter(
      (id) =>
        !own.some(
          (one) =>
            one.sent &&
            one.cases.includes(id) &&
            (againAfterMs === null || now.getTime() - one.at < againAfterMs)
        )
    )
    if (fresh.length === 0) return 'already_sent'
    const lock = await soon(
      cacheSetNx(`admin:alert:now:${kind}`, now.toISOString(), LOCK_SECONDS),
      LOCK_MS
    )
    if (lock === false) return 'already_sent'

    const outcome = await sendNow(kind, fresh, targets, sender)
    const noted = own.some(
      (one) =>
        !one.sent &&
        now.getTime() - one.at < NOTE_AGAIN_MS &&
        fresh.every((id) => one.cases.includes(id))
    )
    if (outcome === 'sent' || !noted) await keepNote(kind, fresh, outcome)
    logger.warn('[admin/alert] money', { kind, outcome })
    return outcome
  }

  const outcomes = await Promise.all(
    findings.map(async (finding) => [finding.kind, await ring(finding)] as const)
  )
  return Object.fromEntries(outcomes)
}
