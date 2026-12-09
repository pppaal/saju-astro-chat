/**
 * /api/cron/winback-push — 휴면 유저 윈백 푸시.
 *
 * VAPID 미설정이면 503 으로 끝나고 쿨다운 마커를 쓰지 않는지(예전엔 200 성공 +
 * 마커 기록이라 설정 공백 하루가 윈백을 3주 막음), 정상 발송 시엔 대상 유저에게만
 * 마커를 쓰는지 확인한다. 발송 자체(sendPushToTargets)는 목.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    pushSubscription: { findMany: vi.fn() },
    creditTransaction: { groupBy: vi.fn() },
  },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGetMany: vi.fn(async (keys: string[]) => keys.map(() => null)),
  cacheSet: vi.fn(async () => true),
}))
vi.mock('@/lib/push/webPush', () => ({ getWebPush: vi.fn() }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: vi.fn() }))

import { GET } from '@/app/api/cron/winback-push/route'
import { prisma } from '@/lib/db/prisma'
import { cacheSet } from '@/lib/cache/redis-cache'
import { getWebPush } from '@/lib/push/webPush'
import { sendPushToTargets } from '@/lib/push/sender'

const SECRET = 'cron-secret-for-test'

function makeRequest() {
  return new NextRequest('http://localhost:3000/api/cron/winback-push', {
    method: 'GET',
    headers: { authorization: `Bearer ${SECRET}` },
  })
}

function setupDormantUser() {
  vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([
    {
      id: 'sub-1',
      endpoint: 'https://push.example.test/sub-1',
      p256dh: 'p',
      auth: 'a',
      failCount: 0,
      locale: 'en',
      userId: 'user07',
    },
  ] as any)
  vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
    { userId: 'user07', _max: { createdAt: new Date('2020-01-01T00:00:00Z') } },
  ] as any)
}

describe('/api/cron/winback-push', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CRON_SECRET = SECRET
  })
  afterEach(() => {
    delete process.env.CRON_SECRET
  })

  it('answers 503 and writes no cooldown markers when push is not configured', async () => {
    vi.mocked(getWebPush).mockReturnValue(null)
    setupDormantUser()
    const res = await GET(makeRequest())
    expect(res.status).toBe(503)
    expect(sendPushToTargets).not.toHaveBeenCalled()
    expect(cacheSet).not.toHaveBeenCalled()
    expect(prisma.pushSubscription.findMany).not.toHaveBeenCalled()
  })

  it('answers 503 without markers if the sender reports notConfigured', async () => {
    vi.mocked(getWebPush).mockReturnValue({} as any)
    setupDormantUser()
    vi.mocked(sendPushToTargets).mockResolvedValue({
      total: 1,
      sent: 0,
      pruned: 0,
      failed: 0,
      notConfigured: true,
    })
    const res = await GET(makeRequest())
    expect(res.status).toBe(503)
    expect(cacheSet).not.toHaveBeenCalled()
  })

  it('sends to dormant users and marks them for the cooldown', async () => {
    vi.mocked(getWebPush).mockReturnValue({} as any)
    setupDormantUser()
    vi.mocked(sendPushToTargets).mockResolvedValue({ total: 1, sent: 1, pruned: 0, failed: 0 })
    const res = await GET(makeRequest())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ success: true, sent: 1, dormant: 1 })
    expect(cacheSet).toHaveBeenCalledTimes(1)
    expect(vi.mocked(cacheSet).mock.calls[0][0]).toBe('winback:sent:user07')
  })

  it('rejects a request without the cron secret', async () => {
    const res = await GET(
      new NextRequest('http://localhost:3000/api/cron/winback-push', { method: 'GET' })
    )
    expect(res.status).toBe(401)
  })
})
