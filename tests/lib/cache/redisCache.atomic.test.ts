/**
 * redis-cache 원자 연산 (additive exports): cacheIncrBy / cacheSetNx / cacheMGetNumbersStrict.
 * - Redis env 없으면 null (알 수 없음) — 0/false 로 위장하지 않는다.
 * - Upstash 클라이언트 mock 으로 happy path / 오류 경로.
 * - L1(인메모리) 우회 확인.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mockRedis = {
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  mget: vi.fn(),
  incrby: vi.fn(),
  expire: vi.fn(),
  eval: vi.fn(),
}

vi.mock('@upstash/redis', () => ({
  Redis: vi.fn(function () {
    return mockRedis
  }),
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

const originalEnv = process.env

function withRedisEnv() {
  process.env = {
    ...originalEnv,
    UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
    UPSTASH_REDIS_REST_TOKEN: 'tok',
  }
}

function withoutRedisEnv() {
  process.env = { ...originalEnv }
  delete process.env.UPSTASH_REDIS_REST_URL
  delete process.env.UPSTASH_REDIS_REST_TOKEN
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(async () => {
  const { disconnectRedis } = await import('@/lib/cache/redis-cache')
  await disconnectRedis()
  process.env = originalEnv
})

describe('without Redis env', () => {
  beforeEach(withoutRedisEnv)

  it('cacheIncrBy → null (unknown), no client call', async () => {
    const { cacheIncrBy } = await import('@/lib/cache/redis-cache')
    expect(await cacheIncrBy('social:spend:2026-12:total', 1000, 3600)).toBeNull()
    expect(mockRedis.incrby).not.toHaveBeenCalled()
  })

  it('cacheSetNx → null (unknown), no client call', async () => {
    const { cacheSetNx } = await import('@/lib/cache/redis-cache')
    expect(await cacheSetNx('social:lock:x', 'pending', 60)).toBeNull()
    expect(mockRedis.set).not.toHaveBeenCalled()
  })

  it('cacheDelIfValue → null (unknown), no client call', async () => {
    const { cacheDelIfValue } = await import('@/lib/cache/redis-cache')
    expect(await cacheDelIfValue('social:lock:x', 'tok')).toBeNull()
    expect(mockRedis.eval).not.toHaveBeenCalled()
  })

  it('cacheMGetNumbersStrict → null (while cacheMGetNumbers keeps returning zeros)', async () => {
    const { cacheMGetNumbersStrict, cacheMGetNumbers } = await import('@/lib/cache/redis-cache')
    expect(await cacheMGetNumbersStrict(['a', 'b'])).toBeNull()
    expect(await cacheMGetNumbers(['a', 'b'])).toEqual([0, 0])
  })
})

describe('with a mocked Upstash client', () => {
  beforeEach(withRedisEnv)

  it('cacheIncrBy: INCRBY then EXPIRE, returns the new value', async () => {
    mockRedis.incrby.mockResolvedValueOnce(4200)
    mockRedis.expire.mockResolvedValueOnce(1)
    const { cacheIncrBy } = await import('@/lib/cache/redis-cache')
    expect(await cacheIncrBy('k:total', 4200, 40 * 86400)).toBe(4200)
    expect(mockRedis.incrby).toHaveBeenCalledWith('k:total', 4200)
    expect(mockRedis.expire).toHaveBeenCalledWith('k:total', 40 * 86400)
  })

  it('cacheIncrBy: negative delta allowed; rounded to an integer', async () => {
    mockRedis.incrby.mockResolvedValueOnce(100)
    const { cacheIncrBy } = await import('@/lib/cache/redis-cache')
    expect(await cacheIncrBy('k', -50.4, 60)).toBe(100)
    expect(mockRedis.incrby).toHaveBeenCalledWith('k', -50)
  })

  it('cacheIncrBy: ttl 0 skips EXPIRE', async () => {
    mockRedis.incrby.mockResolvedValueOnce(1)
    const { cacheIncrBy } = await import('@/lib/cache/redis-cache')
    expect(await cacheIncrBy('k', 1, 0)).toBe(1)
    expect(mockRedis.expire).not.toHaveBeenCalled()
  })

  it('cacheIncrBy: EXPIRE failure is best-effort (value still returned)', async () => {
    mockRedis.incrby.mockResolvedValueOnce(7)
    mockRedis.expire.mockRejectedValueOnce(new Error('boom'))
    const { cacheIncrBy } = await import('@/lib/cache/redis-cache')
    expect(await cacheIncrBy('k', 7, 60)).toBe(7)
  })

  it('cacheIncrBy: INCRBY error → null; non-finite delta → null without a call', async () => {
    mockRedis.incrby.mockRejectedValueOnce(new Error('down'))
    const { cacheIncrBy } = await import('@/lib/cache/redis-cache')
    expect(await cacheIncrBy('k', 1, 60)).toBeNull()
    expect(await cacheIncrBy('k', Number.NaN, 60)).toBeNull()
    expect(mockRedis.incrby).toHaveBeenCalledTimes(1)
  })

  it('cacheSetNx: SET NX EX → true when acquired, false when already held', async () => {
    mockRedis.set.mockResolvedValueOnce('OK').mockResolvedValueOnce(null)
    const { cacheSetNx } = await import('@/lib/cache/redis-cache')
    expect(await cacheSetNx('lock:a', 'pending', 15)).toBe(true)
    expect(await cacheSetNx('lock:a', 'pending', 15)).toBe(false)
    expect(mockRedis.set).toHaveBeenNthCalledWith(1, 'lock:a', JSON.stringify('pending'), {
      nx: true,
      ex: 15,
    })
  })

  it('cacheSetNx: client error → null; invalid ttl → null without a call', async () => {
    mockRedis.set.mockRejectedValueOnce(new Error('down'))
    const { cacheSetNx } = await import('@/lib/cache/redis-cache')
    expect(await cacheSetNx('lock:b', 'x', 15)).toBeNull()
    expect(await cacheSetNx('lock:b', 'x', 0)).toBeNull()
    expect(mockRedis.set).toHaveBeenCalledTimes(1)
  })

  it('cacheSetNx bypasses L1: a prior cacheSet value does not make it report "held"', async () => {
    mockRedis.set.mockResolvedValue('OK')
    const { cacheSet, cacheSetNx } = await import('@/lib/cache/redis-cache')
    await cacheSet('lock:c', 'old', 60)
    // Redis(mock) 가 OK 를 주면 획득 — L1 값은 판단에 쓰이지 않는다.
    expect(await cacheSetNx('lock:c', 'new', 60)).toBe(true)
  })

  it('cacheMGetNumbersStrict: parses numbers/strings, missing → 0; mget error → null', async () => {
    mockRedis.mget
      .mockResolvedValueOnce([12, '34', null, 'nope'])
      .mockRejectedValueOnce(new Error('x'))
    const { cacheMGetNumbersStrict } = await import('@/lib/cache/redis-cache')
    expect(await cacheMGetNumbersStrict(['a', 'b', 'c', 'd'])).toEqual([12, 34, 0, 0])
    expect(await cacheMGetNumbersStrict(['a'])).toBeNull()
    expect(await cacheMGetNumbersStrict([])).toEqual([])
  })

  it('cacheDelIfValue: one atomic Lua GET+DEL with the same JSON value cacheSetNx stored', async () => {
    mockRedis.eval.mockResolvedValueOnce(1).mockResolvedValueOnce(0)
    const { cacheDelIfValue } = await import('@/lib/cache/redis-cache')
    expect(await cacheDelIfValue('lock:d', 'tok-1')).toBe(true)
    // 다른 요청이 TTL 뒤 다시 잡은 락(값이 다름) — 지우지 않는다.
    expect(await cacheDelIfValue('lock:d', 'tok-1')).toBe(false)
    const [script, keys, args] = mockRedis.eval.mock.calls[0]
    expect(script).toContain("redis.call('get', KEYS[1]) == ARGV[1]")
    expect(script).toContain("redis.call('del', KEYS[1])")
    expect(keys).toEqual(['lock:d'])
    expect(args).toEqual([JSON.stringify('tok-1')])
    expect(mockRedis.del).not.toHaveBeenCalled()
  })

  it('cacheSetIfLocked: writes in one step, and only while the lock holds the same value', async () => {
    mockRedis.eval
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0)
      .mockRejectedValueOnce(new Error('down'))
    const { cacheSetIfLocked } = await import('@/lib/cache/redis-cache')
    const lock = { key: 'lock:f', value: 'tok-1' }
    expect(await cacheSetIfLocked('book', { n: 1 }, 60, lock)).toBe(true)
    expect(await cacheSetIfLocked('book', { n: 2 }, 60, lock)).toBe(false)
    expect(await cacheSetIfLocked('book', { n: 3 }, 60, lock)).toBeNull()
    expect(await cacheSetIfLocked('book', { n: 4 }, 0, lock)).toBeNull()
    expect(mockRedis.eval).toHaveBeenCalledTimes(3)
    const [script, keys, args] = mockRedis.eval.mock.calls[0]
    expect(script).toContain("redis.call('get', KEYS[2]) == ARGV[2]")
    expect(keys).toEqual(['book', 'lock:f'])
    expect(args).toEqual([JSON.stringify({ n: 1 }), JSON.stringify('tok-1'), '60'])
  })

  it('cacheDelIfValue: client error → null', async () => {
    mockRedis.eval.mockRejectedValueOnce(new Error('down'))
    const { cacheDelIfValue } = await import('@/lib/cache/redis-cache')
    expect(await cacheDelIfValue('lock:e', 'tok')).toBeNull()
  })

  it('invalid key → null (never throws)', async () => {
    const { cacheIncrBy, cacheSetNx } = await import('@/lib/cache/redis-cache')
    expect(await cacheIncrBy('bad\nkey', 1, 60)).toBeNull()
    expect(await cacheSetNx('', 'x', 60)).toBeNull()
  })
})
