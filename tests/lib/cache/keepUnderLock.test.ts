// cacheSetIfLocked without expiry: for values that must never fall out of Redis on their own (the state of the sales AI).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({ eval: vi.fn() }))
vi.mock('@upstash/redis', () => ({
  Redis: vi.fn(function () {
    return client
  }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { cacheSetIfLocked, disconnectRedis } from '@/lib/cache/redis-cache'

const lock = { key: 'sales:lock:state', value: 'made-up' }

beforeEach(() => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io')
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'tok')
  client.eval.mockReset().mockResolvedValue(1)
})
afterEach(async () => {
  await disconnectRedis()
  vi.unstubAllEnvs()
})

describe('cacheSetIfLocked(key, value, null, lock)', () => {
  it('writes in one step under the lock and names no time', async () => {
    expect(await cacheSetIfLocked('sales:state', { v: 1 }, null, lock)).toBe(true)
    const [script, keys, args] = client.eval.mock.calls[0]
    expect(script).toContain("redis.call('get', KEYS[2]) == ARGV[2]")
    expect(script).not.toContain("'EX'")
    expect(keys).toEqual(['sales:state', 'sales:lock:state'])
    expect(args).toEqual([JSON.stringify({ v: 1 }), JSON.stringify('made-up')])
  })

  it('a lost lock is false, an error is null', async () => {
    client.eval.mockResolvedValueOnce(0).mockRejectedValueOnce(new Error('down'))
    expect(await cacheSetIfLocked('sales:state', { v: 1 }, null, lock)).toBe(false)
    expect(await cacheSetIfLocked('sales:state', { v: 1 }, null, lock)).toBeNull()
  })

  it('with a time it stays as it was', async () => {
    await cacheSetIfLocked('other', { v: 1 }, 60, lock)
    const [script, , args] = client.eval.mock.calls[0]
    expect(script).toContain("'EX', ARGV[3]")
    expect(args[2]).toBe('60')
    client.eval.mockClear()
    for (const wrong of [0, -1, Number.NaN, 99_999_999])
      expect(await cacheSetIfLocked('other', { v: 1 }, wrong, lock), String(wrong)).toBeNull()
    expect(client.eval).not.toHaveBeenCalled()
  })
})
