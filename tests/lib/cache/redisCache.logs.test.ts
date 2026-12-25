/**
 * 캐시가 로그에 적는 것 — 키의 종류까지만.
 *
 * 키 뒤쪽에는 생년월일·태어난 시각·장소가 들어 있고, Redis 클라이언트는 오류 글에 보낸 명령(키와
 * 값)을 통째로 붙인다. 둘 다 로그와 오류 수집기로 나가면 안 된다. 사람·날짜는 모두 지어낸 것이다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const redis = {
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  mget: vi.fn(),
  scan: vi.fn(),
  incrby: vi.fn(),
  expire: vi.fn(),
  eval: vi.fn(),
}

vi.mock('@upstash/redis', () => ({
  Redis: vi.fn(function () {
    return redis
  }),
}))

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import {
  CacheInvalidationPatterns,
  CacheKeys,
  cacheDel,
  cacheDelIfValue,
  cacheGet,
  cacheGetMany,
  cacheIncrBy,
  cacheKeyKind,
  cacheSet,
  cacheSetNx,
  clearCacheByPattern,
  disconnectRedis,
} from '@/lib/cache/redis-cache'
import { SAJU_ENGINE_VERSION } from '@/lib/saju/engineVersion'

const BIRTH_DATE = '1987-03-14'
const BIRTH_TIME = '21:45'
const KEY = CacheKeys.saju(BIRTH_DATE, BIRTH_TIME, 'female', 'solar', 'America/Denver')
const KIND = `saju:v${SAJU_ENGINE_VERSION}`
const REASON = 'ERR max requests limit exceeded'

/** 실제 클라이언트의 오류 모양 — 글 끝에 보낸 명령 전체가 붙는다. */
const clientError = (...command: unknown[]) =>
  Object.assign(new Error(`${REASON}, command was: ${JSON.stringify(command)}`), {
    name: 'UpstashError',
  })

/** 로그에 간 모든 것을 한 글로 — Error 는 이름·글·스택까지 편다(logger 가 하는 대로). */
function everythingLogged(): string {
  const plain = (_: string, value: unknown) =>
    value instanceof Error
      ? { name: value.name, message: value.message, stack: value.stack, cause: value.cause }
      : value
  return [logger.debug, logger.info, logger.warn, logger.error]
    .flatMap((fn) => vi.mocked(fn).mock.calls)
    .map((call) => JSON.stringify(call, plain))
    .join('\n')
}

