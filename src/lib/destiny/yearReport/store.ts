/**
 * 신년 리포트 저장소 — YearReport 테이블 읽기·쓰기 한 곳.
 *
 * 상태 전이(한 행 = 한 번의 구매 시도):
 *   pending(행 생성, 차감 전) → generating(차감 완료, 생성 중) → completed(전문 저장)
 *                        ↘ failed(실패 — 차감됐으면 환불, idempotencyKey 를 비워 키 해제)
 * 전이는 전부 "현재 상태 조건부 updateMany" 라 두 경로(스트림 콜백 · 오래된 생성 정리)가 겹쳐도
 * 한쪽만 이긴다 — 이긴 쪽만 환불한다.
 *
 * 두 잠금(DB 가 막는다):
 *  - 입력 잠금: (userId, year, inputHash) 부분 unique — 상태가 pending|generating|completed 인 행은
 *    한 입력에 하나뿐. 다른 탭·다른 멱등 키로 같은 출생 입력을 동시에 사도 두 번째 createPending
 *    이 P2002 로 막혀 차감 0 으로 첫 시도를 돌려받는다. failed 행은 빠진다(실패 뒤 재구매 가능).
 *  - 환불 잠금: refundedAt 이 그 행의 영구 환불 표지다. 실패 전이와 같은 쓰기에서(또는 환불 재시도
 *    때 조건부로) 먼저 찍고 나서 환불한다 — refundCreditsOnce 의 24h 마커가 지워진 뒤에도 같은
 *    시도를 두 번 환불하지 않는다. 환불이 던지면 표지를 되돌려 정리 작업이 다시 시도한다.
 *
 * self-heal: 배포 직후 phantom-apply 로 테이블이 없으면(P2021/42P01) 라이브 커넥션으로
 * CREATE TABLE IF NOT EXISTS 를 실행하고 한 번 더 시도한다 — /api/admin/visitors 의 PageView
 * self-heal 과 같은 패턴. DDL 은 마이그레이션 20261210120000_year_report ·
 * scripts/prisma-schema-verify.js 와 같다.
 */
import { createHash } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { parseBirthSnapshot, type YearReportBirthSnapshot } from './input'

export type YearReportStatus = 'pending' | 'generating' | 'completed' | 'failed'

export interface YearReportRecord {
  id: string
  userId: string
  year: number
  inputHash: string
  locale: string
  birthSnapshot: YearReportBirthSnapshot | null
  content: string
  status: YearReportStatus
  chargedCredits: number
  failReason: string | null
  createdAt: Date
  completedAt: Date | null
  refundedAt: Date | null
}

/**
 * 입력 잠금 — 한 사용자·한 해·한 출생 입력의 살아 있는(pending|generating|completed) 행은 하나.
 * Prisma 스키마로는 부분 인덱스를 못 적어 마이그레이션·self-heal·schema-verify 에만 있다.
 */
export const YEAR_REPORT_ACTIVE_INPUT_INDEX_DDL = `CREATE UNIQUE INDEX IF NOT EXISTS "YearReport_active_input_key" ON "YearReport"("userId", "year", "inputHash") WHERE "status" IN ('pending', 'generating', 'completed')`

const YEAR_REPORT_DDL = [
  `CREATE TABLE IF NOT EXISTS "YearReport" (
     "id" TEXT NOT NULL,
     "userId" TEXT NOT NULL,
     "year" INTEGER NOT NULL,
     "inputHash" TEXT NOT NULL,
     "locale" TEXT NOT NULL DEFAULT 'en',
     "birthSnapshot" JSONB NOT NULL,
     "content" TEXT NOT NULL DEFAULT '',
     "status" TEXT NOT NULL DEFAULT 'pending',
     "chargedCredits" INTEGER NOT NULL DEFAULT 0,
     "failReason" TEXT,
     "idempotencyKey" TEXT,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "completedAt" TIMESTAMP(3),
     "refundedAt" TIMESTAMP(3),
     CONSTRAINT "YearReport_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "YearReport_idempotencyKey_key" ON "YearReport"("idempotencyKey")`,
  `CREATE INDEX IF NOT EXISTS "YearReport_userId_year_inputHash_idx" ON "YearReport"("userId", "year", "inputHash")`,
  `CREATE INDEX IF NOT EXISTS "YearReport_createdAt_idx" ON "YearReport"("createdAt")`,
  YEAR_REPORT_ACTIVE_INPUT_INDEX_DDL,
  `DO $$ BEGIN
     ALTER TABLE "YearReport" ADD CONSTRAINT "YearReport_userId_fkey"
       FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
   EXCEPTION WHEN duplicate_object THEN null; END $$`,
]

