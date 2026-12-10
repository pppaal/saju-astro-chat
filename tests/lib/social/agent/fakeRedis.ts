/**
 * 에이전트 테스트용 인메모리 Redis — '@/lib/cache/redis-cache' 의 쓰는 헬퍼만 흉내낸다.
 * vi.mock 팩토리에서 `createFakeRedisModule(fake)` 로 쓴다. 값은 JSON 왕복(structuredClone)으로
 * 저장해 호출자 객체와 참조를 공유하지 않는다 (실제 Redis 처럼).
 */

export interface FakeRedis {
  up: boolean
  /** 이 키에 대한 쓰기(set/setNx/incr/del)를 실패시킨다 */
  failWrites: Set<string>
  store: Map<string, unknown>
  ttls: Map<string, number>
  log: string[]
}

export function newFakeRedis(): FakeRedis {
  return { up: true, failWrites: new Set(), store: new Map(), ttls: new Map(), log: [] }
}

export function resetFakeRedis(f: FakeRedis): void {
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
}

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))

export function createFakeRedisModule(f: FakeRedis) {
  return {
    cacheGetManyResult: async (keys: string[]) => {
      f.log.push(`mget:${keys.join(',')}`)
      if (!f.up) return { hit: false, data: null }
      return { hit: true, data: keys.map((k) => (f.store.has(k) ? clone(f.store.get(k)) : null)) }
    },
    cacheGetResult: async (key: string) => {
      if (!f.up) return { hit: false, data: null }
      return f.store.has(key)
        ? { hit: true, data: clone(f.store.get(key)) }
        : { hit: false, data: null }
    },
    cacheGet: async (key: string) => (f.up && f.store.has(key) ? clone(f.store.get(key)) : null),
    cacheSet: async (key: string, value: unknown, ttl?: number) => {
      f.log.push(`set:${key}`)
      if (!f.up || f.failWrites.has(key)) return false
      f.store.set(key, clone(value))
      if (ttl) f.ttls.set(key, ttl)
      return true
    },
    cacheSetResult: async (key: string, value: unknown, ttl?: number) => {
      f.log.push(`set:${key}`)
      if (!f.up || f.failWrites.has(key)) return { ok: false }
      f.store.set(key, clone(value))
      if (ttl) f.ttls.set(key, ttl)
      return { ok: true }
    },
    cacheSetNx: async (key: string, value: unknown, ttl?: number) => {
      f.log.push(`setnx:${key}`)
      if (!f.up || f.failWrites.has(key)) return null
      if (f.store.has(key)) return false
      f.store.set(key, clone(value))
      if (ttl) f.ttls.set(key, ttl)
      return true
    },
    cacheDel: async (key: string) => {
      f.log.push(`del:${key}`)
      if (!f.up || f.failWrites.has(key)) return false
      f.store.delete(key)
      return true
    },
    cacheDelIfValue: async (key: string, value: string) => {
      f.log.push(`delifvalue:${key}`)
      if (!f.up || f.failWrites.has(key)) return null
      if (!f.store.has(key) || f.store.get(key) !== value) return false
      f.store.delete(key)
      return true
    },
    cacheIncrBy: async (key: string, delta: number, ttl?: number) => {
      if (!f.up || f.failWrites.has(key)) return null
      const v = Number(f.store.get(key) ?? 0) + Math.round(delta)
      f.store.set(key, v)
      if (ttl) f.ttls.set(key, ttl)
      return v
    },
    cacheMGetNumbersStrict: async (keys: string[]) =>
      f.up ? keys.map((k) => Number(f.store.get(k) ?? 0)) : null,
    cacheIncr: async (key: string, ttl?: number) => {
      if (!f.up || f.failWrites.has(key)) return null
      const v = Number(f.store.get(key) ?? 0) + 1
      f.store.set(key, v)
      if (ttl) f.ttls.set(key, ttl)
      return v
    },
    cacheMGetNumbers: async (keys: string[]) =>
      keys.map((k) => (f.up ? Number(f.store.get(k) ?? 0) : 0)),
  }
}
