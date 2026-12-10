/**
 * 이메일 코드 저장소 — 발급/확인/시도 소각/1회용/만료/self-heal.
 *
 * Postgres 의 행 단위 원자성은 인메모리 가짜 prisma 로 흉내 낸다: updateMany 한 번은
 * 중간에 다른 요청이 끼어들 수 없는 동기 블록(= UPDATE … WHERE … 한 문장)이고, 요청 사이의
 * await 지점에서만 섞인다. 그래서 Promise.all 로 동시 요청을 돌리면 서버리스 여러 인스턴스가
 * 동시에 같은 코드를 확인하는 상황과 같은 순서 섞임이 생긴다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

type Row = {
  id: string
  emailHash: string
  codeHash: string
  expiresAt: Date
  attempts: number
  consumedAt: Date | null
  createdAt: Date
}

const db = vi.hoisted(() => ({ rows: [] as Row[], seq: 0, missingTableOnce: false }))

function matches(row: Row, where: Record<string, any>): boolean {
  if (where.OR) return (where.OR as Record<string, any>[]).some((w) => matches(row, w))
  if (where.id !== undefined && row.id !== where.id) return false
  if (where.emailHash !== undefined && row.emailHash !== where.emailHash) return false
  if ('consumedAt' in where && where.consumedAt === null && row.consumedAt !== null) return false
  if (where.expiresAt?.gt && !(row.expiresAt > where.expiresAt.gt)) return false
  if (where.expiresAt?.lt && !(row.expiresAt < where.expiresAt.lt)) return false
  if (where.attempts?.lt !== undefined && !(row.attempts < where.attempts.lt)) return false
  return true
}

function missingTable() {
  if (db.missingTableOnce) {
    db.missingTableOnce = false
    throw Object.assign(new Error('The table `public.EmailLoginCode` does not exist'), {
      code: 'P2021',
    })
  }
}

vi.mock('@/lib/db/prisma', () => {
  const emailLoginCode = {
    findFirst: vi.fn(async ({ where }: any) => {
      missingTable()
      const found = db.rows
        .filter((r) => matches(r, where))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]
      return found ? { id: found.id, codeHash: found.codeHash, attempts: found.attempts } : null
    }),
    updateMany: vi.fn(async ({ where, data }: any) => {
      let count = 0
      for (const r of db.rows) {
        if (!matches(r, where)) continue
        if (data.attempts?.increment) r.attempts += data.attempts.increment
        if (data.consumedAt) r.consumedAt = data.consumedAt
        count++
      }
      return { count }
    }),
    deleteMany: vi.fn(async ({ where }: any) => {
      missingTable()
      const before = db.rows.length
      db.rows = db.rows.filter((r) => !matches(r, where))
      return { count: before - db.rows.length }
    }),
    create: vi.fn(async ({ data }: any) => {
      const row: Row = {
        id: `c${++db.seq}`,
        attempts: 0,
        consumedAt: null,
        createdAt: new Date(Date.now() + db.seq),
        ...data,
      }
      db.rows.push(row)
      return row
    }),
  }
  return {
    prisma: {
      emailLoginCode,
      $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
      $executeRawUnsafe: vi.fn(async () => 0),
    },
  }
})

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { prisma } from '@/lib/db/prisma'
import { hashCode, hashEmail } from '@/lib/auth/emailCode/crypto'
import {
  EMAIL_LOGIN_CODE_DDL,
  issueLoginCode,
  verifyAndConsumeLoginCode,
} from '@/lib/auth/emailCode/store'

const SECRET = 'test-secret-at-least-32-characters-long!!'
const EMAIL = 'jane@example.com'
const EMAIL_HASH = hashEmail(EMAIL, SECRET)
const T0 = new Date('2026-12-10T12:00:00.000Z')

async function issue(code: string, now = T0) {
  await issueLoginCode({ emailHash: EMAIL_HASH, codeHash: hashCode(EMAIL, code, SECRET), now })
}

function verify(code: string, now = new Date(T0.getTime() + 60_000)) {
  return verifyAndConsumeLoginCode({
    email: EMAIL,
    emailHash: EMAIL_HASH,
    code,
    secret: SECRET,
    now,
  })
}

describe('EmailLoginCode store', () => {
  beforeEach(() => {
    db.rows = []
    db.seq = 0
    db.missingTableOnce = false
    vi.clearAllMocks()
  })

  it('stores only hashes, with a 10-minute expiry', async () => {
    await issue('123456')
    expect(db.rows).toHaveLength(1)
    const row = db.rows[0]
    expect(row.emailHash).toBe(EMAIL_HASH)
    expect(row.codeHash).not.toContain('123456')
    expect(JSON.stringify(row)).not.toContain(EMAIL)
    expect(row.expiresAt.getTime() - T0.getTime()).toBe(10 * 60 * 1000)
    expect(row.attempts).toBe(0)
  })

  it('accepts the right code once (single use)', async () => {
    await issue('123456')
    await expect(verify('123456')).resolves.toBe('ok')
    await expect(verify('123456')).resolves.toBe('invalid')
  })

  it('counts wrong attempts and burns the code after 5', async () => {
    await issue('123456')
    for (let i = 0; i < 4; i++) await expect(verify('000000')).resolves.toBe('invalid')
    await expect(verify('000000')).resolves.toBe('locked')
    expect(db.rows[0].attempts).toBe(5)
    // 소각된 뒤에는 맞는 코드도 거절.
    await expect(verify('123456')).resolves.toBe('locked')
    expect(db.rows[0].consumedAt).toBeNull()
  })

  it('still accepts the right code as the 5th attempt', async () => {
    await issue('123456')
    for (let i = 0; i < 4; i++) await verify('000000')
    await expect(verify('123456')).resolves.toBe('ok')
  })

  it('reserves attempts atomically: 20 parallel wrong guesses compare at most 5 times', async () => {
    await issue('123456')
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => verify(String(100000 + i)))
    )
    expect(db.rows[0].attempts).toBe(5)
    expect(results.filter((r) => r === 'ok')).toHaveLength(0)
    // 예약에 실패한 15개는 비교조차 못 했다.
    expect(vi.mocked(prisma.emailLoginCode.updateMany)).toHaveBeenCalledTimes(20)
  })

  it('a correct code raced by two requests signs in exactly one', async () => {
    await issue('123456')
    const results = await Promise.all([verify('123456'), verify('123456'), verify('123456')])
    expect(results.filter((r) => r === 'ok')).toHaveLength(1)
    expect(results.filter((r) => r !== 'ok').every((r) => r === 'invalid')).toBe(true)
  })

  it('rejects an expired code', async () => {
    await issue('123456')
    const afterExpiry = new Date(T0.getTime() + 10 * 60 * 1000 + 1)
    await expect(verify('123456', afterExpiry)).resolves.toBe('invalid')
  })

  it('a new code invalidates the previous one', async () => {
    await issue('111111')
    await issue('222222', new Date(T0.getTime() + 31_000))
    expect(db.rows).toHaveLength(1)
    await expect(verify('111111')).resolves.toBe('invalid')
    await expect(verify('222222')).resolves.toBe('ok')
  })

  it('a fresh code resets the attempt budget (old burned row is deleted)', async () => {
    await issue('123456')
    for (let i = 0; i < 5; i++) await verify('000000')
    await issue('654321', new Date(T0.getTime() + 31_000))
    await expect(verify('654321')).resolves.toBe('ok')
  })

  it('returns invalid when no code was ever issued', async () => {
    await expect(verify('123456')).resolves.toBe('invalid')
  })

  it('prunes rows that expired more than a day ago when issuing', async () => {
    db.rows.push({
      id: 'old',
      emailHash: 'someone-else',
      codeHash: 'x',
      expiresAt: new Date(T0.getTime() - 25 * 60 * 60 * 1000),
      attempts: 0,
      consumedAt: null,
      createdAt: new Date(T0.getTime() - 26 * 60 * 60 * 1000),
    })
    await issue('123456')
    expect(db.rows.map((r) => r.id)).not.toContain('old')
  })

  it('self-heals a missing table (phantom-applied migration) and retries once', async () => {
    db.missingTableOnce = true
    await issue('123456')
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledTimes(EMAIL_LOGIN_CODE_DDL.length)
    expect(db.rows).toHaveLength(1)
  })
})
