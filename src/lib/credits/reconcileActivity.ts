/**
 * 과금↔활동 정합성(reconciliation) — "크레딧은 차감됐는데 그 활동 레코드가 없음"
 * 을 *사후에* 정확히 잡는다.
 *
 * 배경: 과금은 서버에서 원자적으로 일어나지만 활동 기록(세션/리딩)은 클라
 * best-effort 저장에 의존하던 시절, 클라 저장이 끝내 도착하지 않으면 "차감 1,
 * 활동 0" 인 조용한 매출 버그가 났다. ensure*Record 안전망이 그 갭을 메우지만,
 * 안전망 자체가 실패하거나 새 과금 경로가 안전망을 빼먹으면 다시 갭이 생긴다.
 * 이 함수는 그걸 *감지*하는 그물 — 패치(증상)가 아니라 부류를 잡는 장치다.
 *
 * 동작: consumeCredits 가 CONSUME 감사행 metadata 에 박은 활동 링크
 * (activityType + activityRef = 활동 레코드 PK)를 읽어, 해당 PK 의 행이 실제로
 * 존재하는지 배치 확인한다. 없으면 "고아 과금(orphaned charge)" 으로 보고.
 *
 * 한계(v1, 의도된 보수성):
 *  - 활동 링크가 없는 과금(레거시/게스트/링크 누락)은 스캔 대상이 아니다.
 *  - tarot_followup 은 부모 리딩 존재만 확인한다(append 턴 자체가 아니라).
 *
 * 환불된 차감은 고아가 아니다: REFUND 행에는 어느 차감을 되돌렸는지 적혀 있지 않아서,
 * 같은 사람·같은 apiRoute 의 바로 앞 차감 하나와 짝짓는다(refundedCharges). 같은 활동
 * (activityRef)은 차감이 여러 번이어도 한 건으로 보고한다.
 */

import { prisma } from '@/lib/db/prisma'

export type ChargeActivityType =
  | 'counselor_session'
  | 'compat_session'
  | 'tarot_reading'
  | 'tarot_followup'

export interface OrphanedCharge {
  transactionId: string
  userId: string
  createdAt: Date
  amount: number
  apiRoute?: string
  activityType: ChargeActivityType
  activityRef: string
}

export interface ReconcileResult {
  /** 윈도 내 스캔한 CONSUME 행 수. */
  scanned: number
  /** 그중 활동 링크(activityType+activityRef)가 있던 행 수. */
  linked: number
  /** 링크는 있는데 활동 레코드가 없고 환불도 안 된 고아 과금. 같은 활동은 한 건. */
  orphaned: OrphanedCharge[]
}

interface LinkedCharge extends OrphanedCharge {}

function readLink(
  metadata: unknown
): { activityType: ChargeActivityType; activityRef: string; apiRoute?: string } | null {
  if (typeof metadata !== 'object' || metadata === null) return null
  const m = metadata as Record<string, unknown>
  const activityType = m.activityType
  const activityRef = m.activityRef
  if (typeof activityType !== 'string' || typeof activityRef !== 'string' || !activityRef) {
    return null
  }
  if (
    activityType !== 'counselor_session' &&
    activityType !== 'compat_session' &&
    activityType !== 'tarot_reading' &&
    activityType !== 'tarot_followup'
  ) {
    return null
  }
  return {
    activityType,
    activityRef,
    apiRoute: typeof m.apiRoute === 'string' ? m.apiRoute : undefined,
  }
}

type LedgerRow = { id: string; userId: string; createdAt: Date; metadata: unknown }

/** One charge or one refund can be several rows, one per credit pack, written one after the other. */
const SAME_MOMENT_MS = 5_000

const routeOf = (metadata: unknown): string | null => {
  const route = (metadata as { apiRoute?: unknown } | null)?.apiRoute
  return typeof route === 'string' && route ? route.replace(/^\/?(?:api\/)?/, '') : null
}

