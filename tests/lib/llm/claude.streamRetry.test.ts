/**
 * H8 (live hotfix) — one bounded retry when Anthropic answers 429/529/5xx before any token on the
 * streaming path.
 *
 * On origin/main a 529 (Overloaded) on the first streaming call surfaced straight to the user as a
 * failed turn (refunded, but the answer was lost). The non-streaming callClaude already retries
 * once. callClaudeStream now retries the first call once — after ~1.5 s, or the server's
 * retry-after up to 5 s — and only when nothing has streamed yet: a continuation call
 * (prefillAssistant = text already sent) never retries, and a stream that fails mid-way is not
 * retried either. The refund-on-failure path in claudeSSE is unchanged.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const ORIGINAL_FETCH = global.fetch

function anthropicSSE(text: string): Response {
  const ev = (type: string, data: unknown) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`
  const payload =
    ev('message_start', {
      type: 'message_start',
      message: { usage: { input_tokens: 1, output_tokens: 1 } },
    }) +
    ev('content_block_start', {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'text', text: '' },
    }) +
    ev('content_block_delta', {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text },
    }) +
    ev('content_block_stop', { type: 'content_block_stop', index: 0 }) +
    ev('message_delta', {
      type: 'message_delta',
      delta: { stop_reason: 'end_turn' },
      usage: { output_tokens: 5 },
    }) +
    ev('message_stop', { type: 'message_stop' })
  const enc = new TextEncoder()
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(enc.encode(payload))
        c.close()
      },
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } }
  )
}

function errorResponse(status: number, headers: Record<string, string> = {}): Response {
  return new Response(
    JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }),
    { status, headers: { 'content-type': 'application/json', ...headers } }
  )
}

async function readAll(stream: ReadableStream<string>): Promise<string> {
  const reader = stream.getReader()
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return out
    out += value
  }
}

describe('callClaudeStream — one retry before the first token (H8)', () => {
  const originalEnv = process.env
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    vi.resetModules()
    process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
    fetchMock = vi.fn()
    global.fetch = fetchMock as unknown as typeof fetch
    // Load the modules up front so the fake-timer steps below only measure the backoff.
    await import('@/lib/llm/claudeSSE')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    global.fetch = ORIGINAL_FETCH
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  const call = async (extra: Record<string, unknown> = {}) => {
    const { callClaudeStream } = await import('@/lib/llm/claude')
    return callClaudeStream({
      systemPrompt: 'SYS',
      userPrompt: 'Q',
      feature: 'counselor.realtime',
      ...extra,
    } as never)
  }

  it('529 then 200 → retries once after 1.5 s and streams the answer', async () => {
    fetchMock.mockResolvedValueOnce(errorResponse(529)).mockResolvedValueOnce(anthropicSSE('hello'))
    const p = call()
    await vi.advanceTimersByTimeAsync(1499)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    const stream = await p
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(await readAll(stream)).toBe('hello')
  })

  it.each([429, 500, 502, 503, 504])('%i is retried once', async (status) => {
    fetchMock.mockResolvedValueOnce(errorResponse(status)).mockResolvedValueOnce(anthropicSSE('ok'))
    const p = call()
    await vi.advanceTimersByTimeAsync(1500)
    expect(await readAll(await p)).toBe('ok')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('honours retry-after (seconds)', async () => {
    fetchMock
      .mockResolvedValueOnce(errorResponse(429, { 'retry-after': '3' }))
      .mockResolvedValueOnce(anthropicSSE('ok'))
    const p = call()
    await vi.advanceTimersByTimeAsync(2999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await p
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('caps a long retry-after at 5 s', async () => {
    fetchMock
      .mockResolvedValueOnce(errorResponse(529, { 'retry-after': '60' }))
      .mockResolvedValueOnce(anthropicSSE('ok'))
    const p = call()
    await vi.advanceTimersByTimeAsync(4999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await p
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('bounded: 529 twice → throws after exactly two requests', async () => {
    fetchMock.mockResolvedValue(errorResponse(529))
    const p = call()
    const settled = p.then(
      () => null,
      (e: Error) => e
    )
    await vi.advanceTimersByTimeAsync(1500)
    const err = await settled
    expect(err?.message).toMatch(/^Claude stream error: 529/)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('400 (not transient) → no retry', async () => {
    fetchMock.mockResolvedValue(errorResponse(400))
    await expect(call()).rejects.toThrow(/Claude stream error: 400/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a continuation call (text already streamed) is never retried', async () => {
    fetchMock.mockResolvedValue(errorResponse(529))
    await expect(call({ prefillAssistant: 'already sent text' })).rejects.toThrow(
      /Claude stream error: 529/
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('an abort during the backoff stops the retry', async () => {
    fetchMock.mockResolvedValue(errorResponse(529))
    const ac = new AbortController()
    const p = call({ abortSignal: ac.signal })
    const settled = p.then(
      () => null,
      (e: Error) => e
    )
    await vi.advanceTimersByTimeAsync(500)
    ac.abort()
    await vi.advanceTimersByTimeAsync(2000)
    expect(await settled).toBeInstanceOf(Error)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

// Review follow-up: the retry used to re-arm the first-token timer after the backoff, so the wait
// before the first token could reach T + delay + timeoutMs (T = when the 5xx arrived). On the
// money routes that abort, and the refund behind it, could then land after the platform's
// maxDuration kill: one charge, no answer, no refund. The deadline is now the original one.
describe('callClaudeStream — the retry keeps the original first-token deadline (H8)', () => {
  const originalEnv = process.env
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    vi.resetModules()
    process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
    fetchMock = vi.fn()
    global.fetch = fetchMock as unknown as typeof fetch
    await import('@/lib/llm/claudeSSE')
    // Date too: the retry decision measures how much of the budget the first attempt used.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    global.fetch = ORIGINAL_FETCH
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  const call = async (extra: Record<string, unknown> = {}) => {
    const { callClaudeStream } = await import('@/lib/llm/claude')
    return callClaudeStream({
      systemPrompt: 'SYS',
      userPrompt: 'Q',
      feature: 'compatibility.counselor',
      ...extra,
    } as never)
  }
  /** A response that arrives after `ms` (fake timers). */
  const after = (ms: number, res: Response) =>
    new Promise<Response>((resolve) => setTimeout(() => resolve(res), ms))
  /** A request that never answers until it is aborted. */
  const hang = (_url: string, init: { signal: AbortSignal }) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal.addEventListener('abort', () =>
        reject(new DOMException('The operation was aborted.', 'AbortError'))
      )
    })

  it('504 at 3 s, the retry hangs → aborts at timeoutMs (20 s), not 3 + 1.5 + 20 s', async () => {
    fetchMock.mockImplementationOnce(() => after(3000, errorResponse(504))).mockImplementation(hang)
    const settled = call({ timeoutMs: 20000 }).then(
      () => null,
      (e: Error) => e
    )
    let done = false
    void settled.then(() => (done = true))
    await vi.advanceTimersByTimeAsync(4500)
    expect(fetchMock).toHaveBeenCalledTimes(2) // the retry did go out
    await vi.advanceTimersByTimeAsync(20000 - 4500 - 1)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    const err = await settled
    expect(err).toBeInstanceOf(Error)
    expect(err?.name).toBe('AbortError')
  })

  it('a 5xx that took longer than 5 s is not retried (fails at once, as before H8)', async () => {
    fetchMock.mockImplementationOnce(() => after(6000, errorResponse(504)))
    const settled = call({ timeoutMs: 80000 }).then(
      () => null,
      (e: Error) => e
    )
    await vi.advanceTimersByTimeAsync(6000)
    const err = await settled
    expect(err?.message).toMatch(/^Claude stream error: 504/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('no retry when less than 10 s of the first-token budget would be left after the backoff', async () => {
    fetchMock.mockResolvedValueOnce(errorResponse(529, { 'retry-after': '4' }))
    // 15 s budget − 0 s used − 4 s wait = 11 s left → retried
    // 14 s budget − 0 s used − 4 s wait = 10 s left → retried (the floor is inclusive)
    // 13 s budget − 0 s used − 4 s wait =  9 s left → not retried
    const err = await call({ timeoutMs: 13000 }).then(
      () => null,
      (e: Error) => e
    )
    expect(err?.message).toMatch(/^Claude stream error: 529/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('enough budget left → still retried once', async () => {
    fetchMock
      .mockResolvedValueOnce(errorResponse(529, { 'retry-after': '4' }))
      .mockResolvedValueOnce(anthropicSSE('ok'))
    const p = call({ timeoutMs: 14000 })
    await vi.advanceTimersByTimeAsync(4000)
    expect(await readAll(await p)).toBe('ok')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('streamClaudeAsSSE — retry is invisible to the client; refund path unchanged (H8)', () => {
  const originalEnv = process.env
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    vi.resetModules()
    process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
    fetchMock = vi.fn()
    global.fetch = fetchMock as unknown as typeof fetch
    // Load the modules up front so the fake-timer steps below only measure the backoff.
    await import('@/lib/llm/claudeSSE')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    global.fetch = ORIGINAL_FETCH
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  async function sse(onFailure: () => void) {
    const { streamClaudeAsSSE } = await import('@/lib/llm/claudeSSE')
    const resP = streamClaudeAsSSE({
      systemPrompt: 'SYS',
      userPrompt: 'Q',
      feature: 'counselor.realtime',
      enableContinuation: true,
      keepGeneratingOnDisconnect: true,
      onFailure,
    } as never)
    const textP = resP.then((r) => r.text())
    await vi.advanceTimersByTimeAsync(1500)
    return textP
  }

  it('529 then 200 → the client gets the answer, no refund', async () => {
    fetchMock.mockResolvedValueOnce(errorResponse(529)).mockResolvedValueOnce(anthropicSSE('hi'))
    const onFailure = vi.fn()
    const body = await sse(onFailure)
    expect(body).toContain('"content":"hi"')
    expect(body).not.toContain('"error"')
    expect(onFailure).not.toHaveBeenCalled()
  })

  it('529 twice → error frame and exactly one refund (unchanged path)', async () => {
    fetchMock.mockResolvedValue(errorResponse(529))
    const onFailure = vi.fn()
    const body = await sse(onFailure)
    expect(body).toMatch(/"done":true,"error":"Claude stream error: 529/)
    expect(onFailure).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
