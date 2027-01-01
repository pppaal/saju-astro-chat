// Just enough of the cache module to hold the book: values are copied, a lock is taken once, and it can be down.
export const store = new Map<string, string>()
export const redis = { down: false }
/** The same while it is down, and for every key that is told here. */
const away = (key: string) => redis.down || broken.has(key)
export const broken = new Set<string>()

export const cacheFake = {
  cacheGetManyResult: async (keys: string[]) =>
    keys.some(away)
      ? { hit: false, data: null }
      : {
          hit: true,
          data: keys.map((k) => (store.has(k) ? JSON.parse(store.get(k) as string) : null)),
        },
  cacheSetResult: async (key: string, value: unknown) => {
    if (away(key)) return { ok: false }
    store.set(key, JSON.stringify(value))
    return { ok: true }
  },
  cacheSetIfLocked: async (
    key: string,
    value: unknown,
    _seconds: number,
    lock: { key: string; value: string }
  ) => {
    if (away(key)) return null
    if (store.get(lock.key) !== JSON.stringify(lock.value)) return false
    store.set(key, JSON.stringify(value))
    return true
  },
  cacheSetNx: async (key: string, value: string) => {
    if (away(key)) return null
    if (store.has(key)) return false
    store.set(key, JSON.stringify(value))
    return true
  },
  cacheDelIfValue: async (key: string, value: string) =>
    store.get(key) === JSON.stringify(value) && store.delete(key),
}

const event = (type: string, data: object) =>
  `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`

/** An answer in the wire format of the service. */
export function answered(text: string, model: string, outputTokens = 3000, end = true): Response {
  const half = Math.floor(text.length / 2)
  return new Response(
    [
      event('message_start', {
        message: { model, usage: { input_tokens: 30_000, output_tokens: 1 } },
      }),
      event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
      event('ping', {}),
      event('content_block_delta', {
        index: 0,
        delta: { type: 'text_delta', text: text.slice(0, half) },
      }),
      event('content_block_delta', {
        index: 0,
        delta: { type: 'text_delta', text: text.slice(half) },
      }),
      ...(end
        ? [
            event('message_delta', {
              delta: { stop_reason: 'end_turn' },
              usage: { output_tokens: outputTokens },
            }),
            event('message_stop', {}),
          ]
        : []),
    ].join(''),
    { status: 200 }
  )
}
