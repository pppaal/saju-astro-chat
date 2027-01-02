/**
 * /api/cron/anomaly-check — 초과를 관리자 폰 알림으로만 알리는지(종류만, 누구·얼마 없이),
 * 로그에 누구·얼마가 없는지, 하루 한 번 실행으로도 놓치거나 두 번 세지 않는지.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn().mockResolvedValue({ allowed: true }) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(true),
}))
vi.mock('@/lib/admin/adminAlert', () => ({
  raiseAdminAlert: vi.fn().mockResolvedValue('sent'),
  deliverHeldAdminAlerts: vi.fn(async () => ({})),
}))
vi.mock('@/lib/money/look', () => ({ lookAtMoney: vi.fn() }))
vi.mock('@/lib/watch/diary', () => ({ writeRun: vi.fn() }))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    creditTransaction: { groupBy: vi.fn(), findMany: vi.fn() },
    bonusCreditPurchase: { groupBy: vi.fn(), findMany: vi.fn() },
    user: { findUnique: vi.fn() },
  },
}))

import { GET } from '@/app/api/cron/anomaly-check/route'
import { prisma } from '@/lib/db/prisma'
import { logger } from '@/lib/logger'
import { deliverHeldAdminAlerts, raiseAdminAlert } from '@/lib/admin/adminAlert'
import { lookAtMoney } from '@/lib/money/look'
import { writeRun } from '@/lib/watch/diary'

const SECRET = 'test-cron-secret'
const call = () =>
  GET(
    new Request('http://localhost/api/cron/anomaly-check', {
      headers: { authorization: `Bearer ${SECRET}` },
    })
  )

const QUIET = { at: '', kinds: [], readPaidList: true, unread: [], unreadSince: {} }
beforeEach(() => {
  vi.mocked(lookAtMoney).mockReset().mockResolvedValue(QUIET)
  vi.mocked(writeRun).mockReset().mockResolvedValue(undefined)
})

describe('/api/cron/anomaly-check privacy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CRON_SECRET = SECRET
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      email: 'user13@example.test',
      name: 'Test User 13',
    } as any)
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      { userId: 'cuser13abcdef', _sum: { amount: -1150 } },
    ] as any)
    vi.mocked(prisma.bonusCreditPurchase.groupBy).mockResolvedValue([
      { userId: 'cuser41ghijkl', _sum: { amount: 550 } },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockImplementation((async (args: any) =>
      args?.where?.type === 'REVOKE'
        ? []
        : [{ userId: 'cuser13abcdef', createdAt: new Date(), amount: -1150 }]) as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([
      {
        id: 'lot41',
        userId: 'cuser41ghijkl',
        createdAt: new Date(),
        amount: 550,
        source: 'promotion',
      },
    ] as any)
  })
  afterEach(() => {
    delete process.env.CRON_SECRET
    vi.unstubAllGlobals()
  })

  it('raises one phone alert per kind and passes nothing but the kind', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const res = await call()
    expect(res.status).toBe(200)
    // 누구인지·몇 크레딧인지는 넘기지 않는다 — 화면(/admin/anomalies)에서 본다.
    expect(vi.mocked(raiseAdminAlert).mock.calls).toEqual([['credit_use'], ['free_credits']])
    const body = await res.json()
    expect(body).toMatchObject({
      breaches: 2,
      new: 2,
      alerts: { credit_use: 'sent', free_credits: 'sent' },
    })
    expect(JSON.stringify(body)).not.toContain('cuser')
    // 고객 정보는 조회조차 하지 않고, 바깥(예전엔 GitHub)으로 요청을 보내지 않는다.
    expect(prisma.user.findUnique).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('delivers alerts kept at night, also when nothing new was found', async () => {
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
    vi.mocked(deliverHeldAdminAlerts).mockResolvedValueOnce({ credit_use: 'sent' })
    expect(await (await call()).json()).toMatchObject({
      breaches: 0,
      alerts: { credit_use: 'sent' },
    })
    expect(raiseAdminAlert).not.toHaveBeenCalled()
  })

  it('writes only the kind and the limit into the log, never who or how much', async () => {
    await call()
    const breachLogs = vi
      .mocked(logger.warn)
      .mock.calls.filter((c) => String(c[0]).includes('breach'))
    expect(breachLogs.map(([, ctx]) => Object.keys(ctx as object).sort())).toEqual([
      ['kind', 'threshold'],
      ['kind', 'threshold'],
    ])
    expect(breachLogs.map(([, ctx]) => (ctx as { kind: string }).kind).sort()).toEqual([
      'consume',
      'free_grant',
    ])
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toMatch(/cuser|@/)
  })
})

describe('/api/cron/anomaly-check window', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CRON_SECRET = SECRET
    vi.useFakeTimers({ toFake: ['Date'] })
    // 12-10 06:00 UTC 실행
    vi.setSystemTime(new Date('2026-12-10T06:00:00Z'))
    vi.mocked(prisma.bonusCreditPurchase.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
  })
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.CRON_SECRET
  })

  it('catches a burst that straddles the daily 06:00 UTC run (953 + 197 within 24h)', async () => {
    // TU13: 12-09 05:00~05:59 에 953, 12-09 06:00~07:00 에 197 → 어떤 24h 창에서든 1,150.
    // 12-09 06:00 실행은 953, 12-10 06:00 실행(고정 24h)은 197 만 보던 경우.
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      { userId: 'cuser13abcdef', _sum: { amount: -1150 } },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-09T05:10:00Z'), amount: -953 },
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-09T06:30:00Z'), amount: -197 },
    ] as any)
    const body = await (await call()).json()
    expect(body.breaches).toBe(1)
    // lookback = 24h 창 + 24h 실행 간격 + 2h 실행 흔들림 여유
    const where = vi.mocked(prisma.creditTransaction.groupBy).mock.calls[0][0] as any
    expect(where.where.createdAt.gte.toISOString()).toBe('2026-12-08T04:00:00.000Z')
    const breachLog = vi
      .mocked(logger.warn)
      .mock.calls.find((c) => String(c[0]).includes('breach'))?.[1]
    expect(breachLog).toEqual({ kind: 'consume', threshold: 1000 })
    expect(raiseAdminAlert).toHaveBeenCalledWith('credit_use')
  })

  it('does not alert when no 24h window reaches the threshold', async () => {
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      { userId: 'cuser13abcdef', _sum: { amount: -1150 } },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-08T07:00:00Z'), amount: -600 },
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-09T08:00:00Z'), amount: -550 },
    ] as any)
    const body = await (await call()).json()
    expect(body.breaches).toBe(0)
    expect(raiseAdminAlert).not.toHaveBeenCalled()
  })

  it('finishes and keeps the finding when the alert fails', async () => {
    const { cacheSet } = await import('@/lib/cache/redis-cache')
    vi.mocked(raiseAdminAlert).mockResolvedValueOnce('failed')
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      { userId: 'cuser13abcdef', _sum: { amount: -1200 } },
    ] as any)
    vi.mocked(prisma.creditTransaction.findMany).mockResolvedValue([
      { userId: 'cuser13abcdef', createdAt: new Date('2026-12-10T01:00:00Z'), amount: -1200 },
    ] as any)
    const res = await call()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ new: 1, alerts: { credit_use: 'failed' } })
    // 다시 보내는 일은 알림 쪽(미뤄 둠)이 맡는다 — 같은 창을 새 초과로 두 번 세지 않는다.
    expect(cacheSet).toHaveBeenCalledTimes(1)
  })
})

describe('/api/cron/anomaly-check daily runs and dedupe', () => {
  const store = new Map<string, unknown>()
  const consume: { userId: string; createdAt: Date; amount: number }[] = []
  const at = (iso: string, amount: number) =>
    consume.push({ userId: 'cuser13abcdef', createdAt: new Date(iso), amount: -amount })

  beforeEach(async () => {
    vi.clearAllMocks()
    store.clear()
    consume.length = 0
    process.env.CRON_SECRET = SECRET
    vi.useFakeTimers({ toFake: ['Date'] })
    const cache = await import('@/lib/cache/redis-cache')
    vi.mocked(cache.cacheGet).mockImplementation((async (k: string) => store.get(k) ?? null) as any)
    vi.mocked(cache.cacheSet).mockImplementation((async (k: string, v: unknown) => {
      store.set(k, v)
      return true
    }) as any)
    const inWindow = (args: any) => consume.filter((r) => r.createdAt >= args.where.createdAt.gte)
    vi.mocked(prisma.creditTransaction.groupBy).mockImplementation((async (args: any) => {
      const rows = inWindow(args)
      return rows.length
        ? [{ userId: 'cuser13abcdef', _sum: { amount: rows.reduce((s, r) => s + r.amount, 0) } }]
        : []
    }) as any)
    vi.mocked(prisma.creditTransaction.findMany).mockImplementation((async (args: any) =>
      args.where.type === 'REVOKE' ? [] : inWindow(args)) as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
  })
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.CRON_SECRET
  })

  const runAt = async (iso: string) => {
    vi.setSystemTime(new Date(iso))
    return (await call()).json()
  }

  it('alerts again the next day when the user is still over the threshold', async () => {
    at('2026-12-09T04:00:00Z', 600)
    at('2026-12-09T05:00:00Z', 600)
    expect(await runAt('2026-12-09T06:00:00Z')).toMatchObject({ breaches: 1, new: 1 })
    // 다음 날도 기준 이상을 계속 쓴다 → 같은 유저라도 다시 경보(예전 48h TTL 은 막았다)
    at('2026-12-10T02:00:00Z', 700)
    at('2026-12-10T05:00:00Z', 700)
    expect(await runAt('2026-12-10T06:00:00Z')).toMatchObject({ breaches: 1, new: 1 })
    expect(raiseAdminAlert).toHaveBeenCalledTimes(2)
  })

  it('does not alert for yesterday’s burst when nothing new happened', async () => {
    at('2026-12-09T04:00:00Z', 600)
    at('2026-12-09T05:00:00Z', 600)
    expect(await runAt('2026-12-09T06:00:00Z')).toMatchObject({ new: 1 })
    // 실행 흔들림(다음 실행이 1시간 늦음)이어도 같은 폭주를 두 번 올리지 않는다.
    expect(await runAt('2026-12-10T06:59:00Z')).toMatchObject({ new: 0 })
    expect(raiseAdminAlert).toHaveBeenCalledTimes(1)
  })

  it('catches a burst that ends between two late or early runs', async () => {
    // 전날 실행이 06:59 에 돌았고 다음 실행이 06:00 → 실행 사이 23h01m. 그 사이
    // 끝난 폭주는 다음 실행이 본다.
    expect(await runAt('2026-12-09T06:59:00Z')).toMatchObject({ breaches: 0 })
    at('2026-12-09T07:10:00Z', 1200)
    expect(await runAt('2026-12-10T06:00:00Z')).toMatchObject({ breaches: 1, new: 1 })
  })

  it('treats a second run on the same day as a duplicate', async () => {
    at('2026-12-09T05:00:00Z', 1200)
    expect(await runAt('2026-12-09T06:00:00Z')).toMatchObject({ new: 1 })
    expect(await runAt('2026-12-09T06:30:00Z')).toMatchObject({ new: 0, duplicate: 1 })
  })
})

describe('/api/cron/anomaly-check money look and run mark', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CRON_SECRET = SECRET
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.bonusCreditPurchase.findMany).mockResolvedValue([] as any)
  })
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.CRON_SECRET
  })

  it('looks at the money first, then at the credits, and leaves its mark last', async () => {
    const order: string[] = []
    vi.mocked(deliverHeldAdminAlerts).mockImplementationOnce(async () => {
      order.push('credits')
      return {}
    })
    vi.mocked(lookAtMoney).mockImplementationOnce(async () => {
      order.push('money')
      return { ...QUIET, kinds: ['paid_no_credit'], unread: ['members'] }
    })
    vi.mocked(writeRun).mockImplementationOnce(async () => {
      order.push('mark')
    })
    const body = await (await call()).json()
    expect(order).toEqual(['money', 'credits', 'mark'])
    expect(body.money).toEqual({ kinds: ['paid_no_credit'], unread: ['members'] })
    expect(vi.mocked(lookAtMoney).mock.calls[0][1]).toBe(25_000)
    expect(writeRun).toHaveBeenCalledWith('anomaly-check', 'done', 0)
  })

  it('still looks at the money when the credit check fails, and says that it failed', async () => {
    vi.mocked(prisma.creditTransaction.groupBy).mockRejectedValue(new Error('db down'))
    await expect(call()).rejects.toThrow('db down')
    expect(lookAtMoney).toHaveBeenCalledTimes(1)
    expect(writeRun).toHaveBeenCalledWith('anomaly-check', 'failed', undefined)
  })

  it('gives the credit check up inside the minute and says that it failed', async () => {
    vi.useFakeTimers()
    vi.mocked(prisma.creditTransaction.groupBy).mockReturnValue(new Promise(() => {}) as any)
    const answer = call().then(
      () => 'done',
      (err) => err.code
    )
    await vi.advanceTimersByTimeAsync(54_100)
    expect(await answer).toBe('LATE')
    expect(writeRun).toHaveBeenCalledWith('anomaly-check', 'failed', undefined)
  })

  it('does nothing of this for a caller without the secret', async () => {
    const res = await GET(new Request('http://localhost/api/cron/anomaly-check'))
    expect(res.status).toBe(401)
    expect(lookAtMoney).not.toHaveBeenCalled()
    expect(writeRun).not.toHaveBeenCalled()
  })
})
