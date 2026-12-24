/**
 * AI 팀의 다섯 숫자 — 어느 기간을 어디서 세는지, 못 읽은 숫자는 0 이 아닌지. DB 는 가짜다.
 * (로봇·우리 기기를 빼는 일은 기록할 때 끝난다: tests/app/api/track/whoIsCounted.routes.test.ts,
 * tests/app/api/tarotDaily.counted.test.ts.)
 */
import { describe, expect, it, vi } from 'vitest'
import type { Prisma } from '@prisma/client'
import { DAY_MS, kstStartOfDay, kstWindowStart } from '@/lib/admin/businessDay'
import { realUserWhere } from '@/lib/admin/realUser'
import { DAILY_CARD_EVENT, RESULT_VIEW_VIRTUAL_PATHS } from '@/lib/analytics/resultView'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import {
  countedSince,
  countingFrom,
  loadTeamNumbers,
  TEAM_NUMBERS,
  teamWindows,
  type TeamDb,
} from '@/lib/team/numbers'

// 한국은 1월 10일 새벽 — 세계시로는 아직 9일이다.
const NOW = new Date('2027-01-09T16:30:00Z')

/** 어느 숫자를 묻는지 SQL 로 알아보는 가짜 DB. */
function fakeDb(answer: (which: string, sql: Prisma.Sql) => unknown = () => [zero]) {
  const asked: Record<string, Prisma.Sql> = {}
  const count = vi.fn(async (_args: { where: Prisma.UserWhereInput }) => 0)
  const db = {
    $queryRaw: async (sql: Prisma.Sql) => {
      const which = sql.text.includes('MIN(')
        ? 'since'
        : sql.text.includes('BonusCreditPurchase')
          ? 'buyers'
          : sql.text.includes('UNION ALL')
            ? 'results'
            : sql.text.includes('PageView')
              ? 'visitors'
              : 'checkouts'
      asked[which] = sql
      return answer(which, sql)
    },
    user: { count },
  } as TeamDb
  return { db, asked, count }
}
const zero = { yesterday: 0n, last7: 0n, last28: 0n }

describe('teamWindows', () => {
  it('uses the day of the other admin screens: Korean calendar days, today included', () => {
    const w = teamWindows(NOW)
    expect(w.today).toEqual(kstStartOfDay(NOW))
    expect(w.today.toISOString()).toBe('2027-01-09T15:00:00.000Z')
    expect(w.yesterday.toISOString()).toBe('2027-01-08T15:00:00.000Z')
    expect(w.last7).toEqual(kstWindowStart(7, NOW))
    expect(w.last28).toEqual(kstWindowStart(28, NOW))
    expect(w.today.getTime() - w.last28.getTime()).toBe(27 * DAY_MS)
  })
})