/** 테이블이 없다는 오류인가(Prisma P2021 · Postgres 42P01 · 메시지). */
export function isMissingTableError(err: unknown): boolean {
  const code = (err as { code?: string } | undefined)?.code
  if (code === 'P2021' || code === '42P01') return true
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /relation "?YearReport"? does not exist|table .*YearReport.* does not exist/i.test(msg)
}

async function ensureYearReportTable(): Promise<boolean> {
  try {
    for (const stmt of YEAR_REPORT_DDL) await prisma.$executeRawUnsafe(stmt)
    return true
  } catch (err) {
    logger.error('[yearReport/store] YearReport self-heal failed', {
      err: err instanceof Error ? err.message : String(err),
    })
    return false
  }
}

/** 테이블이 없으면 한 번 만들고 다시 시도. 그 밖의 오류는 그대로 던진다. */
async function withSelfHeal<T>(label: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    if (!isMissingTableError(err)) throw err
    const healed = await ensureYearReportTable()
    logger.warn(`[yearReport/store] YearReport table missing (${label}) — self-heal`, { healed })
    if (!healed) throw err
    return fn()
  }
}

/** DB 에는 원문 키 대신 해시만 — 길이 고정, 헤더 원문 비노출. */
export function hashIdempotencyKey(scopedKey: string): string {
  return createHash('sha256').update(scopedKey).digest('hex')
}

const STATUSES: ReadonlySet<string> = new Set(['pending', 'generating', 'completed', 'failed'])

type Row = {
  id: string
  userId: string
  year: number
  inputHash: string
  locale: string
  birthSnapshot: Prisma.JsonValue
  content: string
  status: string
  chargedCredits: number
  failReason: string | null
  createdAt: Date
  completedAt: Date | null
  refundedAt: Date | null
}

const SELECT = {
  id: true,
  userId: true,
  year: true,
  inputHash: true,
  locale: true,
  birthSnapshot: true,
  content: true,
  status: true,
  chargedCredits: true,
  failReason: true,
  createdAt: true,
  completedAt: true,
  refundedAt: true,
} as const

function toRecord(r: Row): YearReportRecord {
  return {
    ...r,
    birthSnapshot: parseBirthSnapshot(r.birthSnapshot),
    status: (STATUSES.has(r.status) ? r.status : 'failed') as YearReportStatus,
  }
}

export interface CreatePendingInput {
  userId: string
  year: number
  inputHash: string
  locale: string
  birthSnapshot: YearReportBirthSnapshot
  idempotencyKeyHash: string
}

/** 같은 입력의 완성 리포트(가장 최근). */
export async function findCompletedForInput(
  userId: string,
  year: number,
  inputHash: string
): Promise<YearReportRecord | null> {
  const row = await withSelfHeal('findCompleted', () =>
    prisma.yearReport.findFirst({
      where: { userId, year, inputHash, status: 'completed' },
      orderBy: { createdAt: 'desc' },
      select: SELECT,
    })
  )
  return row ? toRecord(row) : null
}

/** 같은 입력으로 진행 중(pending/generating)인 시도(가장 최근). */
export async function findInFlightForInput(
  userId: string,
  year: number,
  inputHash: string
): Promise<YearReportRecord | null> {
  const row = await withSelfHeal('findInFlight', () =>
    prisma.yearReport.findFirst({
      where: { userId, year, inputHash, status: { in: ['pending', 'generating'] } },
      orderBy: { createdAt: 'desc' },
      select: SELECT,
    })
  )
  return row ? toRecord(row) : null
}

export async function findByIdempotencyKey(keyHash: string): Promise<YearReportRecord | null> {
  const row = await withSelfHeal('findByKey', () =>
    prisma.yearReport.findUnique({ where: { idempotencyKey: keyHash }, select: SELECT })
  )
  return row ? toRecord(row) : null
}

/** 소유자 본인의 리포트만(다른 사람 id 는 null — 존재 여부도 숨긴다). */
export async function findForOwner(id: string, userId: string): Promise<YearReportRecord | null> {
  const row = await withSelfHeal('findForOwner', () =>
    prisma.yearReport.findFirst({ where: { id, userId }, select: SELECT })
  )
  return row ? toRecord(row) : null
}