/** Rows of one person and one route, oldest first, with the rows of one moment put together. */
function moments(rows: readonly LedgerRow[]): Map<string, { at: number; ids: string[] }[]> {
  const found = new Map<string, { at: number; ids: string[] }[]>()
  const oldestFirst = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  for (const row of oldestFirst) {
    const route = routeOf(row.metadata)
    if (!route) continue
    const key = `${row.userId}|${route}`
    const at = row.createdAt.getTime()
    const list = found.get(key) ?? []
    const last = list[list.length - 1]
    if (last && at - last.at <= SAME_MOMENT_MS) last.ids.push(row.id)
    else list.push({ at, ids: [row.id] })
    found.set(key, list)
  }
  return found
}

/**
 * Ids of the charges that were paid back. A refund does not say which charge it
 * belongs to, so each refund takes the last charge before it, of the same
 * person on the same route, that no other refund has taken.
 */
function refundedCharges(charges: readonly LedgerRow[], refunds: readonly LedgerRow[]) {
  const paidBack = new Set<string>()
  const chargesOf = moments(charges)
  for (const [key, list] of moments(refunds)) {
    const open = [...(chargesOf.get(key) ?? [])]
    for (const refund of list) {
      const before = open.filter((charge) => charge.at <= refund.at)
      const charge = before[before.length - 1]
      if (!charge) continue
      for (const id of charge.ids) paidBack.add(id)
      open.splice(open.indexOf(charge), 1)
    }
  }
  return paidBack
}

/**
 * 윈도 내 CONSUME 감사행을 스캔해, 활동 링크가 가리키는 레코드가 실제로
 * 존재하는지 확인하고 고아 과금을 반환한다.
 */
export async function findOrphanedCharges(opts: {
  since: Date
  until?: Date
  /** 스캔 상한(과부하 방지). 기본 5000. */
  limit?: number
}): Promise<ReconcileResult> {
  const rows = await prisma.creditTransaction.findMany({
    where: {
      type: 'CONSUME',
      createdAt: { gte: opts.since, ...(opts.until ? { lte: opts.until } : {}) },
    },
    select: { id: true, userId: true, createdAt: true, amount: true, metadata: true },
    orderBy: { createdAt: 'desc' },
    take: opts.limit ?? 5000,
  })

  const linked: LinkedCharge[] = []
  for (const r of rows) {
    const link = readLink(r.metadata)
    if (!link) continue
    linked.push({
      transactionId: r.id,
      userId: r.userId,
      createdAt: r.createdAt,
      amount: r.amount,
      apiRoute: link.apiRoute,
      activityType: link.activityType,
      activityRef: link.activityRef,
    })
  }

  // 활동 종류별로 PK 를 모아 배치 존재 확인(테이블당 쿼리 1번).
  const counselorRefs = new Set<string>()
  const tarotRefs = new Set<string>()
  for (const l of linked) {
    if (l.activityType === 'counselor_session' || l.activityType === 'compat_session') {
      counselorRefs.add(l.activityRef)
    } else {
      tarotRefs.add(l.activityRef)
    }
  }

  const [counselorRows, tarotRows] = await Promise.all([
    counselorRefs.size
      ? prisma.counselorChatSession.findMany({
          where: { id: { in: [...counselorRefs] } },
          select: { id: true },
        })
      : Promise.resolve([] as { id: string }[]),
    tarotRefs.size
      ? prisma.tarotReading.findMany({
          where: { id: { in: [...tarotRefs] } },
          select: { id: true },
        })
      : Promise.resolve([] as { id: string }[]),
  ])

  const existing = new Set<string>()
  for (const r of counselorRows) existing.add(r.id)
  for (const r of tarotRows) existing.add(r.id)

  const without = linked.filter((l) => !existing.has(l.activityRef))
  if (!without.length) return { scanned: rows.length, linked: linked.length, orphaned: [] }

  const refunds = await prisma.creditTransaction.findMany({
    where: {
      type: 'REFUND',
      userId: { in: [...new Set(without.map((l) => l.userId))] },
      createdAt: { gte: opts.since },
    },
    select: { id: true, userId: true, createdAt: true, metadata: true },
  })
  const paidBack = refundedCharges(rows, refunds)

  const seen = new Set<string>()
  const orphaned = without.filter((l) => {
    if (paidBack.has(l.transactionId) || seen.has(l.activityRef)) return false
    seen.add(l.activityRef)
    return true
  })

  return { scanned: rows.length, linked: linked.length, orphaned }
}
