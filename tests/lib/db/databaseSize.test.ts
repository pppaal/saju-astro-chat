/**
 * readDatabaseSize — 밤마다 적는 데이터베이스 크기와 가장 큰 표 다섯.
 *
 * 계약: ① 전체 크기와 큰 표를 MB 숫자로(BigInt 없음 — JSON 응답에 그대로 싣는다) ② 읽기만, 시간 상한이
 * 있는 한 트랜잭션으로 ③ 못 읽으면 null, 던지지 않는다. 실제 Postgres 에서의 SQL 은 PR 본문의 측정으로
 * 확인했다.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

const h = vi.hoisted(() => ({
  transaction: vi.fn(),
  sql: (parts: TemplateStringsArray) => parts.join('?').replace(/\s+/g, ' ').trim(),
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: { $executeRaw: h.sql, $queryRaw: h.sql, $transaction: h.transaction },
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { readDatabaseSize } from '@/lib/db/databaseSize'
import { logger } from '@/lib/logger'

const MB = 1024 * 1024

beforeEach(() => vi.clearAllMocks())

describe('readDatabaseSize', () => {
  it('gives the whole size and the largest tables in MB, ready for JSON', async () => {
    h.transaction.mockResolvedValue([
      0,
      [
        { table: null, bytes: 228.44 * MB },
        { table: 'CalendarBuildCache', bytes: 219.06 * MB },
        { table: 'auth.audit_log_entries', bytes: 1.5 * MB },
      ],
    ])
    const size = await readDatabaseSize()
    expect(JSON.parse(JSON.stringify(size))).toEqual({
      totalMb: 228.4,
      largestTables: [
        { table: 'CalendarBuildCache', mb: 219.1 },
        { table: 'auth.audit_log_entries', mb: 1.5 },
      ],
    })
  })

  it('only reads, within a time limit, in one transaction', async () => {
    h.transaction.mockResolvedValue([0, [{ table: null, bytes: MB }]])
    await readDatabaseSize()
    const [limit, query, ...rest] = h.transaction.mock.calls[0][0]
    expect(limit).toMatch(/^SET LOCAL statement_timeout = '\ds'$/)
    expect(query).toMatch(/^SELECT /)
    // 서버의 모든 데이터베이스의 합 — 지금 쓰는 하나만이 아니다.
    expect(query).toMatch(/SUM\(pg_database_size\(oid\)\).* FROM pg_database/)
    expect(query).toContain('LIMIT 5')
    expect(query).not.toMatch(/\b(INSERT|UPDATE|DELETE|TRUNCATE|DROP|ALTER|VACUUM)\b/i)
    expect(rest).toEqual([])
  })

  it.each([
    [
      'the database refuses',
      () => h.transaction.mockRejectedValue(new Error('canceling statement')),
    ],
    ['the answer is empty', () => h.transaction.mockResolvedValue([0, []])],
  ])('gives null and a log line when %s, and never throws', async (_label, arrange) => {
    arrange()
    await expect(readDatabaseSize()).resolves.toBeNull()
    expect(logger.error).toHaveBeenCalledTimes(1)
  })
})