/**
 * pending 행 생성 — idempotencyKey unique 와 입력 잠금(부분 unique)이 DB 잠금이다. 같은 키가
 * 이미 행을 가졌거나 같은 입력의 살아 있는 행이 있으면 { duplicate: true } — 호출자는 그 행을
 * 찾아 차감 없이 돌려준다.
 */
export async function createPending(
  input: CreatePendingInput
): Promise<{ record: YearReportRecord } | { duplicate: true }> {
  try {
    const row = await withSelfHeal('createPending', () =>
      prisma.yearReport.create({
        data: {
          userId: input.userId,
          year: input.year,
          inputHash: input.inputHash,
          locale: input.locale,
          birthSnapshot: input.birthSnapshot as unknown as Prisma.InputJsonValue,
          idempotencyKey: input.idempotencyKeyHash,
          status: 'pending',
        },
        select: SELECT,
      })
    )
    return { record: toRecord(row) }
  } catch (err) {
    if ((err as { code?: string } | undefined)?.code === 'P2002') return { duplicate: true }
    throw err
  }
}

/** 차감 전 실패(잔액 부족·차감 오류) — 행을 지운다(과금 없음 = 시도 기록도 없음). */
export async function deletePending(id: string): Promise<void> {
  await withSelfHeal('deletePending', () =>
    prisma.yearReport.deleteMany({ where: { id, status: 'pending' } })
  )
}

/** pending → generating(차감 완료). */
export async function markGenerating(id: string, chargedCredits: number): Promise<boolean> {
  const r = await withSelfHeal('markGenerating', () =>
    prisma.yearReport.updateMany({
      where: { id, status: 'pending' },
      data: { status: 'generating', chargedCredits },
    })
  )
  return r.count === 1
}

/** generating → completed(전문 저장). 이미 실패 처리됐으면 false(덮어쓰지 않는다). */
export async function markCompleted(id: string, content: string, now: Date): Promise<boolean> {
  const r = await withSelfHeal('markCompleted', () =>
    prisma.yearReport.updateMany({
      where: { id, status: 'generating' },
      data: { status: 'completed', content, completedAt: now },
    })
  )
  return r.count === 1
}

/**
 * pending|generating → failed. 키를 비워 같은 idempotency 키의 재시도가 새 행으로 다시 시작하게 한다.
 * 이 호출이 전이를 이겼을 때만 true — 호출자는 true 일 때만 환불한다.
 *
 * refundLockAt 을 주면(차감된 시도) 같은 쓰기에서 refundedAt 을 찍는다 — 전이와 환불 잠금이
 * 한 번의 조건부 쓰기라, 이긴 쪽 하나만 환불한다.
 */
export async function markFailed(
  id: string,
  reason: string,
  refundLockAt?: Date,
  chargedCredits?: number
): Promise<boolean> {
  const r = await withSelfHeal('markFailed', () =>
    prisma.yearReport.updateMany({
      where: { id, status: { in: ['pending', 'generating'] } },
      data: {
        status: 'failed',
        failReason: reason.slice(0, 120),
        idempotencyKey: null,
        ...(refundLockAt ? { refundedAt: refundLockAt } : {}),
        // pending 인 채 차감된 시도(상태 기록 전에 끊김)도 차감액을 남긴다 — 환불이 던져 잠금을
        // 되돌리면 findUnrefundedFailed(chargedCredits > 0)가 다시 집어 환불한다.
        ...(chargedCredits && chargedCredits > 0 ? { chargedCredits } : {}),
      },
    })
  )
  return r.count === 1
}

/**
 * 이 시도에서 실제로 차감된 크레딧 — 원장 CONSUME 감사행 중 metadata.activityRef 가 행 id 인 것의
 * 합(읽기만, 크레딧 코드는 건드리지 않는다). consumeCredits 는 차감과 감사행을 한 트랜잭션에
 * 쓰므로 감사행이 보이면 차감이 커밋된 것이다. 차감 응답을 잃었거나(던짐) 차감 직후 상태 기록
 * 전에 끊긴 시도를 환불할지 정할 때만 쓴다.
 */
export async function findChargedCredits(userId: string, reportId: string): Promise<number> {
  const rows = await prisma.creditTransaction.findMany({
    where: { userId, type: 'CONSUME', metadata: { path: ['activityRef'], equals: reportId } },
    select: { amount: true },
  })
  return rows.reduce((sum, r) => sum + Math.max(0, -r.amount), 0)
}

/**
 * 이미 failed 인데 환불 표지가 없는 차감된 시도의 환불 잠금(환불이 던져 표지를 되돌린 행의
 * 재시도용). 이 호출이 표지를 찍었을 때만 true.
 */
