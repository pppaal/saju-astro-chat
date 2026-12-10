// 이메일 코드 저장소 — EmailLoginCode 테이블(발급·확인·소각).
//
// 경쟁 안전성(서버리스 여러 인스턴스가 동시에 같은 코드를 확인해도):
//   1) 시도 예약: 비교 *전에* updateMany(attempts < 5 AND 미사용 AND 미만료) 로 attempts +1.
//      Postgres 행 잠금으로 직렬화되므로 동시 요청이 몇 개든 최대 5번만 비교된다
//      (비교 후 +1 이면 동시 요청 1000개가 전부 attempts=0 을 읽고 비교해 버린다).
//   2) 사용 처리: updateMany(consumedAt IS NULL) → count === 1 인 요청 하나만 성공(1회용).
// 테이블이 아직 없으면(phantom-apply) 라이브 커넥션으로 만들고 한 번 재시도한다.

import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { CODE_TTL_MS, MAX_ATTEMPTS } from './config'
import { codeMatches } from './crypto'

/** 마이그레이션 20261210143000_email_login_code 와 같은 DDL(전부 IF NOT EXISTS, 멱등). */
export const EMAIL_LOGIN_CODE_DDL: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "EmailLoginCode" (
     "id" TEXT NOT NULL,
     "emailHash" TEXT NOT NULL,
     "codeHash" TEXT NOT NULL,
     "expiresAt" TIMESTAMP(3) NOT NULL,
     "attempts" INTEGER NOT NULL DEFAULT 0,
     "consumedAt" TIMESTAMP(3),
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT "EmailLoginCode_pkey" PRIMARY KEY ("id")
   )`,
  `CREATE INDEX IF NOT EXISTS "EmailLoginCode_emailHash_idx" ON "EmailLoginCode"("emailHash")`,
  `CREATE INDEX IF NOT EXISTS "EmailLoginCode_expiresAt_idx" ON "EmailLoginCode"("expiresAt")`,
]

/** 오래된(만료 후 하루 지난) 행은 발급 때 같이 지운다 — 테이블이 계속 자라지 않게. */
const PRUNE_AFTER_MS = 24 * 60 * 60 * 1000

/** "table does not exist" (Prisma P2021 / Postgres 42P01) 인가. */
export function isMissingTableError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code
  if (code === 'P2021' || code === '42P01') return true
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /relation .*EmailLoginCode.* does not exist|table .*EmailLoginCode.* does not exist/i.test(
    msg
  )
}

async function ensureEmailLoginCodeTable(): Promise<boolean> {
  try {
    for (const stmt of EMAIL_LOGIN_CODE_DDL) {
      await prisma.$executeRawUnsafe(stmt)
    }
    return true
  } catch (err) {
    logger.error('[email-code] EmailLoginCode self-heal failed', { err })
    return false
  }
}

async function withTableSelfHeal<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    if (!isMissingTableError(err)) throw err
    const healed = await ensureEmailLoginCodeTable()
    logger.warn(
      `[email-code] EmailLoginCode table missing — self-heal ${healed ? 'created table' : 'failed'}`
    )
    if (!healed) throw err
    return fn()
  }
}

/**
 * 새 코드 저장. 같은 이메일의 이전 코드(미사용 포함)는 지운다 → 항상 최신 코드 하나만 유효.
 */
export async function issueLoginCode(params: {
  emailHash: string
  codeHash: string
  now?: Date
}): Promise<void> {
  const now = params.now ?? new Date()
  const expiresAt = new Date(now.getTime() + CODE_TTL_MS)
  const pruneBefore = new Date(now.getTime() - PRUNE_AFTER_MS)
  await withTableSelfHeal(() =>
    prisma.$transaction([
      prisma.emailLoginCode.deleteMany({
        where: { OR: [{ emailHash: params.emailHash }, { expiresAt: { lt: pruneBefore } }] },
      }),
      prisma.emailLoginCode.create({
        data: { emailHash: params.emailHash, codeHash: params.codeHash, expiresAt },
      }),
    ])
  )
}

/**
 * - 'ok'      : 코드 일치 + 이번 요청이 사용 처리(1회용)
 * - 'invalid' : 코드 없음/만료/불일치/이미 사용됨
 * - 'locked'  : 시도 5회 소진 — 새 코드를 받아야 함
 */
export type VerifyOutcome = 'ok' | 'invalid' | 'locked'

export async function verifyAndConsumeLoginCode(params: {
  email: string
  emailHash: string
  code: string
  secret: string
  now?: Date
}): Promise<VerifyOutcome> {
  const now = params.now ?? new Date()
  const row = await withTableSelfHeal(() =>
    prisma.emailLoginCode.findFirst({
      where: { emailHash: params.emailHash, consumedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, codeHash: true, attempts: true },
    })
  )
  if (!row) return 'invalid'
  if (row.attempts >= MAX_ATTEMPTS) return 'locked'

  // 1) 시도 예약 — 비교 전에 원자적으로 +1. 5회를 넘는 동시 시도는 여기서 걸러진다.
  const reserved = await prisma.emailLoginCode.updateMany({
    where: {
      id: row.id,
      consumedAt: null,
      attempts: { lt: MAX_ATTEMPTS },
      expiresAt: { gt: now },
    },
    data: { attempts: { increment: 1 } },
  })
  if (reserved.count !== 1) return 'invalid'

  // 2) 상수 시간 비교.
  if (!codeMatches(params.email, params.code, row.codeHash, params.secret)) {
    return row.attempts + 1 >= MAX_ATTEMPTS ? 'locked' : 'invalid'
  }

  // 3) 1회용 사용 처리 — 동시에 맞힌 요청이 둘이어도 하나만 count === 1.
  const consumed = await prisma.emailLoginCode.updateMany({
    where: { id: row.id, consumedAt: null },
    data: { consumedAt: now },
  })
  return consumed.count === 1 ? 'ok' : 'invalid'
}
