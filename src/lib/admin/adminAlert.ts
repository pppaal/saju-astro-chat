// src/lib/admin/adminAlert.ts
//
// 관리자 폰 알림 — 사이트가 스스로 알아챈 일을 관리자 기기에 알린다(웹푸시). 서버 전용.
//
//   - 문구는 alertTexts.ts 의 문장이 전부다. 내용은 관리자 화면에서 본다.
//   - 알리는 길은 둘이다.
//       낮에 알리는 일(raiseAdminAlert): 같은 종류는 한국 날짜로 하루 한 번(Redis SET NX). Redis 가
//       답하지 않으면 감사로그에서 오늘 알렸는지 본다. 한국시간 23:00~08:00 에는 울리지 않고, 미뤄
//       두었다가 낮에 도는 작업(deliverHeldAdminAlerts: 15:00 크레딧 점검)이 보낸다. 하루가 지나면
//       버린다. 보낸 알림도 23:00 이 지나면 기기에 늦게 도착하지 않도록 유효 시간을 그때까지로 둔다.
//       돈 알림(ringMoneyAlerts): 찾은 즉시, 밤에도. 이미 알린 일은 감사로그에서 읽는다.
//     어느 쪽이든 이미 알렸는지 끝내 알 수 없으면 울린다. 못 듣는 것보다 두 번 듣는 편이 낫다.
//   - 보냈든 못 보냈든 감사로그(/admin/audit)에 한 줄이 남는다(action 'admin_alert'). 그래서 알림을
//     켠 기기가 없어도 찾은 일은 거기서 보인다.
//   - Redis·표·푸시 서비스가 멈춰도 여기서 오래 기다리지 않는다. 부르는 일은 1분 안에 끝나야 한다.
//   - 어떤 실패도 throw 하지 않는다. 로그는 warn 에 문자열만 — Error 를 넘기거나 error 로 찍으면
//     오류 기록(Sentry)에 새 오류가 된다.

import { cacheDel, cacheGet, cacheSet, cacheSetNx } from '@/lib/cache/redis-cache'
import {
  ADMIN_ALERTS,
  ALERT_AUDIT,
  DAY_ALERT_KINDS,
  alertOf,
  casesOfNote,
  type AdminAlertKind,
  type DayAlertKind,
} from '@/lib/admin/alertTexts'
import { DAY_MS, KST_OFFSET_MS, kstDayKey } from '@/lib/admin/businessDay'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import {
  MONEY_KINDS,
  MONEY_KIND_LIST,
  type MoneyFinding,
  type MoneyKind,
  type Told,
} from '@/lib/money/kinds'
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
  /** 밤에 찾았는데 아침까지 기억해 둘 수 없었다. */
  | 'not_kept'
  | 'failed'

const HOUR_SECONDS = 3600
const DAY_SECONDS = 24 * HOUR_SECONDS
const QUIET_FROM_HOUR = 23
const QUIET_UNTIL_HOUR = 8
const SENT_TTL_SECONDS = 2 * DAY_SECONDS
const HELD_TTL_SECONDS = DAY_SECONDS

const sentKey = (kind: DayAlertKind, now: Date) => `admin:alert:sent:${kind}:${kstDayKey(now)}`
const heldKey = (kind: DayAlertKind) => `admin:alert:held:${kind}`

const STORE_MS = 1_000
const READ_MS = 2_500
const SEND_MS = 5_000
const NOTE_MS = 2_000

/** 멈춘 Redis 는 답이 없는 Redis 다. */
const store = {
  get: (key: string) => soon(cacheGet<string>(key), STORE_MS),
  set: async (key: string, value: string, seconds: number) =>
    (await soon(cacheSet(key, value, seconds), STORE_MS)) === true,
  setNx: (key: string, value: string, seconds: number) =>
    soon(cacheSetNx(key, value, seconds), STORE_MS),
  del: (key: string) => soon(cacheDel(key), STORE_MS),
}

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

/** 같은 tag 의 알림은 앞의 것을 소리 없이 바꾼다. 그래서 울릴 때마다 tag 가 다르다. */
export function adminAlertPayload(
  kind: AdminAlertKind,
  now: Date,
  cases: readonly string[] = []
): PushPayload {
  const { body, url } = alertOf(kind, cases) ?? ADMIN_ALERTS[kind]
  return { title: 'DestinyPal 관리자', body, url, tag: `admin-${kind}-${now.getTime()}` }
}

