// The payment setup and the payment windows, over a made-up payment provider.
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fakeRedis')).cacheFake)
const { list, check, client } = vi.hoisted(() => ({
  list: vi.fn(),
  check: vi.fn(),
  client: { on: true },
}))
vi.mock('@/lib/stripe/client', () => ({
  getStripeOrNull: () => (client.on ? { checkout: { sessions: { list } } } : null),
}))
vi.mock('@/lib/admin/paymentsConfigCheck', () => ({ runPaymentsConfigCheck: check }))

import { readPaySetup, readPayWindows } from '@/lib/sales/payWindows'
import { emptyRedis, expiry, kept, redis } from './fakeRedis'

const NOW = new Date('2027-02-15T11:10:00Z')
const SPAN = { from: '2027-01-18T05:00:00.000Z', to: '2027-02-15T11:10:00.000Z' }
const HOUR = 3600

const report = (issues: string[][] = [[], []], over: Record<string, unknown> = {}) => ({
  mode: 'live',
  packs: issues.map((one) => ({ issues: one })),
  wallets: { applePay: 'on', googlePay: 'on', source: 'api' },
  ...over,
})
const DAMAGE = { id: 'pi_made_up', last_payment_error: { message: 'Made-Up Card 4242' } }
const open = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  status: 'open',
  payment_status: 'unpaid',
  payment_intent: null,
  customer_details: { email: 'made-up@example.test', name: 'Made Up' },
  metadata: { type: 'credit_pack', userId: 'somebody' },
  ...over,
})
const paid = (id: string) => open(id, { status: 'complete', payment_status: 'paid' })
const no = (statusCode: number) => Object.assign(new Error('made-up refusal'), { statusCode })

beforeEach(() => {
  emptyRedis()
  client.on = true
  list.mockReset().mockResolvedValue({ data: [], has_more: false })
  check.mockReset().mockResolvedValue(report())
})

describe('is everything set up right', () => {
  it.each([
    [[['missing_env'], ['not_found']], ['price_missing']],
    [[['currency_mismatch'], []], ['currency']],
    [[['amount_mismatch', 'inactive']], ['amount', 'price_off']],
    [
      [['duplicate_price'], ['not_one_time']],
      ['amount', 'price_off'],
    ],
  ])('%j is %j', async (issues, faults) => {
    check.mockResolvedValue(report(issues))
    expect(await readPaySetup(NOW)).toEqual({ state: 'fault', faults })
  })

  it('test mode and a wallet that is off are faults, a wallet nobody may look at is none', async () => {
    check.mockResolvedValue(report([[]], { mode: 'test' }))
    expect(await readPaySetup(NOW)).toEqual({ state: 'fault', faults: ['test_mode'] })
    emptyRedis()
    const off = { applePay: 'off', googlePay: 'on', source: 'api' }
    check.mockResolvedValue(report([[]], { wallets: off }))
    expect(await readPaySetup(NOW)).toEqual({ state: 'fault', faults: ['wallet_off'] })
    emptyRedis()
    const unseen = { applePay: null, googlePay: null, source: 'unavailable' }
    check.mockResolvedValue(report([[]], { wallets: unseen }))
    expect(await readPaySetup(NOW)).toEqual({ state: 'ok' })
  })

  it('what could not be looked up is not known, and neither ok nor kept', async () => {
    check.mockResolvedValue(report([['lookup_failed'], []]))
    expect(await readPaySetup(NOW)).toEqual({ state: 'unread' })
    client.on = false
    expect(await readPaySetup(NOW)).toEqual({ state: 'unread' })
    expect(kept.size).toBe(0)
  })

  it('asks about once a day, and soon again after a fault', async () => {
    await readPaySetup(NOW)
    expect(await readPaySetup(NOW)).toEqual({ state: 'ok' })
    expect(check).toHaveBeenCalledTimes(1)
    expect([...expiry.values()]).toEqual([20 * HOUR])
    emptyRedis()
    check.mockResolvedValue(report([['inactive']]))
    await readPaySetup(NOW)
    expect(await readPaySetup(NOW)).toEqual({ state: 'fault', faults: ['price_off'] })
    expect(check).toHaveBeenCalledTimes(2)
    expect([...expiry.values()]).toEqual([HOUR])
  })

  it('believes nothing odd in the cache, and works while the cache is away', async () => {
    for (const odd of ['{"state":"fault","faults":["a word"]}', '{"state":"fine"}', 'no json']) {
      emptyRedis()
      kept.set('sales:pay:setup:v1', JSON.stringify(odd))
      expect(await readPaySetup(NOW)).toEqual({ state: 'ok' })
    }
    redis.down = true
    expect(await readPaySetup(NOW)).toEqual({ state: 'ok' })
  })
})

