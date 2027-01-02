// The cache module in memory, as far as the sales AI uses it. `down` is Redis that says no, `broken` the same for single
// keys, `hangs` Redis that never says anything. Values are copied as JSON, counters are plain numbers.
export const kept = new Map<string, string>()
export const redis = { down: false, hangs: false }
export const broken = new Set<string>()
/** What was written without expiry, with a time limit, or taken as a lock. */
export const expiry = new Map<string, number | null>()

const away = (key: string) => redis.down || broken.has(key)
const read = (key: string) => (kept.has(key) ? JSON.parse(kept.get(key) as string) : null)

export function emptyRedis() {
  kept.clear()
  broken.clear()
  expiry.clear()
  redis.down = false
  redis.hangs = false
}

const answers = {
  cacheGetManyResult: async (keys: string[]) =>
    keys.some(away) ? { hit: false, data: null } : { hit: true, data: keys.map(read) },
  cacheIncrBy: async (key: string, delta: number, seconds: number) => {
    if (away(key)) return null
    const next = Number(read(key) ?? 0) + Math.round(delta)
    kept.set(key, JSON.stringify(next))
    expiry.set(key, seconds > 0 ? seconds : null)
    return next
  },
  cacheSetNx: async (key: string, value: string, seconds: number) => {
    if (away(key)) return null
    if (kept.has(key)) return false
    kept.set(key, JSON.stringify(value))
    expiry.set(key, seconds)
    return true
  },
  cacheSetIfLocked: async (
    key: string,
    value: unknown,
    seconds: number | null,
    lock: { key: string; value: string }
  ) => {
    if (away(key)) return null
    if (kept.get(lock.key) !== JSON.stringify(lock.value)) return false
    kept.set(key, JSON.stringify(value))
    expiry.set(key, seconds)
    return true
  },
  cacheDelIfValue: async (key: string, value: string) => {
    if (away(key)) return null
    return kept.get(key) === JSON.stringify(value) && kept.delete(key)
  },
  cacheDel: async (key: string) => {
    if (away(key)) return false
    kept.delete(key)
    return true
  },
}

export const cacheFake = Object.fromEntries(
  Object.entries(answers).map(([name, answer]) => [
    name,
    (...args: never[]) =>
      redis.hangs
        ? new Promise(() => {})
        : (answer as (...args: never[]) => Promise<unknown>)(...args),
  ])
) as typeof answers