describe('캐시 로그에는 키의 종류만', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = {
      ...originalEnv,
      UPSTASH_REDIS_REST_URL: 'https://redis.example.com',
      UPSTASH_REDIS_REST_TOKEN: 'made-up',
    }
  })

  afterEach(async () => {
    process.env = originalEnv
    await disconnectRedis()
  })

  const failures: Array<[string, () => Promise<unknown>]> = [
    [
      'get',
      () => {
        redis.get.mockRejectedValue(clientError('get', KEY))
        return cacheGet(KEY)
      },
    ],
    [
      'set',
      () => {
        redis.set.mockRejectedValue(clientError('set', KEY, `{"birthDate":"${BIRTH_DATE}"}`))
        return cacheSet(KEY, { birthDate: BIRTH_DATE })
      },
    ],
    [
      'del',
      () => {
        redis.del.mockRejectedValue(clientError('del', KEY))
        return cacheDel(KEY)
      },
    ],
    [
      'mget',
      () => {
        redis.mget.mockRejectedValue(clientError('mget', KEY))
        return cacheGetMany([KEY])
      },
    ],
    [
      'set nx',
      () => {
        redis.set.mockRejectedValue(clientError('set', KEY, 'x', 'nx'))
        return cacheSetNx(KEY, 'x', 60)
      },
    ],
    [
      'incrby',
      () => {
        redis.incrby.mockRejectedValue(clientError('incrby', KEY, 1))
        return cacheIncrBy(KEY, 1, 60)
      },
    ],
    [
      'compare-and-delete',
      () => {
        redis.eval.mockRejectedValue(clientError('eval', 'lua', 1, KEY, 'x'))
        return cacheDelIfValue(KEY, 'x')
      },
    ],
    [
      'clear by pattern',
      () => {
        redis.scan.mockRejectedValue(clientError('scan', 0, 'match', `saju:v*:${BIRTH_DATE}:*`))
        return clearCacheByPattern(CacheInvalidationPatterns.sajuByBirthDate(BIRTH_DATE))
      },
    ],
  ]

  for (const [name, run] of failures) {
    it(`${name} 이 실패해도 생년월일이 로그에 없다`, async () => {
      await run()

      const logged = everythingLogged()
      expect(logged).not.toBe('')
      expect(logged).not.toContain(BIRTH_DATE)
      expect(logged).not.toContain(BIRTH_TIME)
      expect(logged).not.toContain('Denver')
    })
  }

  it('무엇이 왜 실패했는지는 남는다 — 종류와 이유, 그리고 수집기로 갈 Error', async () => {
    redis.get.mockRejectedValue(clientError('get', KEY))
    await cacheGet(KEY)

    expect(logger.warn).toHaveBeenCalledTimes(1)
    const [, context] = vi.mocked(logger.warn).mock.calls[0] as [string, Record<string, unknown>]
    expect(context.kind).toBe(KIND)
    const error = context.error as Error
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('UpstashError')
    expect(error.message).toBe(REASON)
    // 어디서 났는지(스택의 줄)는 그대로 남는다.
    expect(error.stack).toMatch(/\n\s+at /)
  })

  it('읽을 수 없는 답의 내용도 로그에 옮기지 않는다', async () => {
    redis.get.mockRejectedValue(
      new Error(`Unable to parse response body: {"result":"${BIRTH_DATE} ${BIRTH_TIME}`)
    )
    await cacheGet(KEY)

    expect(everythingLogged()).toContain('Unable to parse response body')
    expect(everythingLogged()).not.toContain(BIRTH_DATE)
  })

  it('생일을 고쳐 옛 캐시를 비울 때도 종류와 개수만 적는다', async () => {
    redis.scan.mockResolvedValue(['0', [KEY]])
    redis.del.mockResolvedValue(1)

    const count = await clearCacheByPattern(CacheInvalidationPatterns.sajuByBirthDate(BIRTH_DATE))

    expect(count).toBe(1)
    expect(everythingLogged()).toContain('saju:v*')
    expect(everythingLogged()).not.toContain(BIRTH_DATE)
  })

  it('부르는 쪽이 받는 값은 그대로다', async () => {
    redis.get.mockRejectedValue(clientError('get', KEY))
    redis.set.mockRejectedValue(clientError('set', KEY))
    redis.incrby.mockRejectedValue(clientError('incrby', KEY))

    expect(await cacheGet(KEY)).toBeNull()
    expect(await cacheSet(KEY, 1)).toBe(false)
    expect(await cacheSetNx(KEY, 'x', 60)).toBeNull()
    expect(await cacheIncrBy(KEY, 1, 60)).toBeNull()
  })
})

describe('cacheKeyKind', () => {
  const cases: Array<[string, string]> = [
    [KEY, KIND],
    [CacheKeys.natalChart(BIRTH_DATE, BIRTH_TIME, 39.74, -104.99, 'America/Denver'), 'natal:v'],
    ['ephe:transit:v3:2026-12-23T00:00:00Z:39.7400:-104.9900:America/Denver', 'ephe:transit:v3'],
    [CacheInvalidationPatterns.sajuByBirthDate(BIRTH_DATE), 'saju:v*'],
    ['social:lock:drafts:2026-12-23', 'social:lock:drafts'],
    ['winback:sent:c1a2b3c4d5e6f7g8h9i0j1k2l', 'winback:sent'],
    ['counselor:ctx:stable:7:e12:en:s:member:1987-03-14', 'counselor:ctx:stable'],
    ['someone@example.com:1.2.3.4', 'unknown'],
    ['1987-03-14', 'unknown'],
    ['', 'unknown'],
  ]

  for (const [key, kind] of cases) {
    it(`${kind} ← ${key.slice(0, 24) || '(빈 키)'}…`, () => {
      const got = cacheKeyKind(key)
      if (kind.endsWith(':v')) expect(got).toMatch(new RegExp(`^${kind}\\d+$`))
      else expect(got).toBe(kind)
    })
  }

  it('사람 이름이나 회원 번호처럼 긴 조각은 종류에 넣지 않는다', () => {
    expect(cacheKeyKind(`tarot:v1:${'a'.repeat(25)}:cXVlc3Rpb24=`)).toBe('tarot:v1')
    expect(cacheKeyKind(`winback:sent:${'a'.repeat(25)}`)).toBe('winback:sent')
  })
})
