/**
 * 돈 지켜보기 — 무엇이 울리고 무엇이 조용한지. 못 읽은 것은 0 이 아니라 "못 읽음"이고, 처음 도는
 * 날에 옛일로 여러 번 울리지 않는다. 푸시와 Stripe 는 가짜, 표와 Redis 는 메모리다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const redis = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  cacheGetManyResult: vi.fn(),
  cacheSet: vi.fn(),
  cacheSetNx: vi.fn(),
}))
const db = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  user: { findMany: vi.fn() },
  bonusCreditPurchase: { findMany: vi.fn() },
  creditTransaction: { findMany: vi.fn() },
  adminAuditLog: { findMany: vi.fn(), create: vi.fn() },
  stripeEventLog: { findMany: vi.fn() },
}))
const mocks = vi.hoisted(() => ({
  stripe: {
    checkout: { sessions: { list: vi.fn() } },
    disputes: { list: vi.fn() },
  } as unknown,
  check: vi.fn(),
  refunds: vi.fn(),
  readCost: vi.fn(),
  targets: vi.fn(),
  send: vi.fn(),
}))
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))

vi.mock('@/lib/logger', () => ({ logger: log }))
vi.mock('@/lib/cache/redis-cache', () => ({ ...redis, cacheGet: vi.fn(), cacheDel: vi.fn() }))
vi.mock('@/lib/db/prisma', () => ({ prisma: db }))
vi.mock('@/lib/stripe/client', () => ({ getStripeOrNull: () => mocks.stripe }))
vi.mock('@/lib/admin/paymentsConfigCheck', async (actual) => ({
  ...(await actual<typeof import('@/lib/admin/paymentsConfigCheck')>()),
  runPaymentsConfigCheck: mocks.check,
}))
vi.mock('@/lib/admin/packRefunds', () => ({ findPackRefunds: mocks.refunds }))
vi.mock('@/lib/llm/costBook', async (actual) => ({
  ...(await actual<typeof import('@/lib/llm/costBook')>()),
  readCost: mocks.readCost,
}))
vi.mock('@/lib/push/adminTargets', () => ({ adminPushTargets: mocks.targets }))
vi.mock('@/lib/push/sender', () => ({ sendPushToTargets: mocks.send }))

import { CREDIT_PACKS } from '@/lib/config/pricing'
import { AI_ACCOUNT_KEY, MONEY_LOOK_KEY, lookAtMoney, readLastLook } from '@/lib/money/look'
import { realUserWhere } from '@/lib/admin/realUser'

const NOW = new Date('2027-01-04T06:00:00.000Z') // 한국 15:00
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const before = (ms: number) => new Date(NOW.getTime() - ms)
const unix = (at: Date) => Math.floor(at.getTime() / 1000)

const stripe = mocks.stripe as {
  checkout: { sessions: { list: ReturnType<typeof vi.fn> } }
  disputes: { list: ReturnType<typeof vi.fn> }
}
const healthy = { mode: 'live', stripeConfigured: true, packs: [{ pack: 'mini', issues: [] }] }
/** 손님 AI 하나가 하루에 쓴 돈. */
const cost = (usd: number) => ({ 'counselor.realtime': { usdMicro: usd * 1_000_000, calls: 1 } })

interface Sale {
  stripePaymentId: string
  createdAt: Date
  userId: string
  amount: number
  expired: boolean
  expiresAt: Date
}
let sales: Sale[]
const sale = (made: Partial<Sale> = {}): Sale => ({
  stripePaymentId: `pi_${sales.length}`,
  createdAt: before(2 * HOUR),
  userId: 'anna',
  amount: CREDIT_PACKS.plus.credits,
  expired: false,
  expiresAt: before(-90 * DAY),
  ...made,
})

/** 이만큼 전에 가입한 새 회원들. */
const joined = (...hoursAgo: number[]) =>
  db.user.findMany.mockResolvedValue(hoursAgo.map((h) => ({ createdAt: before(h * HOUR) })))
const people = (n: number, hoursAgo = 2) => Array.from({ length: n }, () => hoursAgo)

