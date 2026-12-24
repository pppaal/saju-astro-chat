/**
 * GET /api/admin/team — 관리자만, 못 읽은 숫자는 null, 아직 확인하지 않는 것은 그렇다고 답한다.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: Date.now() + 60000,
    limit: 30,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/db/prisma', () => ({
  prisma: { $queryRaw: vi.fn(), user: { count: vi.fn() } },
}))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { GET } from '@/app/api/admin/team/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'
import { isAdminUser } from '@/lib/auth/admin'
import { logger } from '@/lib/logger'
import { TEAM_CHECKS } from '@/lib/team/state'

const session = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const get = () => GET(new NextRequest('http://localhost:3000/api/admin/team'))

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  // 한국은 1월 10일 새벽
  vi.setSystemTime(new Date('2027-01-09T16:30:00Z'))
  vi.mocked(getServerSession).mockResolvedValue(session as never)
  vi.mocked(isAdminUser).mockResolvedValue(true)
  vi.mocked(prisma.$queryRaw).mockResolvedValue([{ yesterday: 30n, last7: 60n, last28: 90n }])
  vi.mocked(prisma.user.count).mockResolvedValue(2)
})
afterEach(() => vi.useRealTimers())

describe('GET /api/admin/team', () => {
  it('answers nobody but an admin, and reads nothing for others', async () => {
    vi.mocked(getServerSession).mockResolvedValue(null)
    expect((await get()).status).toBe(401)
    vi.mocked(getServerSession).mockResolvedValue(session as never)
    vi.mocked(isAdminUser).mockResolvedValue(false)
    expect((await get()).status).toBe(403)
    expect(prisma.$queryRaw).not.toHaveBeenCalled()
    expect(prisma.user.count).not.toHaveBeenCalled()
  })

  it('gives the five numbers and a state that names what nobody checked', async () => {
    const res = await get()
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.day).toBe('2027-01-09')
    expect(data.numbers).toEqual({
      visitors: { yesterday: 30, last7: 60, last28: 90 },
      results: { yesterday: 30, last7: 60, last28: 90 },
      signups: { yesterday: 2, last7: 2, last28: 2 },
      checkouts: { yesterday: 30, last7: 60, last28: 90 },
      buyers: { yesterday: 30, last7: 60, last28: 90 },
    })
    expect(data.state).toEqual({
      state: 'working',
      reasons: [],
      notChecked: [...TEAM_CHECKS],
      unsure: [],
      quiet: null,
    })
  })

  it('says since when it counts this way, and calls no fault for a day before that', async () => {
    const day = (yesterday: bigint) => [{ yesterday, last7: 99n, last28: 99n }]
    const answer = (since: Date | null) =>
      vi.mocked(prisma.$queryRaw).mockImplementation((async (sql: { text: string }) => {
        if (sql.text.includes('MIN(')) return [{ since }]
        return sql.text.includes('UNION ALL') ? day(0n) : day(30n)
      }) as never)

    // 그저께 낮에 세기 시작했다 — 어제는 하루를 다 셌다.
    answer(new Date('2027-01-08T03:00:00Z'))
    let { data } = await (await get()).json()
    expect(data.counting).toEqual({ since: '2027-01-08', days: 3 })
    expect(data.state).toMatchObject({ state: 'broken', reasons: ['no_result_all_day'] })

    // 어제 낮에 시작했거나, 아직 시작한 날을 모른다.
    for (const since of [new Date('2027-01-09T03:00:00Z'), null]) {
      answer(since)
      ;({ data } = await (await get()).json())
      expect(data.state).toMatchObject({ state: 'working', quiet: 'new_counts' })
    }
    expect(data.counting).toBeNull()
  })

  it('the first day could not be read: the five numbers still come', async () => {
    vi.mocked(prisma.$queryRaw).mockImplementation((async (sql: { text: string }) => {
      if (sql.text.includes('MIN(')) throw new Error('gone')
      return [{ yesterday: 30n, last7: 60n, last28: 90n }]
    }) as never)
    const { data } = await (await get()).json()
    expect(data.counting).toBeNull()
    expect(data.numbers.results).toEqual({ yesterday: 30, last7: 60, last28: 90 })
    expect(data.state.state).toBe('working')
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('a database that is away is asked once, not five times', async () => {
    const away = new Error('Connection terminated due to connection timeout')
    vi.mocked(prisma.$queryRaw).mockRejectedValue(away)
    const { data } = await (await get()).json()
    expect(Object.values(data.numbers)).toEqual([null, null, null, null, null])
    expect(data.state.state).toBe('cannot_see')
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1)
    expect(prisma.user.count).not.toHaveBeenCalled()
  })

  it('a database that does not answer: every number unread, "cannot see", no zero', async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error('secret-host.example refused'))
    vi.mocked(prisma.user.count).mockRejectedValue(new Error('secret-host.example refused'))
    const res = await get()
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(Object.values(data.numbers)).toEqual([null, null, null, null, null])
    expect(data.state.state).toBe('cannot_see')
    expect(JSON.stringify(data)).not.toContain('secret-host')
    expect(logger.error).toHaveBeenCalledTimes(5)
  })
})