describe('what became of the payment windows', () => {
  const read = (admins: string[] = []) => readPayWindows(SPAN, admins)

  it('counts opened, paid, expired and refused, over all pages', async () => {
    list
      .mockResolvedValueOnce({
        data: [paid('a'), open('b', { status: 'expired' }), open('c')],
        has_more: true,
      })
      .mockResolvedValueOnce({
        data: [
          open('d', { payment_intent: DAMAGE }),
          // Refused once and expired later: both.
          open('e', { status: 'expired', payment_intent: DAMAGE }),
          // Refused first and paid after all: paid.
          { ...paid('f'), payment_intent: DAMAGE },
        ],
        has_more: false,
      })
    expect(await read()).toEqual({ opened: 6, paid: 2, expired: 2, refused: 2 })
    expect(list.mock.calls.map(([ask]) => ask)).toEqual([
      {
        created: { gte: Date.parse(SPAN.from) / 1000, lt: Date.parse(SPAN.to) / 1000 },
        limit: 100,
        expand: ['data.payment_intent'],
      },
      expect.objectContaining({ starting_after: 'c' }),
    ])
  })

  it('leaves out admins and everything that is no credit pack', async () => {
    const other = { type: 'something else', userId: 'somebody' }
    const boss = { type: 'credit_pack', userId: 'boss' }
    list.mockResolvedValue({
      data: [open('a'), open('b', { metadata: boss }), open('c', { metadata: other })],
      has_more: false,
    })
    expect(await read(['boss'])).toEqual({ opened: 1, paid: 0, expired: 0, refused: 0 })
  })

  it('a key that may not see payments: only the refused ones are not known', async () => {
    list.mockRejectedValueOnce(no(403)).mockResolvedValue({ data: [paid('a')], has_more: false })
    expect(await read()).toEqual({ opened: 1, paid: 1, expired: 0, refused: 'unread' })
    expect(list.mock.calls[1][0]).not.toHaveProperty('expand')
  })

  it('a key that may not list, no key, another fault, or too many: not known, never 0', async () => {
    list.mockRejectedValue(no(403))
    await expect(read()).rejects.toThrow()
    expect(list).toHaveBeenCalledTimes(2)
    list.mockReset().mockRejectedValue(no(500))
    await expect(read()).rejects.toThrow()
    expect(list).toHaveBeenCalledTimes(1)
    list.mockReset().mockResolvedValue({ data: [open('a')], has_more: true })
    await expect(read()).rejects.toThrow()
    expect(list).toHaveBeenCalledTimes(10)
    client.on = false
    await expect(read()).rejects.toThrow()
    expect(kept.size).toBe(0)
  })

  it('asks once an hour, and keeps nothing but numbers', async () => {
    list.mockResolvedValue({ data: [open('a', { payment_intent: DAMAGE })], has_more: false })
    await read()
    expect(await read()).toEqual({ opened: 1, paid: 0, expired: 0, refused: 1 })
    expect(list).toHaveBeenCalledTimes(1)
    expect([...expiry.values()]).toEqual([HOUR])
    expect([...kept.values()].map((value) => JSON.parse(JSON.parse(value)))).toEqual([
      { opened: 1, paid: 0, expired: 0, refused: 1 },
    ])
    expect([...kept.keys()].join()).not.toContain('somebody')
  })

  it('believes nothing odd in the cache', async () => {
    kept.set(
      `sales:pay:windows:v1:${SPAN.from}:${SPAN.to}`,
      JSON.stringify('{"opened":3,"paid":"many"}')
    )
    expect((await read()).opened).toBe(0)
  })
})
