/**
 * Redis 가 닿지 않을 때 렌더가 기다리지 않는지 — 재시도·타임아웃 상한과 차단기.
 *
 * 회귀: Upstash 기본 재시도(5회 지수 백오프, 호출당 ~4초) 때문에 Redis URL 이 틀리면
 * /calendar/preview 한 번이 30~120초 걸렸다(CI 의 .env.example 가짜 URL).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const { mockRedisInstance, RedisCtor } = vi.hoisted(() => {
  const mockRedisInstance = {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    mget: vi.fn(),
    scan: vi.fn(),
    ping: vi.fn(),
    incr: vi.fn(),
    expire: vi.fn(),
  }
  const RedisCtor = vi.fn(function () {
    return mockRedisInstance
  })
  return { mockRedisInstance, RedisCtor }
})

vi.mock('@upstash/redis', () => ({ Redis: RedisCtor }))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { cacheGet, cacheSet, disconnectRedis, REDIS_DISABLE_TTL_MS } from '@/lib/cache/redis-cache'
import { REDIS_REQUEST_TIMEOUT_MS, UPSTASH_TRANSPORT_OPTIONS } from '@/lib/cache/upstashTransport'

describe('Redis transport bounds and breaker', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-29T12:00:00Z'))
    process.env = {
      ...originalEnv,
      UPSTASH_REDIS_REST_URL: 'https://your-upstash-url',
      UPSTASH_REDIS_REST_TOKEN: 'replace_me',
    }
  })

  afterEach(async () => {
    process.env = originalEnv
    vi.useRealTimers()
    await disconnectRedis()
  })

  it('builds the client with one retry and a per-request timeout (not the 5-retry default)', async () => {
    mockRedisInstance.get.mockResolvedValueOnce(null)
    await cacheGet('breaker:ctor')
    expect(RedisCtor).toHaveBeenCalledTimes(1)
    const cfg = RedisCtor.mock.calls[0][0] as Record<string, unknown>
    expect(cfg.retry).toEqual(UPSTASH_TRANSPORT_OPTIONS.retry)
    expect((cfg.retry as { retries: number }).retries).toBe(1)
    expect(typeof cfg.signal).toBe('function')
    const signal = (cfg.signal as () => AbortSignal)()
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(REDIS_REQUEST_TIMEOUT_MS).toBeLessThanOrEqual(2000)
  })

  it('after one transport failure, skips Redis entirely until the breaker window ends', async () => {
    mockRedisInstance.get.mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND your-upstash-url'))
    expect(await cacheGet('breaker:a')).toBeNull()
    expect(mockRedisInstance.get).toHaveBeenCalledTimes(1)

    // 차단기 열림: 다음 읽기·쓰기는 원격 호출 없이 바로 돌아온다.
    expect(await cacheGet('breaker:b')).toBeNull()
    expect(await cacheSet('breaker:c', { v: 1 }, 60)).toBe(false)
    expect(mockRedisInstance.get).toHaveBeenCalledTimes(1)
    expect(mockRedisInstance.set).not.toHaveBeenCalled()

    // L1 은 계속 동작한다 — 방금 쓴 값은 인스턴스 안에서 읽힌다.
    expect(await cacheGet('breaker:c')).toEqual({ v: 1 })

    // 창이 지나면 다시 시도한다.
    vi.setSystemTime(new Date(Date.now() + REDIS_DISABLE_TTL_MS + 1))
    mockRedisInstance.get.mockResolvedValueOnce({ v: 2 })
    expect(await cacheGet('breaker:d')).toEqual({ v: 2 })
    expect(mockRedisInstance.get).toHaveBeenCalledTimes(2)
  })

  it('does not open the breaker for a key-validation error (no remote call happened)', async () => {
    await cacheGet('')
    expect(mockRedisInstance.get).not.toHaveBeenCalled()
    mockRedisInstance.get.mockResolvedValueOnce({ ok: true })
    expect(await cacheGet('breaker:valid')).toEqual({ ok: true })
    expect(mockRedisInstance.get).toHaveBeenCalledTimes(1)
  })

  it('disconnectRedis resets the breaker', async () => {
    mockRedisInstance.get.mockRejectedValueOnce(new Error('timeout'))
    await cacheGet('breaker:e')
    await disconnectRedis()
    mockRedisInstance.get.mockResolvedValueOnce('x')
    expect(await cacheGet('breaker:f')).toBe('x')
  })
})
