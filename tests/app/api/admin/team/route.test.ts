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
