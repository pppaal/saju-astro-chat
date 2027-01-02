// The ledger of the sales AI: reserved before the call, settled after it, and never above $2 a day or $5 a month. The
// button ends earlier, at $1 and $3.
// All amounts are made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fakeRedis')).cacheFake)
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { broken, emptyRedis, expiry, kept, redis } from './fakeRedis'
import { reserveSpend, settleSpend } from '@/lib/sales/spend'

const NOW = new Date('2027-01-11T06:10:00Z')
const MONTH = 'sales:spend:2027-01'
const DAY = 'sales:spend:day:2027-01-11'
const micro = (key: string) => Number(kept.get(key) ?? 0)

beforeEach(emptyRedis)

describe('reserve before, settle after', () => {
  it('writes the worst case down first and the real cost afterwards, on both counters, without expiry', async () => {
    const held = await reserveSpend(0.65, NOW, 'weekly')
    expect(held).not.toBeNull()
    expect([micro(MONTH), micro(DAY)]).toEqual([650_000, 650_000])
    await settleSpend(held!, 0.2)
    expect([micro(MONTH), micro(DAY)]).toEqual([200_000, 200_000])
    expect([expiry.get(MONTH), expiry.get(DAY)]).toEqual([null, null])
  })

  it('settles once, whatever is called again', async () => {
    const held = await reserveSpend(0.65, NOW, 'weekly')
    await settleSpend(held!, 0.2)
    await settleSpend(held!, 0)
    expect(micro(MONTH)).toBe(200_000)
  })

  it('keeps the worst case when the real cost is not a number', async () => {
    const held = await reserveSpend(0.65, NOW, 'weekly')
    await settleSpend(held!, Number.NaN)
    expect(micro(MONTH)).toBe(650_000)
  })

  it('settles on the day and month of the reservation, also after midnight', async () => {
    const held = await reserveSpend(0.65, new Date('2027-01-31T23:59:50Z'), 'weekly')
    await settleSpend(held!, 0.1)
    expect(micro('sales:spend:2027-01')).toBe(100_000)
    expect(micro('sales:spend:day:2027-01-31')).toBe(100_000)
    expect(kept.has('sales:spend:2027-02')).toBe(false)
  })
})

describe('the limits', () => {
  it('a day ends at $2: the call that would pass it is refused and takes nothing with it', async () => {
    kept.set(DAY, '1400000')
    expect(await reserveSpend(0.65, NOW, 'weekly')).toBeNull()
    expect([micro(MONTH), micro(DAY)]).toEqual([0, 1_400_000])
    expect(await reserveSpend(0.6, NOW, 'weekly')).not.toBeNull()
  })

  it('a month ends at $5, although the day has room', async () => {
    kept.set(MONTH, '4500000')
    expect(await reserveSpend(0.65, NOW, 'weekly')).toBeNull()
    expect([micro(MONTH), micro(DAY)]).toEqual([4_500_000, 0])
  })

  it('calls at the same moment never pass the limit together', async () => {
    const held = await Promise.all(
      Array.from({ length: 12 }, () => reserveSpend(0.65, NOW, 'weekly'))
    )
    const taken = held.filter(Boolean).length
    expect(taken).toBeLessThanOrEqual(3)
    expect(micro(DAY)).toBe(taken * 650_000)
    expect(micro(DAY)).toBeLessThanOrEqual(2_000_000)
    expect(micro(MONTH)).toBe(micro(DAY))
  })

  it('the button ends at $1 a day and $3 a month, and the Monday still has its money', async () => {
    kept.set(DAY, '400000')
    kept.set(MONTH, '400000')
    expect(await reserveSpend(0.65, NOW, 'asked')).toBeNull()
    expect([micro(MONTH), micro(DAY)]).toEqual([400_000, 400_000])
    expect(await reserveSpend(0.6, NOW, 'asked')).not.toBeNull()

    kept.set(DAY, '0')
    kept.set(MONTH, '2500000')
    expect(await reserveSpend(0.65, NOW, 'asked')).toBeNull()
    for (const reason of ['weekly', 'dry'] as const)
      expect(await reserveSpend(0.65, NOW, reason), reason).not.toBeNull()
  })

  it('refuses an amount that is no amount', async () => {
    for (const usd of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(await reserveSpend(usd, NOW, 'weekly'), String(usd)).toBeNull()
    expect(kept.size).toBe(0)
  })
})

describe('no ledger, no call', () => {
  it('Redis away: refused', async () => {
    redis.down = true
    expect(await reserveSpend(0.65, NOW, 'weekly')).toBeNull()
  })

  it('Redis hangs: refused after a few seconds, and a settlement gives up too', async () => {
    const held = await reserveSpend(0.65, NOW, 'weekly')
    vi.useFakeTimers()
    redis.hangs = true
    const refused = reserveSpend(0.65, NOW, 'weekly')
    const settled = settleSpend(held!, 0.1)
    await vi.advanceTimersByTimeAsync(11_000)
    await expect(refused).resolves.toBeNull()
    await expect(settled).resolves.toBeUndefined()
    vi.useRealTimers()
    expect(micro(MONTH)).toBe(650_000)
  })

  it('the day cannot be written: refused, and the month gets its money back', async () => {
    broken.add(DAY)
    expect(await reserveSpend(0.65, NOW, 'weekly')).toBeNull()
    expect(micro(MONTH)).toBe(0)
  })

  it('a settlement that fails leaves the worst case, and does not throw', async () => {
    const held = await reserveSpend(0.65, NOW, 'weekly')
    redis.down = true
    await expect(settleSpend(held!, 0.1)).resolves.toBeUndefined()
    expect(micro(MONTH)).toBe(650_000)
  })
})