// ── 감사로그에 남기는 한 줄 ───────────────────────────────────────────────────

/** 감사로그 화면이 그대로 보여 준다. 오류 원문이 아니라 정해 둔 문장이다. */
const NOT_SENT: Partial<Record<AdminAlertOutcome, string>> = {
  no_device: '알림을 받을 기기가 없어요. ‘푸시 진단’ 화면에서 켜 주세요.',
  not_configured: '폰 알림이 아직 설정되지 않았어요.',
  not_kept: '밤에 찾았는데 아침까지 기억해 둘 수 없어서 보내지 못했어요.',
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

const TOLD_BACK_MS = 180 * DAY_MS
const MAX_TOLD = 1_000

interface ToldLine extends Told {
  kind: string | null
  sent: boolean
}

/** 그동안 알린 일. null: 읽지 못했다. */
async function readTold(now: Date): Promise<ToldLine[] | null> {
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
  return (
    rows?.map((row) => ({
      kind: row.targetId,
      cases: casesOfNote(row.metadata),
      at: row.createdAt.getTime(),
      sent: row.success,
    })) ?? null
  )
}

// ── 낮에 알리는 일 ────────────────────────────────────────────────────────────

/** 다음 낮 실행이 보내도록 표시한다. */
async function hold(kind: DayAlertKind, now: Date): Promise<boolean> {
  return store.set(heldKey(kind), now.toISOString(), HELD_TTL_SECONDS)
}

/** Redis 없이: 오늘(한국 날짜) 이미 알렸나. 감사로그도 못 읽으면 아니라고 본다. */
async function toldToday(kind: DayAlertKind, now: Date): Promise<boolean> {
  const today = kstDayKey(now)
  const told = (await readTold(now)) ?? []
  return told.some((one) => one.kind === kind && one.sent && kstDayKey(new Date(one.at)) === today)
}

async function deliverOnce(kind: DayAlertKind, now: Date): Promise<AdminAlertOutcome> {
  const lockKey = sentKey(kind, now)
  const lock = await store.setNx(lockKey, now.toISOString(), SENT_TTL_SECONDS)
  const dropHeld = () => store.del(heldKey(kind))
  if (lock === false || (lock === null && (await toldToday(kind, now)))) {
    await dropHeld()
    return 'already_sent'
  }
  // 보내지 않은 것이 확실할 때만 오늘 몫을 돌려놓는다 — 다음 실행이 다시 보낼 수 있게.
  const giveBack = () => store.del(lockKey)

  let targets: PushTarget[]
  try {
    targets = await inTime(adminPushTargets(), READ_MS)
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
    const payload = adminAlertPayload(kind, now)
    const untilQuiet = QUIET_FROM_HOUR * HOUR_SECONDS - kstSecondOfDay(now)
    summary = await inTime(
      sendPushToTargets(targets, () => payload, {
        ttlSeconds: Math.max(60, untilQuiet),
        label: `admin-${kind}`,
      }),
      SEND_MS
    )
  } catch (error) {
    // 이미 갔는데 그 뒤에 실패했거나 늦은 것일 수 있다 — 하루 한 번이 먼저이므로 다시 보내지 않는다.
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
  await keepNote(kind, [kstDayKey(now)], 'not_kept')
  return 'not_kept'
}

/** 밤에 미뤄 둔(또는 실패한) 알림을 보낸다. 낮에 도는 작업이 부른다. throw 하지 않는다. */
export async function deliverHeldAdminAlerts(
  now: Date = new Date()
): Promise<Partial<Record<AdminAlertKind, AdminAlertOutcome>>> {
  const out: Partial<Record<AdminAlertKind, AdminAlertOutcome>> = {}
  if (inQuietHours(now)) return out
  for (const kind of DAY_ALERT_KINDS) {
    if (await store.get(heldKey(kind))) out[kind] = await deliver(kind, now)
  }
  return out
}

// ── 돈 알림 ───────────────────────────────────────────────────────────────────

/** 두 점검이 같은 때에 돌 때만 막는다. 기억은 감사로그가 한다. */
const LOCK_SECONDS = 120
/** 보내지 못한 같은 일은 하루에 한 줄만 적는다. */
const NOTE_AGAIN_MS = 20 * 60 * 60 * 1000

/** MONEY_ALERTS=off 면 돈 알림은 울리지 않는다(찾는 일은 계속한다). 기본은 켜짐. */
export function moneyAlertsOff(env: Record<string, string | undefined> = process.env): boolean {
  return ['off', '0', 'false'].includes((env.MONEY_ALERTS ?? '').trim().toLowerCase())
}

type Sender = Pick<typeof import('@/lib/push/sender'), 'sendPushToTargets'>

/** 한 종류와, 그 가운데 이번에 알릴 일. */
interface Due {
  kind: MoneyKind
  cases: string[]
  /** 못 보냈다는 같은 줄이 오늘 이미 있다. */
  noted: boolean
}

/** 아직 알리지 않았거나, 알린 지 오래인데 그대로인 일. */
function freshCases({ kind, cases, toldAs }: MoneyFinding, own: ToldLine[], now: Date): string[] {
  const { againAfterMs } = MONEY_KINDS[kind]
  const counts = (line: ToldLine) =>
    line.sent && (againAfterMs === null || now.getTime() - line.at < againAfterMs)
  return cases.filter(
    (id) => !own.some((line) => counts(line) && (line.cases.includes(id) || toldAs?.(id, line)))
  )
}

async function sendOne(
  { kind, cases }: Due,
  target: PushTarget,
  sender: Sender,
  now: Date,
  ms: number
): Promise<AdminAlertOutcome> {
  if (ms <= 0) return 'failed'
  const payload = adminAlertPayload(kind, now, cases)
  const summary = await soon(
    sender.sendPushToTargets([target], () => payload, {
      ttlSeconds: DAY_SECONDS,
      label: `admin-${kind}`,
    }),
    ms
  )
  // 답이 없으면 갔는지 모른다. 다음 점검이 다시 보낸다.
  if (summary?.notConfigured) return 'not_configured'
  return summary && summary.sent > 0 ? 'sent' : 'failed'
}

/**
 * 기기마다 급한 것부터 하나씩 보낸다. 한 번 실패한 기기에는 이번 점검에서 더 보내지 않는다: 실패는
 * 기기에 쌓이고 다섯이면 죽은 기기로 친다. 푸시 서비스의 잠깐 고장 하나가 그 다섯이 되면 안 된다.
 */
async function sendInTurn(
  due: Due[],
  targets: PushTarget[] | null,
  sender: Sender | null,
  now: Date
): Promise<Map<MoneyKind, AdminAlertOutcome>> {
  const noOne: AdminAlertOutcome = targets?.length === 0 ? 'no_device' : 'failed'
  const outcomes = new Map<MoneyKind, AdminAlertOutcome>(due.map(({ kind }) => [kind, noOne]))
  if (!targets || !sender) return outcomes
  const end = Date.now() + SEND_MS
  await Promise.all(
    targets.map(async (target) => {
      for (const one of due) {
        const outcome = await sendOne(one, target, sender, now, end - Date.now())
        // 한 기기라도 받았으면 알린 것이다.
        if (outcomes.get(one.kind) !== 'sent') outcomes.set(one.kind, outcome)
        if (outcome === 'failed') return
      }
    })
  )
  return outcomes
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

  const dueOf = async (finding: MoneyFinding): Promise<Due | null> => {
    const { kind } = finding
    const own = (told ?? []).filter((line) => line.kind === kind)
    const cases = freshCases(finding, own, now)
    if (cases.length === 0) return null
    const lock = await store.setNx(`admin:alert:now:${kind}`, now.toISOString(), LOCK_SECONDS)
    if (lock === false) return null
    const noted = own.some(
      (line) =>
        !line.sent &&
        now.getTime() - line.at < NOTE_AGAIN_MS &&
        cases.every((id) => line.cases.includes(id))
    )
    return { kind, cases, noted }
  }
  const byUrgency = MONEY_KIND_LIST.flatMap((kind) => findings.filter((one) => one.kind === kind))
  const due = (await Promise.all(byUrgency.map(dueOf))).filter((one) => one !== null)

  const outcomes = await sendInTurn(due, targets, sender, now)
  await Promise.all(
    due.map(async ({ kind, cases, noted }) => {
      const outcome = outcomes.get(kind) ?? 'failed'
      logger.warn('[admin/alert] money', { kind, outcome })
      if (outcome === 'sent' || !noted) await keepNote(kind, cases, outcome)
    })
  )
  return Object.fromEntries(
    findings.map(({ kind }) => [kind, outcomes.get(kind) ?? ('already_sent' as const)])
  )
}
