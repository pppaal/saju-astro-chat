/**
 * 하루 한 번의 점검이 Redis 가 멈췄을 때도 돈 알림을 울리는지. Redis 를 쓰는 모듈은 모두 진짜이고
 * (횟수 제한·캐시·알림·실행 표시), 바깥의 Redis·표·Stripe·폰만 가짜다. Redis 함수를 가짜로 바꾼
 * 시험에서는 "영영 답하지 않는다"가 보이지 않는다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const redis = vi.hoisted(() => ({ answer: (): Promise<unknown> => new Promise(() => {}) }))
const mocks = vi.hoisted(() => ({
  stripe: {
    checkout: { sessions: { list: vi.fn() } },
    disputes: { list: vi.fn() },
    prices: { retrieve: vi.fn() },
    paymentMethodConfigurations: { list: vi.fn() },
  },
  send: vi.fn(),
  note: vi.fn(),
  spent: vi.fn(),
}))

vi.mock('@upstash/redis', () => {
  /** 무엇을 부르든, 몇 번을 이어 부르든 같은 답. */
  const any: unknown = new Proxy(function () {}, {
    get: (_target, name) => (name === 'then' ? undefined : any),
    apply: () => Object.assign(redis.answer(), { exec: () => redis.answer() }),
  })
  return {
    Redis: class {
      constructor() {
        return any as object
      }
    },
  }
})
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/stripe/client', () => ({ getStripeOrNull: () => mocks.stripe }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: mocks.send }))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $queryRaw: vi.fn(async () => []),
    user: { findMany: vi.fn(async () => []) },
    bonusCreditPurchase: { findMany: vi.fn(async () => []), groupBy: vi.fn(async () => []) },
    creditTransaction: { findMany: mocks.spent, groupBy: mocks.spent },
    adminAuditLog: { findMany: vi.fn(async () => []), create: mocks.note },
    stripeEventLog: { findMany: vi.fn(async () => []) },
    pushSubscription: { findMany: vi.fn(async () => [{ id: 'phone' }]) },
  },
}))

import { GET } from '@/app/api/cron/anomaly-check/route'
// 시계를 가짜로 돌리기 전에 읽어 둔다 — 안에서 늦게 가져오는 파일들이다.
import '@/lib/push/sender'
import '@/lib/auth/admin'

const NOW = new Date('2027-01-04T06:00:00.000Z') // 한국 15:00
const seconds = (minutesAgo: number) => NOW.getTime() / 1000 - minutesAgo * 60

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', 'test-cron-secret')
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.test')
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'made-up')
  vi.useFakeTimers({ now: NOW })
  mocks.note.mockReset().mockResolvedValue({})
  mocks.stripe.disputes.list.mockResolvedValue({ data: [], has_more: false })
  mocks.stripe.paymentMethodConfigurations.list.mockResolvedValue({ data: [] })
  mocks.stripe.checkout.sessions.list.mockResolvedValue({
    data: [
      {
        id: 'cs_made_up',
        created: seconds(90),
        payment_status: 'paid',
        metadata: { type: 'credit_pack', creditPack: 'mini', userId: 'anna' },
        payment_intent: { id: 'pi_made_up', latest_charge: null },
      },
    ],
    has_more: false,
  })
  // 네 회원이 크레딧을 기준보다 많이 썼다: 예전에는 한 명마다 Redis 를 차례로 기다렸다.
  mocks.spent.mockImplementation(async ({ by, where }) => {
    const users = ['a', 'b', 'c', 'd'].map((id) => `member-${id}`)
    if (by) return users.map((userId) => ({ userId, _sum: { amount: -5_000 } }))
    if (where.type !== 'CONSUME') return []
    return users.map((userId) => ({ userId, createdAt: new Date(), amount: -5_000 }))
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

async function run() {
  const rang: { kind: string; afterMs: number }[] = []
  mocks.send.mockReset().mockImplementation(async (_targets, build) => {
    const kind = /^admin-(\w+)-/.exec(build({}).tag)?.[1] ?? '?'
    rang.push({ kind, afterMs: Date.now() - NOW.getTime() })
    return { total: 1, sent: 1, pruned: 0, failed: 0 }
  })
  let overAfterMs = Infinity
  const answer = GET(
    new Request('http://localhost/api/cron/anomaly-check', {
      headers: { authorization: 'Bearer test-cron-secret' },
    })
  ).then((res) => {
    overAfterMs = Date.now() - NOW.getTime()
    return res
  })
  await vi.advanceTimersByTimeAsync(60_000)
  return { rang, overAfterMs, answer }
}

describe('the daily check while Redis is away', () => {
  it.each([
    ['never answers', () => new Promise(() => {})],
    ['refuses', () => Promise.reject(new Error('ECONNREFUSED'))],
  ])('Redis %s: the payment without credits rings, and the job ends in time', async (_n, state) => {
    redis.answer = state
    const { rang, overAfterMs, answer } = await run()
    // cannot_pay 도 맞다: 시험 환경에는 팩의 가격 설정이 없다.
    expect(rang.map(({ kind }) => kind)).toEqual(['cannot_pay', 'paid_no_credit', 'credit_use'])
    expect(rang[1].afterMs).toBeLessThan(20_000)
    expect(overAfterMs).toBeLessThan(54_000)
    expect((await answer).status).toBe(200)
    expect(mocks.note.mock.calls.map(([{ data }]) => [data.targetId, data.success])).toEqual([
      ['cannot_pay', true],
      ['paid_no_credit', true],
      ['credit_use', true],
    ])
  })
})