export async function claimRefundRetry(id: string, now: Date): Promise<boolean> {
  const r = await withSelfHeal('claimRefundRetry', () =>
    prisma.yearReport.updateMany({
      where: { id, status: 'failed', refundedAt: null, chargedCredits: { gt: 0 } },
      data: { refundedAt: now },
    })
  )
  return r.count === 1
}

/** 환불이 실패했을 때 잠금 표지를 되돌린다(그 표지가 이 시도가 찍은 값일 때만). */
export async function releaseRefundLock(id: string, lockedAt: Date): Promise<void> {
  await withSelfHeal('releaseRefundLock', () =>
    prisma.yearReport.updateMany({
      where: { id, status: 'failed', refundedAt: lockedAt },
      data: { refundedAt: null },
    })
  )
}

/** 생성 중으로 남은 지 오래된 시도(함수가 중간에 죽어 콜백이 안 돈 경우) — 정리 대상. */
export async function findStaleGenerating(
  olderThan: Date,
  opts: { userId?: string; limit?: number } = {}
): Promise<YearReportRecord[]> {
  const rows = await withSelfHeal('findStale', () =>
    prisma.yearReport.findMany({
      where: {
        status: { in: ['pending', 'generating'] },
        createdAt: { lt: olderThan },
        ...(opts.userId ? { userId: opts.userId } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: opts.limit ?? 20,
      select: SELECT,
    })
  )
  return rows.map(toRecord)
}

/** 차감됐는데 환불 표지 없이 failed 로 남은 시도(환불이 던진 경우) — 환불 재시도 대상. */
export async function findUnrefundedFailed(
  olderThan: Date,
  opts: { userId?: string; limit?: number } = {}
): Promise<YearReportRecord[]> {
  const rows = await withSelfHeal('findUnrefunded', () =>
    prisma.yearReport.findMany({
      where: {
        status: 'failed',
        refundedAt: null,
        chargedCredits: { gt: 0 },
        createdAt: { lt: olderThan },
        ...(opts.userId ? { userId: opts.userId } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: opts.limit ?? 20,
      select: SELECT,
    })
  )
  return rows.map(toRecord)
}

/** 이 사용자의 그 해 리포트(최근 순, 최대 20) — /year-report 목록·/2027 "내 리포트 열기". */
export async function listForOwner(userId: string, year: number): Promise<YearReportRecord[]> {
  const rows = await withSelfHeal('listForOwner', () =>
    prisma.yearReport.findMany({
      where: { userId, year },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: SELECT,
    })
  )
  return rows.map(toRecord)
}

export interface YearReportDayCount {
  /** America/New_York 날짜 'YYYY-MM-DD'. */
  day: string
  created: number
  completed: number
  refunded: number
}

/**
 * 어드민 — ET(America/New_York) 하루별 생성·완성·환불 수. since 이후에 일어난 일만.
 * 생성 = createdAt, 완성 = completedAt, 환불 = refundedAt 이 그 날짜에 든 행.
 */
export async function dailyCountsEt(since: Date): Promise<YearReportDayCount[]> {
  const rows = await withSelfHeal('dailyCounts', () =>
    prisma.$queryRaw<Array<{ day: string; kind: string; n: bigint | number }>>(Prisma.sql`
      SELECT day, kind, COUNT(*) AS n FROM (
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/New_York', 'YYYY-MM-DD') AS day,
               'created' AS kind
          FROM "YearReport" WHERE "createdAt" >= ${since}
        UNION ALL
        SELECT to_char(("completedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/New_York', 'YYYY-MM-DD'),
               'completed'
          FROM "YearReport" WHERE "completedAt" IS NOT NULL AND "completedAt" >= ${since}
        UNION ALL
        SELECT to_char(("refundedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/New_York', 'YYYY-MM-DD'),
               'refunded'
          FROM "YearReport" WHERE "refundedAt" IS NOT NULL AND "refundedAt" >= ${since}
      ) t
      GROUP BY day, kind
      ORDER BY day DESC
    `)
  )
  const byDay = new Map<string, YearReportDayCount>()
  for (const r of rows) {
    const cur = byDay.get(r.day) ?? { day: r.day, created: 0, completed: 0, refunded: 0 }
    const n = Number(r.n)
    if (r.kind === 'created') cur.created = n
    else if (r.kind === 'completed') cur.completed = n
    else if (r.kind === 'refunded') cur.refunded = n
    byDay.set(r.day, cur)
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? 1 : -1))
}
