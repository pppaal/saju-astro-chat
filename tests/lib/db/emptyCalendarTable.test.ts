/**
 * emptyCalendarTable — 지금 코드가 읽지 못하는 행이 달력 저장소를 채우면 통째로 비우는 일.
 *
 * 계약: ① 옛 행이 있고, 표가 디스크에서 크고, 그 대부분이 옛 행 · 빈 자리일 때만 ② 이 표 하나만
 * (CASCADE 없이) ③ 잠금 · 실행 시간 상한을 건 한 트랜잭션으로, 읽기 전용인 데이터베이스에서도
 * ④ 실패해도 던지지 않는다.
 * 실제 Postgres 에서의 크기 · 잠금 · 동시 방문은 PR 본문의 측정으로 확인했다.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

const h = vi.hoisted(() => ({ query: vi.fn(), transaction: vi.fn() }))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $queryRawUnsafe: h.query,
    $executeRawUnsafe: (sql: string) => sql,
    $transaction: h.transaction,
  },
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { CALENDAR_ROW_PREFIX } from '@/lib/calendar-engine/blobCodec'
import { emptyCalendarTable } from '@/lib/db/emptyCalendarTable'
import { logger } from '@/lib/logger'

const MB = 1024 * 1024
const table = (oldRows: number, tableMb: number, packedMb: number) =>
  h.query.mockResolvedValue([{ oldRows, tableBytes: tableMb * MB, packedBytes: packedMb * MB }])

beforeEach(() => {
  vi.clearAllMocks()
  h.transaction.mockResolvedValue([0, 0, 0, 0])
})

describe('emptyCalendarTable', () => {
  it('empties only this table, in one transaction with a lock and a time limit', async () => {
    table(300, 219, 1)
    await expect(emptyCalendarTable()).resolves.toBe('emptied')
    expect(h.transaction).toHaveBeenCalledTimes(1)
    expect(h.transaction.mock.calls[0][0]).toEqual([
      'SET TRANSACTION READ WRITE',
      expect.stringMatching(/^SET LOCAL lock_timeout = '\ds'$/),
      expect.stringMatching(/^SET LOCAL statement_timeout = '\ds'$/),
      'TRUNCATE TABLE "CalendarBuildCache"',
    ])
  })

  it.each([
    ['no old row is left (every later night)', 0, 219, 1],
    ['the table is small: deleting the few rows is enough', 5, 12, 0],
    ['most of it is packed rows that people still read', 3, 219, 180],
  ])('does nothing when %s', async (_label, oldRows, tableMb, packedMb) => {
    table(oldRows, tableMb, packedMb)
    await expect(emptyCalendarTable()).resolves.toBe('not needed')
    expect(h.transaction).not.toHaveBeenCalled()
  })

  it('counts every row that the code cannot read any more, an older engine included', async () => {
    table(0, 219, 1)
    await emptyCalendarTable()
    const sql = h.query.mock.calls[0][0]
    expect(sql).toContain(`"monthKey" NOT LIKE '${CALENDAR_ROW_PREFIX}%'`)
    expect(sql).toContain(`"monthKey" LIKE '${CALENDAR_ROW_PREFIX}%'`)
  })

  it('also counts the empty space that deleted rows left on the disk', async () => {
    // 남은 옛 행은 몇 개뿐이어도, 표가 디스크에서 크면 비운다.
    table(2, 120, 4)
    await expect(emptyCalendarTable()).resolves.toBe('emptied')
  })

  it('never throws: a held lock or a failed count is logged and tried again next night', async () => {
    table(300, 219, 1)
    h.transaction.mockRejectedValueOnce(new Error('canceling statement due to lock timeout'))
    await expect(emptyCalendarTable()).resolves.toBe('failed')
    h.query.mockRejectedValueOnce(new Error('pg down'))
    await expect(emptyCalendarTable()).resolves.toBe('failed')
    expect(logger.error).toHaveBeenCalledTimes(2)
  })
})