describe('loadTeamNumbers', () => {
  it('reads all five, each from its own source, as plain numbers', async () => {
    const { db, count } = fakeDb((which) => {
      const n = { visitors: 30, results: 12, checkouts: 3, buyers: 1 }[which] ?? 0
      return [{ yesterday: BigInt(n), last7: BigInt(n * 2), last28: BigInt(n * 3) }]
    })
    count.mockResolvedValueOnce(2).mockResolvedValueOnce(4).mockResolvedValueOnce(6)
    expect(await loadTeamNumbers(db, NOW)).toEqual({
      visitors: { yesterday: 30, last7: 60, last28: 90 },
      results: { yesterday: 12, last7: 24, last28: 36 },
      signups: { yesterday: 2, last7: 4, last28: 6 },
      checkouts: { yesterday: 3, last7: 6, last28: 9 },
      buyers: { yesterday: 1, last7: 2, last28: 3 },
    })
  })

  it('zero visitors: five zeros, nothing unread', async () => {
    const numbers = await loadTeamNumbers(fakeDb().db, NOW)
    for (const which of TEAM_NUMBERS) {
      expect(numbers[which]).toEqual({ yesterday: 0, last7: 0, last28: 0 })
    }
  })

  it('a source that fails is "not read", never 0, and the others still come', async () => {
    const { db, count } = fakeDb((which) => {
      if (which === 'results') throw Object.assign(new Error('gone'), { code: '42P01' })
      if (which === 'buyers') return [] // 답이 비어 있어도 0 이 아니다
      return [{ yesterday: 1n, last7: 1n, last28: 1n }]
    })
    count.mockRejectedValue(new Error('db down'))
    const failed = vi.fn()
    const numbers = await loadTeamNumbers(db, NOW, failed)
    expect(numbers.results).toBeNull()
    expect(numbers.buyers).toBeNull()
    expect(numbers.signups).toBeNull()
    expect(numbers.visitors).toEqual({ yesterday: 1, last7: 1, last28: 1 })
    expect(numbers.checkouts).toEqual({ yesterday: 1, last7: 1, last28: 1 })
    expect(failed.mock.calls.map((c) => c[0])).toEqual(['results', 'signups', 'buyers'])
  })

  it('stops asking when the database itself is away, the rest is "not read" too', async () => {
    const { db, asked, count } = fakeDb((which) => {
      if (which === 'results') throw new Error('Connection terminated due to connection timeout')
      return [{ yesterday: 1n, last7: 1n, last28: 1n }]
    })
    const failed = vi.fn(() => true)
    const numbers = await loadTeamNumbers(db, NOW, failed)
    expect(numbers.visitors).toEqual({ yesterday: 1, last7: 1, last28: 1 })
    for (const which of ['results', 'signups', 'checkouts', 'buyers'] as const) {
      expect(numbers[which]).toBeNull()
    }
    expect(Object.keys(asked)).toEqual(['visitors', 'results'])
    expect(count).not.toHaveBeenCalled()
    expect(failed).toHaveBeenCalledTimes(1)
  })

  it('one person counts once: every list is counted by different people', async () => {
    const { db, asked } = fakeDb()
    await loadTeamNumbers(db, NOW)
    for (const sql of Object.values(asked)) {
      expect(sql.text.match(/COUNT\(/g)).toHaveLength(3)
      expect(sql.text.match(/COUNT\(DISTINCT "who"\)/g)).toHaveLength(3)
      const w = teamWindows(NOW)
      expect(sql.values).toEqual(expect.arrayContaining([w.yesterday, w.today, w.last7, w.last28]))
    }
  })

  it('free results: every counted result page, the zodiac pages, the couple check and the daily card', async () => {
    const { db, asked } = fakeDb()
    await loadTeamNumbers(db, NOW)
    expect(asked.results.values).toEqual(
      expect.arrayContaining([
        ...RESULT_VIEW_VIRTUAL_PATHS,
        '/fortune',
        ...ZODIAC_ANIMALS.map((a) => `/fortune/${a.slug}`),
        'compat_free.report_viewed',
        'calendar.shown',
        'year.preview_view',
        DAILY_CARD_EVENT,
      ])
    )
    // 없는 띠 주소(404)는 결과가 아니다 — 주소는 하나씩 적힌 것만 센다.
    expect(asked.results.text).not.toContain('LIKE')
    expect(asked.checkouts.values).toContain('checkout_started')
  })

  it('members: only accounts somebody can sign in to, in the same three times', async () => {
    const { db, count } = fakeDb()
    await loadTeamNumbers(db, NOW)
    const w = teamWindows(NOW)
    expect(count.mock.calls.map(([args]) => args.where)).toEqual([
      { AND: [realUserWhere, { createdAt: { gte: w.yesterday, lt: w.today } }] },
      { AND: [realUserWhere, { createdAt: { gte: w.last7 } }] },
      { AND: [realUserWhere, { createdAt: { gte: w.last28 } }] },
    ])
  })
})

describe('since when the numbers are right', () => {
  it('the first of the results that were missed before; nothing yet is null', async () => {
    const first = new Date('2026-12-26T03:00:00Z')
    const { db, asked } = fakeDb(() => [{ since: first }])
    expect(await countedSince(db)).toEqual(first)
    expect(asked.since.values).toEqual([
      '/integrated-report/result',
      '/destiny/result',
      DAILY_CARD_EVENT,
    ])
    expect(await countedSince(fakeDb(() => [{ since: null }]).db)).toBeNull()
  })

  it('counts Korean days, the first day is day one and is not a whole day', () => {
    const at = (since: string) => countingFrom(new Date(since), NOW)
    // 오늘은 한국 1월 10일.
    expect(at('2027-01-09T15:00:00Z')).toEqual({ since: '2027-01-10', days: 1 })
    expect(at('2027-01-09T14:59:59Z')).toEqual({ since: '2027-01-09', days: 2 })
    expect(at('2027-01-08T14:59:59Z')).toEqual({ since: '2027-01-08', days: 3 })
    expect(countingFrom(null, NOW)).toBeNull()
  })
})