/** 표가 하듯 조건을 지킨다: 관리자 빼기, 기간, 결제 번호. */
function findSales({ where }: { where: Record<string, any> }) {
  const only = where.stripePaymentId?.in as string[] | undefined
  return sales
    .filter((s) => !only || only.includes(s.stripePaymentId))
    .filter((s) => !(where.userId?.notIn ?? []).includes(s.userId))
    .filter((s) => !where.createdAt?.gte || s.createdAt >= where.createdAt.gte)
    .filter((s) => !where.createdAt?.lt || s.createdAt < where.createdAt.lt)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
}

let audit: Record<string, any>[]
let clock: Date
const look = (now = NOW) => {
  redis.store.forEach((_, key) => key.startsWith('admin:alert:now') && redis.store.delete(key))
  return lookAtMoney(now)
}
const rung = () =>
  mocks.send.mock.calls.map(([, build]) => /^admin-(\w+)-/.exec(build({}).tag)?.[1])
/** 하루가 지난 뒤 다시 본다. 감사로그의 줄도 그 시각에 적힌다. */
const lookLater = (days: number) => {
  clock = new Date(NOW.getTime() + days * DAY)
  return look(clock)
}

beforeEach(() => {
  vi.resetAllMocks()
  sales = []
  audit = []
  clock = NOW
  redis.store.clear()
  redis.cacheGetManyResult.mockImplementation(async (keys: string[]) => ({
    hit: true,
    data: keys.map((key) => redis.store.get(key) ?? null),
  }))
  redis.cacheSet.mockImplementation(async (key: string, value: unknown) => {
    redis.store.set(key, value)
    return true
  })
  redis.cacheSetNx.mockImplementation(async (key: string) => {
    if (redis.store.has(key)) return false
    redis.store.set(key, 1)
    return true
  })
  db.$queryRaw.mockResolvedValue([{ id: 'boss' }])
  joined()
  db.bonusCreditPurchase.findMany.mockImplementation(async (args) => findSales(args))
  db.creditTransaction.findMany.mockResolvedValue([])
  db.stripeEventLog.findMany.mockResolvedValue([])
  db.adminAuditLog.findMany.mockImplementation(async ({ where }) =>
    audit.filter((row) =>
      typeof where.action === 'string'
        ? row.action === where.action
        : where.action.in.includes(row.action)
    )
  )
  db.adminAuditLog.create.mockImplementation(async ({ data }) => {
    audit.push({ ...data, createdAt: clock })
  })
  stripe.checkout.sessions.list.mockResolvedValue({ data: [], has_more: false })
  stripe.disputes.list.mockResolvedValue({ data: [], has_more: false })
  mocks.check.mockResolvedValue(healthy)
  mocks.refunds.mockResolvedValue(new Map())
  mocks.readCost.mockResolvedValue(cost(0))
  mocks.targets.mockResolvedValue([{ id: 'phone' }])
  mocks.send.mockResolvedValue({ total: 1, sent: 1, pruned: 0, failed: 0 })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

const paidWindow = (id: string, minutes: number) => ({
  id: `cs_${id}`,
  created: unix(before(minutes * 60_000)),
  payment_status: 'paid',
  metadata: { type: 'credit_pack', creditPack: 'mini', userId: 'anna' },
  payment_intent: { id: `pi_${id}`, latest_charge: null },
})

describe('a quiet day', () => {
  it('rings nothing and says that everything was read', async () => {
    expect(await look()).toEqual({
      at: NOW.toISOString(),
      kinds: [],
      readPaidList: true,
      unread: [],
      unreadSince: {},
    })
    expect(mocks.send).not.toHaveBeenCalled()
    expect(redis.store.get(MONEY_LOOK_KEY)).toMatchObject({ kinds: [], readPaidList: true })
  })
})

describe('nobody can pay', () => {
  it.each([
    ['the key is a test key', { ...healthy, mode: 'test' }],
    ['there is no key', { ...healthy, mode: 'unknown', stripeConfigured: false }],
    ['a price is missing', { ...healthy, packs: [{ pack: 'mini', issues: ['missing_env'] }] }],
    ['a price is wrong', { ...healthy, packs: [{ pack: 'mega', issues: ['amount_mismatch'] }] }],
    [
      'a currency is wrong',
      { ...healthy, packs: [{ pack: 'mini', issues: ['currency_mismatch'] }] },
    ],
  ])('rings when %s', async (_name, report) => {
    mocks.check.mockResolvedValue(report)
    expect((await look()).kinds).toEqual(['cannot_pay'])
    expect(rung()).toEqual(['cannot_pay'])
  })

  it('stays silent about the first-purchase pack, which is switched off by leaving its price out', async () => {
    mocks.check.mockResolvedValue({
      ...healthy,
      packs: [{ pack: 'starter', issues: ['missing_env'] }],
    })
    expect((await look()).kinds).toEqual([])
  })

  it('rings when Stripe refuses the key, and not when it only does not answer', async () => {
    const answers = (code: string) =>
      mocks.check.mockImplementation(async ({ onLookupError }) => {
        onLookupError('mini', code)
        return { ...healthy, packs: [{ pack: 'mini', issues: ['lookup_failed'] }] }
      })
    answers('bad_key')
    expect((await look()).kinds).toEqual(['cannot_pay'])
    expect(audit[0].metadata.cases).toEqual(['bad_key'])
    answers('rate_limit')
    expect(await look()).toMatchObject({ kinds: [], unread: ['setup'] })
  })

  it('a price that could not be looked up is not read, not broken', async () => {
    mocks.check.mockResolvedValue({
      ...healthy,
      packs: [{ pack: 'mini', issues: ['lookup_failed'] }],
    })
    expect(await look()).toMatchObject({ kinds: [], unread: ['setup'] })
  })
})

describe('paid and no credits', () => {
  it('rings for a made-up broken payment, with a link that fills in the payment', async () => {
    stripe.checkout.sessions.list.mockResolvedValue({
      data: [paidWindow('broken', 61)],
      has_more: false,
    })
    expect((await look()).kinds).toEqual(['paid_no_credit'])
    expect(mocks.send.mock.calls[0][1]({})).toMatchObject({
      body: expect.stringContaining('크레딧을 못 받은'),
      url: '/admin/reconcile?q=pi_broken',
    })
  })

  it('never says "all matched" when the list could not be read', async () => {
    stripe.checkout.sessions.list.mockRejectedValue(new Error('down'))
    expect(await look()).toMatchObject({
      kinds: [],
      readPaidList: false,
      unread: ['paid_list'],
    })
  })
})

describe('disputes', () => {
  const dispute = (made: object) => ({
    id: 'dp_1',
    status: 'needs_response',
    evidence_details: { due_by: unix(before(-5 * DAY)) },
    ...made,
  })
  it('rings for one that waits for an answer', async () => {
    stripe.disputes.list.mockResolvedValue({ data: [dispute({})], has_more: false })
    expect((await look()).kinds).toEqual(['dispute'])
  })

  it.each([
    ['lost', { status: 'lost' }],
    ['answered', { status: 'under_review' }],
    ['past its day', { evidence_details: { due_by: unix(before(DAY)) } }],
  ])('leaves out one that is %s', async (_name, made) => {
    stripe.disputes.list.mockResolvedValue({ data: [dispute(made)], has_more: false })
    expect((await look()).kinds).toEqual([])
  })

  const down = () => stripe.disputes.list.mockRejectedValue(new Error('down'))
  const up = (...data: object[]) =>
    stripe.disputes.list.mockResolvedValue({ data, has_more: false })
  const messages = (...rows: [id: string, what: string, hoursAgo: number][]) =>
    db.stripeEventLog.findMany.mockResolvedValue(
      rows.map(([eventId, what, hoursAgo]) => ({
        eventId,
        type: `charge.dispute.${what}`,
        processedAt: before(hoursAgo * HOUR),
      }))
    )

  it('looks into our own log of messages when Stripe does not answer', async () => {
    down()
    messages(['evt_1', 'created', 5])
    expect(await look()).toMatchObject({ kinds: ['dispute'], unread: ['disputes'] })
    expect(audit[0].metadata.cases).toEqual(['evt_1'])
    expect(db.stripeEventLog.findMany.mock.calls[0][0].where.type).toEqual({
      in: ['charge.dispute.created', 'charge.dispute.closed'],
    })
  })

  it('says nothing about one that a later message closed, or that came days ago', async () => {
    down()
    messages(['evt_1', 'created', 5], ['evt_2', 'closed', 2])
    expect((await look()).kinds).toEqual([])
    messages(['evt_1', 'created', 80])
    expect((await look()).kinds).toEqual([])
    messages(['evt_1', 'created', 9], ['evt_2', 'created', 5], ['evt_3', 'closed', 2])
    expect((await look()).kinds).toEqual(['dispute'])
    expect(audit[0].metadata.cases).toEqual(['evt_2'])
  })

  it('one dispute rings once, whichever list names it', async () => {
    const same = { id: 'dp_9', created: unix(before(5 * HOUR)), status: 'needs_response' }
    messages(['evt_9', 'created', 5])
    down()
    await look()
    up(dispute(same))
    await lookLater(1)
    down()
    await lookLater(2)
    expect(rung()).toEqual(['dispute'])

    mocks.send.mockClear()
    audit = []
    up(dispute(same))
    await look()
    down()
    await lookLater(1)
    expect(rung()).toEqual(['dispute'])
  })

  it('a second dispute still rings after the first was told from the messages', async () => {
    down()
    messages(['evt_1', 'created', 5])
    await look()
    up(
      dispute({ id: 'dp_1', created: unix(before(5 * HOUR)) }),
      dispute({ id: 'dp_2', created: unix(before(-3 * HOUR)) })
    )
    await lookLater(1)
    expect(rung()).toEqual(['dispute', 'dispute'])
    expect(audit[1].metadata.cases).toEqual(['dp_2'])
  })
})

describe('the first sale', () => {
  it('rings once', async () => {
    sales.push(sale())
    expect((await look()).kinds).toEqual(['first_sale'])
    sales.push(sale())
    await look()
    expect(rung()).toEqual(['first_sale'])
  })

  it('is never an admin who tried the shop, and never one that was given back', async () => {
    sales.push(sale({ userId: 'boss' }))
    expect((await look()).kinds).toEqual([])
    sales.push(sale({ stripePaymentId: 'pi_back' }))
    mocks.refunds.mockResolvedValue(new Map([['pi_back', {}]]))
    expect((await look()).kinds).toEqual([])
  })

  it('a pack taken back is none, also when the account and its refund lines are gone', async () => {
    sales.push(sale({ createdAt: before(DAY), expired: true, expiresAt: before(3 * HOUR) }))
    expect((await look()).kinds).toEqual([])
    // 석 달을 채우고 끝난 팩은 진짜 첫 결제였다 — 그 뒤의 결제는 첫 결제가 아니다.
    sales = [
      sale({ createdAt: before(120 * DAY), expired: true, expiresAt: before(30 * DAY) }),
      sale(),
    ]
    expect((await look()).kinds).toEqual([])
  })
})

describe('gifts and costs', () => {
  it('stays silent at 20 new members and rings at 21, without admins and empty accounts', async () => {
    joined(...people(20))
    expect((await look()).kinds).toEqual([])
    joined(...people(21))
    expect((await look()).kinds).toEqual(['gift_rush'])
    expect(db.user.findMany.mock.calls[0][0].where.AND).toEqual([
      realUserWhere,
      { createdAt: { gte: before(2 * DAY) } },
      { id: { notIn: ['boss'] } },
    ])
  })

  it('sees a rush that lies on both sides of the last look, but not two calm days', async () => {
    joined(...people(15, 23), ...people(15, 25))
    expect((await look()).kinds).toEqual(['gift_rush'])
    joined(...people(15, 2), ...people(15, 30))
    expect((await look()).kinds).toEqual([])
  })

  it('tells one rush once', async () => {
    joined(...people(30, 1))
    await look()
    await lookLater(1)
    expect(rung()).toEqual(['gift_rush'])
  })

  it('rings when the AI cost more than ten dollars and no money came in', async () => {
    mocks.readCost.mockImplementation(async (day: Date) => cost(day < NOW ? 0 : 10.01))
    expect((await look()).kinds).toEqual(['ai_cost_rush'])
  })

  it('stays silent when more money came in than the AI cost', async () => {
    mocks.readCost.mockResolvedValue(cost(10.01))
    sales.push(sale({ createdAt: before(40 * DAY) }), sale(), sale({ createdAt: before(DAY) }))
    expect(CREDIT_PACKS.plus.pricing.usd).toBeGreaterThan(10.01)
    expect((await look()).kinds).toEqual([])
  })

  it('does not count the money of an admin', async () => {
    mocks.readCost.mockImplementation(async (day: Date) => cost(day < NOW ? 0 : 10.01))
    sales.push(sale({ userId: 'boss' }))
    expect((await look()).kinds).toEqual(['ai_cost_rush'])
  })

  it('leaves out what our own posts and our own plan cost', async () => {
    mocks.readCost.mockResolvedValue({
      'social-draft': { usdMicro: 50_000_000, calls: 9 },
      'sales-plan': { usdMicro: 50_000_000, calls: 1 },
    })
    expect((await look()).kinds).toEqual([])
  })

  it('tells the cost of one day once, though the next day looks at it again', async () => {
    mocks.readCost.mockImplementation(async (day: Date) =>
      cost(day.toISOString().startsWith('2027-01-04') ? 12 : 0)
    )
    await look()
    await lookLater(1)
    expect(rung()).toEqual(['ai_cost_rush'])
  })
})

describe('broken answers', () => {
  const back = (minutes: number, userId = 'anna') => ({
    userId,
    reason: 'ai_backend_timeout',
    createdAt: before(minutes * 60_000),
  })
  it('lets one pass and rings for two', async () => {
    db.creditTransaction.findMany.mockResolvedValue([back(60)])
    expect((await look()).kinds).toEqual([])
    db.creditTransaction.findMany.mockResolvedValue([back(60), back(50)])
    expect((await look()).kinds).toEqual(['broken_answers'])
  })

  it('counts one answer once when its credits went back in two rows', async () => {
    const at = before(HOUR)
    db.creditTransaction.findMany.mockResolvedValue([
      { ...back(0), createdAt: at },
      { ...back(0), createdAt: new Date(at.getTime() + 40) },
    ])
    expect((await look()).kinds).toEqual([])
  })

  it('does not tell the same answers again when the next look starts a little earlier', async () => {
    db.creditTransaction.findMany.mockResolvedValue([back(30), back(20)])
    await look()
    await lookLater(0.98)
    expect(rung()).toEqual(['broken_answers'])
    db.creditTransaction.findMany.mockResolvedValue([back(20), back(-60)])
    await lookLater(0.99)
    expect(rung()).toEqual(['broken_answers', 'broken_answers'])
  })

  it('leaves out what the admins tried themselves', async () => {
    await look()
    expect(db.creditTransaction.findMany.mock.calls[0][0].where.userId).toEqual({
      notIn: ['boss'],
    })
  })
})

describe('the AI account', () => {
  it('rings when the AI said today that the account is empty or refused', async () => {
    redis.store.set(AI_ACCOUNT_KEY, { at: before(3 * HOUR).toISOString(), state: 'empty' })
    expect((await look()).kinds).toEqual(['ai_account'])
    redis.store.set(AI_ACCOUNT_KEY, { at: before(3 * DAY).toISOString(), state: 'empty' })
    expect((await look()).kinds).toEqual([])
  })

  it('is not read, not fine, when there is no store', async () => {
    redis.cacheGetManyResult.mockResolvedValue({ hit: false, data: null })
    expect(await look()).toMatchObject({ kinds: [], unread: ['ai_account'] })
  })
})

describe('payments that nobody could read for days', () => {
  const noList = () => stripe.checkout.sessions.list.mockRejectedValue(new Error('403'))

  it('rings at the third look in a row, and not again the day after', async () => {
    noList()
    expect((await look()).kinds).toEqual([])
    expect((await lookLater(1)).kinds).toEqual([])
    const third = await lookLater(2)
    expect(third).toMatchObject({
      kinds: ['payments_unread'],
      unreadSince: { paid_list: NOW.toISOString() },
    })
    await lookLater(3)
    expect(rung()).toEqual(['payments_unread'])
    expect(audit[0].metadata.cases).toEqual(['paid_list'])
  })

  it('starts to count again after a look that could read', async () => {
    noList()
    await look()
    stripe.checkout.sessions.list.mockResolvedValue({ data: [], has_more: false })
    await lookLater(1)
    noList()
    await lookLater(2)
    expect((await lookLater(3)).kinds).toEqual([])
  })

  it('says nothing about the members or the cost, and nothing beside a key that is refused', async () => {
    mocks.readCost.mockResolvedValue('unread')
    for (const day of [0, 1, 2]) expect((await lookLater(day)).kinds).toEqual([])
    redis.store.clear()
    noList()
    mocks.check.mockResolvedValue({ ...healthy, mode: 'test' })
    for (const day of [0, 1, 2]) expect((await lookLater(day)).kinds).toEqual(['cannot_pay'])
  })
})

describe('what the next one reads of a look', () => {
  it('gives the last look, and says so when there is none or the store is away', async () => {
    expect(await readLastLook()).toBe('none')
    const seen = await look()
    expect(await readLastLook()).toEqual(seen)
    redis.store.set(MONEY_LOOK_KEY, { at: 'yesterday' })
    expect(await readLastLook()).toBe('unread')
    redis.cacheGetManyResult.mockResolvedValue({ hit: false, data: null })
    expect(await readLastLook()).toBe('unread')
  })
})

describe('the first run on a site that is already open', () => {
  it('rings for nothing that is long over', async () => {
    sales.push(sale({ createdAt: before(90 * DAY) }), sale({ createdAt: before(5 * HOUR) }))
    stripe.disputes.list.mockResolvedValue({
      data: [
        { id: 'dp_old', status: 'lost', evidence_details: { due_by: unix(before(60 * DAY)) } },
        {
          id: 'dp_late',
          status: 'needs_response',
          evidence_details: { due_by: unix(before(DAY)) },
        },
      ],
      has_more: false,
    })
    stripe.checkout.sessions.list.mockResolvedValue({
      data: [paidWindow('byHand', 2 * 24 * 60), paidWindow('repaired', 24 * 60)],
      has_more: false,
    })
    audit.push(
      {
        action: 'grant_credits',
        targetId: 'anna',
        metadata: { amount: CREDIT_PACKS.mini.credits },
        createdAt: before(30 * HOUR),
      },
      {
        action: 'reconcile_purchase',
        targetId: 'pi_repaired',
        metadata: null,
        createdAt: before(HOUR),
      }
    )
    expect((await look()).kinds).toEqual([])
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('rings once per kind for everything that is really open, and is silent on the next run', async () => {
    sales.push(sale())
    joined(...people(200))
    mocks.readCost.mockResolvedValue(cost(500))
    mocks.check.mockResolvedValue({
      ...healthy,
      packs: ['mini', 'plus', 'mega'].map((pack) => ({ pack, issues: ['inactive'] })),
    })
    stripe.checkout.sessions.list.mockResolvedValue({
      data: Array.from({ length: 8 }, (_, i) => paidWindow(`open${i}`, 90 + i)),
      has_more: false,
    })
    stripe.disputes.list.mockResolvedValue({
      data: ['dp_1', 'dp_2', 'dp_3'].map((id) => ({
        id,
        status: 'needs_response',
        evidence_details: null,
      })),
      has_more: false,
    })
    await look()
    const first = rung()
    expect([...first].sort()).toEqual(
      ['ai_cost_rush', 'cannot_pay', 'dispute', 'first_sale', 'gift_rush', 'paid_no_credit'].sort()
    )
    await look()
    expect(rung()).toEqual(first)
  })
})

describe('reading honestly and in time', () => {
  it('names every part that could not be read and still tells the rest', async () => {
    db.$queryRaw.mockRejectedValue(new Error('db'))
    db.creditTransaction.findMany.mockRejectedValue(new Error('db'))
    mocks.check.mockRejectedValue(new Error('x'))
    stripe.disputes.list.mockResolvedValue({
      data: [{ id: 'dp_1', status: 'needs_response', evidence_details: null }],
      has_more: false,
    })
    const seen = await look()
    expect(seen.kinds).toEqual(['dispute'])
    // 관리자를 모르면 관리자의 결제를 첫 결제라고 할 수 있으므로 세지 않는다.
    expect([...seen.unread].sort()).toEqual(['answers', 'members', 'sales', 'setup'])
  })

  it('does not judge the AI cost when the cost book or the income was not read', async () => {
    mocks.readCost.mockResolvedValue('unread')
    expect(await look()).toMatchObject({ kinds: [], unread: ['ai_cost'] })
  })

  it('does not judge the income when nobody knows who is an admin', async () => {
    db.$queryRaw.mockRejectedValue(new Error('db'))
    mocks.readCost.mockResolvedValue(cost(50))
    const seen = await look()
    expect(seen.kinds).toEqual([])
    expect(seen.unread).toContain('ai_cost')
  })

  it('is over after 25 seconds when everything hangs', async () => {
    vi.useFakeTimers({ now: NOW })
    const hang = () => new Promise(() => {})
    for (const mock of [
      stripe.checkout.sessions.list,
      stripe.disputes.list,
      mocks.check,
      db.$queryRaw,
      db.user.findMany,
      db.creditTransaction.findMany,
      db.adminAuditLog.findMany,
      db.stripeEventLog.findMany,
      mocks.readCost,
      redis.cacheGetManyResult,
      redis.cacheSet,
    ]) {
      mock.mockImplementation(hang)
    }
    let seen: Awaited<ReturnType<typeof lookAtMoney>> | undefined
    void lookAtMoney(NOW).then((one) => (seen = one))
    await vi.advanceTimersByTimeAsync(25_100)
    expect(seen).toMatchObject({ kinds: [], readPaidList: false })
    expect(seen!.unread).toContain('sales')
  })

  it('still rings when one part hangs', async () => {
    vi.useFakeTimers({ now: NOW })
    db.user.findMany.mockImplementation(() => new Promise(() => {}))
    stripe.disputes.list.mockResolvedValue({
      data: [{ id: 'dp_1', status: 'needs_response', evidence_details: null }],
      has_more: false,
    })
    const seeing = lookAtMoney(NOW)
    await vi.advanceTimersByTimeAsync(25_000)
    expect(await seeing).toMatchObject({ kinds: ['dispute'], unread: ['members'] })
    expect(rung()).toEqual(['dispute'])
  })

  it('MONEY_ALERTS=off: looks and keeps what it saw, rings nothing', async () => {
    vi.stubEnv('MONEY_ALERTS', 'off')
    joined(...people(21))
    expect((await look()).kinds).toEqual(['gift_rush'])
    expect(mocks.send).not.toHaveBeenCalled()
    expect(redis.store.get(MONEY_LOOK_KEY)).toMatchObject({ kinds: ['gift_rush'] })
  })

  it('writes no amount, no person and no text of an error into the log', async () => {
    sales.push(sale())
    db.user.findMany.mockRejectedValue(new Error('anna@example.test paid 24.99'))
    stripe.disputes.list.mockRejectedValue(new Error('No such key: made-up-key'))
    await look()
    const written = JSON.stringify([log.warn.mock.calls, log.info.mock.calls])
    expect(written).not.toMatch(/anna|24\.99|made-up-key|No such key/)
    expect(log.error).not.toHaveBeenCalled()
  })
})
