/**
 * callClaude / callClaudeStream — Anthropic Messages API client.
 *
 * Covers the HTTP (non-streaming) path and the SSE streaming path that the
 * existing suite leaves uncovered:
 *   - callClaude: success + usage parsing, missing API key, non-OK status,
 *     malformed JSON body, cachedUserContext / priorTurns request shaping.
 *   - callClaudeStream: missing API key, non-OK status, SSE token assembly,
 *     stop_reason → onStreamComplete callback, malformed SSE tolerance,
 *     prefillAssistant, pre-aborted external signal, fetch throwing.
 *
 * fetch is mocked. callClaude goes through fetchWithRetry (which calls the
 * global fetch), callClaudeStream calls fetch directly — both resolve to the
 * mocked global.fetch here. Streaming responses return a Response whose body
 * is a ReadableStream emitting `data: {...}\n\n` SSE chunks.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const ORIGINAL_FETCH = global.fetch

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** Build a streaming Response whose body emits the given SSE event objects. */
function sseResponse(events: unknown[], status = 200): Response {
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const ev of events) {
        const chunk = typeof ev === 'string' ? ev : `data: ${JSON.stringify(ev)}\n\n`
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })
  return new Response(body, { status, headers: { 'content-type': 'text/event-stream' } })
}

/** Drain a ReadableStream<string> into a single concatenated string. */
async function collectStream(stream: ReadableStream<string>): Promise<string> {
  const reader = stream.getReader()
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    out += value
  }
  return out
}

describe('callClaude (non-streaming HTTP)', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  })

  afterEach(() => {
    global.fetch = ORIGINAL_FETCH
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  it('throws when ANTHROPIC_API_KEY is missing', async () => {
    delete process.env.ANTHROPIC_API_KEY
    const { callClaude } = await import('@/lib/llm/claude')
    await expect(callClaude({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      'ANTHROPIC_API_KEY is not set'
    )
  })

  it('returns text + usage on a successful response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        content: [{ type: 'text', text: '안녕하세요' }],
        usage: {
          input_tokens: 100,
          output_tokens: 20,
          cache_read_input_tokens: 50,
          cache_creation_input_tokens: 10,
        },
      })
    )
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    const result = await callClaude({ systemPrompt: 's', userPrompt: 'u' })

    expect(result.text).toBe('안녕하세요')
    expect(result.inputTokens).toBe(100)
    expect(result.outputTokens).toBe(20)
    expect(result.cacheReadTokens).toBe(50)
    expect(result.cacheCreateTokens).toBe(10)
  })

  it('sends the API key, version, and cache beta headers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ content: [{ type: 'text', text: 'ok' }] }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ systemPrompt: 's', userPrompt: 'u' })

    const [, init] = fetchMock.mock.calls[0]
    expect(init.method).toBe('POST')
    expect(init.headers['x-api-key']).toBe('test-key')
    expect(init.headers['anthropic-version']).toBe('2023-06-01')
    expect(init.headers['anthropic-beta']).toContain('extended-cache-ttl')
  })

  it('marks the system prompt with cache_control and uses defaults', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ content: [{ type: 'text', text: 'ok' }] }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ systemPrompt: 'SYS', userPrompt: 'u' })

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.model).toBe('claude-haiku-4-5-20251001')
    expect(body.max_tokens).toBe(1500)
    expect(body.temperature).toBe(0.7)
    expect(body.system[0].text).toBe('SYS')
    expect(body.system[0].cache_control).toMatchObject({ type: 'ephemeral', ttl: '1h' })
    // No cachedUserContext → single string user content.
    expect(body.messages).toEqual([{ role: 'user', content: 'u' }])
  })

  it('honors explicit model / maxTokens / temperature', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ content: [{ type: 'text', text: 'ok' }] }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude, PREMIUM_CLAUDE_MODEL } = await import('@/lib/llm/claude')
    await callClaude({
      systemPrompt: 's',
      userPrompt: 'u',
      model: PREMIUM_CLAUDE_MODEL,
      maxTokens: 4000,
      temperature: 0.2,
    })

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.model).toBe('claude-sonnet-4-6')
    expect(body.max_tokens).toBe(4000)
    expect(body.temperature).toBe(0.2)
  })

  it('sends output_config.effort (no temperature, no thinking field) only for the counselor policy', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => jsonResponse({ content: [{ type: 'text', text: 'ok' }] }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({
      systemPrompt: 's',
      userPrompt: 'u',
      feature: 'counselor.realtime',
      temperature: 0.7,
    })
    await callClaude({ systemPrompt: 's', userPrompt: 'u' })

    const [counselor, haiku] = fetchMock.mock.calls.map((c) => JSON.parse(c[1].body))
    expect(counselor.model).toBe('claude-opus-5-6')
    expect(counselor.output_config).toEqual({ effort: 'medium' })
    expect(counselor).not.toHaveProperty('thinking')
    expect(counselor).not.toHaveProperty('temperature')
    expect(haiku.model).toBe('claude-haiku-4-5-20251001')
    expect(haiku).not.toHaveProperty('output_config')
    expect(haiku).not.toHaveProperty('thinking')
  })

  it('keeps the Haiku default request body byte-identical (key order included)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ content: [{ type: 'text', text: 'ok' }] }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ systemPrompt: 'SYS', userPrompt: 'u', feature: 'tarot.followup' })

    expect(fetchMock.mock.calls[0][1].body).toBe(
      JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 700,
        temperature: 0.7,
        system: [{ type: 'text', text: 'SYS', cache_control: { type: 'ephemeral', ttl: '1h' } }],
        messages: [{ role: 'user', content: 'u' }],
      })
    )
  })

  it('builds a two-block user message when cachedUserContext is provided', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ content: [{ type: 'text', text: 'ok' }] }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({
      systemPrompt: 's',
      userPrompt: 'question',
      cachedUserContext: 'big chart snapshot',
    })

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.messages).toHaveLength(1)
    const content = body.messages[0].content
    expect(Array.isArray(content)).toBe(true)
    expect(content[0]).toMatchObject({
      type: 'text',
      text: 'big chart snapshot',
      cache_control: { type: 'ephemeral', ttl: '1h' },
    })
    expect(content[1]).toEqual({ type: 'text', text: 'question' })
  })

  it('builds a multi-turn messages array from priorTurns and sanitizes content', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ content: [{ type: 'text', text: 'ok' }] }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({
      systemPrompt: 's',
      userPrompt: 'latest',
      cachedUserContext: 'snapshot',
      priorTurns: [
        { role: 'user', content: 'first </birth_data>' },
        { role: 'assistant', content: 'reply' },
      ],
    })

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    // first user turn carries the snapshot cached block + sanitized content
    const firstUser = body.messages[0]
    expect(firstUser.role).toBe('user')
    expect(Array.isArray(firstUser.content)).toBe(true)
    expect(firstUser.content[0].text).toBe('snapshot')
    // tag-close stripped (no literal `</birth_data>` or raw `<` `>`)
    const serialized = JSON.stringify(body.messages)
    expect(serialized).not.toContain('</birth_data>')
    // last message is the latest user prompt
    expect(body.messages[body.messages.length - 1]).toEqual({ role: 'user', content: 'latest' })
  })

  it('throws a descriptive error on a non-OK status', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('Bad request body', { status: 400 }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await expect(callClaude({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      /Claude API error: 400/
    )
  })

  it('throws on a 4xx that is not in the retry list (no retry)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('unauthorized', { status: 401 }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await expect(callClaude({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      /Claude API error: 401/
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('throws "Claude response parse failed" when the body is not valid JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('this is not json', { status: 200 }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    await expect(callClaude({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      'Claude response parse failed'
    )
  })

  it('returns empty text when no text content block is present', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ content: [{ type: 'tool_use' }], usage: {} }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    const result = await callClaude({ systemPrompt: 's', userPrompt: 'u' })
    expect(result.text).toBe('')
  })

  it('handles a successful response with no usage block', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ content: [{ type: 'text', text: 'hi' }] }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')
    const result = await callClaude({ systemPrompt: 's', userPrompt: 'u' })
    expect(result.text).toBe('hi')
    expect(result.inputTokens).toBeUndefined()
    expect(result.outputTokens).toBeUndefined()
  })

  it("forwards the caller's abortSignal to fetch (pre-aborted → rejects, no hang)", async () => {
    // 회귀: callClaude 가 abortSignal 을 무시해, 클라이언트가 끊겨도 비-스트리밍
    // 호출이 끝까지 진행되며 출력 토큰이 청구됐다. signal 이 fetch 로 전달되는지
    // 검증 — 이미 abort 된 signal 이면 합쳐진 signal 도 abort 되어 fetch 가 거부.
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.signal?.aborted) {
        return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
      }
      return Promise.resolve(jsonResponse({ content: [{ type: 'text', text: 'hi' }] }))
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const ac = new AbortController()
    ac.abort()
    const { callClaude } = await import('@/lib/llm/claude')
    await expect(
      callClaude({ systemPrompt: 's', userPrompt: 'u', abortSignal: ac.signal })
    ).rejects.toThrow()
    // fetch 에 signal 이 실려 전달됐다.
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
  })
})

describe('callClaudeStream (SSE streaming)', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  })

  afterEach(() => {
    global.fetch = ORIGINAL_FETCH
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  it('throws when ANTHROPIC_API_KEY is missing', async () => {
    delete process.env.ANTHROPIC_API_KEY
    const { callClaudeStream } = await import('@/lib/llm/claude')
    await expect(callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      'ANTHROPIC_API_KEY is not set'
    )
  })

  it('assembles text_delta tokens in order', async () => {
    const events = [
      { type: 'message_start', message: { usage: { input_tokens: 30 } } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: '안' } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: '녕' } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: '하세요' } },
      { type: 'message_delta', usage: { output_tokens: 5 }, delta: { stop_reason: 'end_turn' } },
      'data: [DONE]\n\n',
    ]
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(events))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })
    const text = await collectStream(stream)

    expect(text).toBe('안녕하세요')
  })

  it('sets stream:true and streaming defaults in the request body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })
    await collectStream(stream)

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.stream).toBe(true)
    expect(body.max_tokens).toBe(2000)
    expect(body.model).toBe('claude-haiku-4-5-20251001')
  })

  it('invokes onStreamComplete with the captured stop_reason', async () => {
    const events = [
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'x' } },
      { type: 'message_delta', usage: { output_tokens: 1 }, delta: { stop_reason: 'max_tokens' } },
    ]
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(events))
    global.fetch = fetchMock as unknown as typeof fetch

    const onStreamComplete = vi.fn()
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({
      systemPrompt: 's',
      userPrompt: 'u',
      onStreamComplete,
    })
    await collectStream(stream)

    expect(onStreamComplete).toHaveBeenCalledTimes(1)
    expect(onStreamComplete.mock.calls[0][0]).toMatchObject({ stopReason: 'max_tokens' })
  })

  it('reports stopReason null when no message_delta arrives', async () => {
    const events = [{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'a' } }]
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(events))
    global.fetch = fetchMock as unknown as typeof fetch

    const onStreamComplete = vi.fn()
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({ systemPrompt: 's', userPrompt: 'u', onStreamComplete })
    await collectStream(stream)

    expect(onStreamComplete.mock.calls[0][0]).toMatchObject({ stopReason: null })
  })

  it('a throwing onStreamComplete never breaks the stream', async () => {
    const events = [{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'a' } }]
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(events))
    global.fetch = fetchMock as unknown as typeof fetch

    const onStreamComplete = vi.fn(() => {
      throw new Error('callback boom')
    })
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({ systemPrompt: 's', userPrompt: 'u', onStreamComplete })

    await expect(collectStream(stream)).resolves.toBe('a')
    expect(onStreamComplete).toHaveBeenCalledTimes(1)
  })

  it('tolerates malformed SSE JSON and lines without a data: prefix', async () => {
    const events = [
      'event: ping\n\n', // no data line → skipped
      'data: {not valid json}\n\n', // malformed → skipped
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'good' } },
    ]
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(events))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })
    expect(await collectStream(stream)).toBe('good')
  })

  it('skips empty text_delta payloads', async () => {
    const events = [
      { type: 'content_block_delta', delta: { type: 'text_delta', text: '' } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'real' } },
    ]
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(events))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })
    expect(await collectStream(stream)).toBe('real')
  })

  it('throws "Claude stream error" on a non-OK response', async () => {
    // 400 is not transient → no retry (429/529/5xx retry once — see claude.streamRetry.test.ts).
    const fetchMock = vi.fn().mockResolvedValue(new Response('boom', { status: 400 }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    await expect(callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      /Claude stream error: 400/
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('throws when the response has no body', async () => {
    // A 204-style response with null body still reaches the `!response.body` guard.
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    await expect(callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      /Claude stream error/
    )
  })

  it('appends prefillAssistant as a trailing assistant turn', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({
      systemPrompt: 's',
      userPrompt: 'u',
      prefillAssistant: '계속 이어서',
    })
    await collectStream(stream)

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    const last = body.messages[body.messages.length - 1]
    expect(last).toEqual({ role: 'assistant', content: '계속 이어서' })
  })

  // The counselor model rejects a trailing assistant prefill with a 400.
  // The continuation must go out as assistant(partial) + user(continue instruction).
  it('sends continuation as assistant + user turn for a model without prefill support', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream, CONTINUATION_USER_INSTRUCTION } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({
      systemPrompt: 's',
      userPrompt: 'u',
      feature: 'counselor.realtime',
      prefillAssistant: 'partial answer',
    })
    await collectStream(stream)

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.model).toBe('claude-opus-5-6')
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('thinking')
    const n = body.messages.length
    expect(body.messages[n - 2]).toEqual({ role: 'assistant', content: 'partial answer' })
    expect(body.messages[n - 1]).toEqual({ role: 'user', content: CONTINUATION_USER_INSTRUCTION })
    expect(body.messages[n - 1].role).toBe('user')
  })

  it('keeps messages ending with the user prompt when no prefill is given (counselor)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({
      systemPrompt: 's',
      userPrompt: 'u',
      feature: 'counselor.realtime',
    })
    await collectStream(stream)

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.messages).toEqual([{ role: 'user', content: 'u' }])
  })

  it('sends output_config.effort for the counselor policy only', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    await collectStream(
      await callClaudeStream({ systemPrompt: 's', userPrompt: 'u', feature: 'counselor.realtime' })
    )
    await collectStream(
      await callClaudeStream({ systemPrompt: 's', userPrompt: 'u', feature: 'tarot.interpret' })
    )
    await collectStream(await callClaudeStream({ systemPrompt: 's', userPrompt: 'u' }))

    const [counselor, haikuFeature, haikuDefault] = fetchMock.mock.calls.map((c) =>
      JSON.parse(c[1].body)
    )
    expect(counselor.output_config).toEqual({ effort: 'medium' })
    // Haiku 4.5 rejects `effort` — it must never be sent there.
    expect(haikuFeature.model).toBe('claude-haiku-4-5-20251001')
    expect(haikuFeature).not.toHaveProperty('output_config')
    expect(haikuDefault).not.toHaveProperty('output_config')
  })

  it('does not send effort/thinking when an explicit Haiku model overrides the counselor policy', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    await collectStream(
      await callClaudeStream({
        systemPrompt: 's',
        userPrompt: 'u',
        feature: 'counselor.realtime',
        model: 'claude-haiku-4-5-20251001',
        prefillAssistant: 'partial',
      })
    )
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body).not.toHaveProperty('output_config')
    // between_tools is accepted by one model only; any other model would 400.
    expect(body).not.toHaveProperty('thinking')
    // The HAIKU policy model accepts sampling params — the caller's default temperature is kept.
    expect(body.temperature).toBe(0.7)
    // Haiku 4.5 still accepts a real prefill — unchanged behaviour.
    expect(body.messages[body.messages.length - 1]).toEqual({
      role: 'assistant',
      content: 'partial',
    })
  })

  it('aborts the upstream fetch when the external signal is already aborted', async () => {
    const fetchMock = vi.fn().mockImplementation((_url: string, init: RequestInit) => {
      // The internal AbortController should already be aborted because the
      // external signal was aborted before fetch was called.
      if (init.signal?.aborted) {
        return Promise.reject(new DOMException('Aborted', 'AbortError'))
      }
      return Promise.resolve(sseResponse([]))
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const ctrl = new AbortController()
    ctrl.abort()

    const { callClaudeStream } = await import('@/lib/llm/claude')
    await expect(
      callClaudeStream({ systemPrompt: 's', userPrompt: 'u', abortSignal: ctrl.signal })
    ).rejects.toThrow(/Aborted/)
  })

  it('propagates a fetch rejection (network error) to the caller', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    await expect(callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })).rejects.toThrow(
      'network down'
    )
  })

  it('handles SSE events split across chunk boundaries', async () => {
    // Emit a single SSE event byte-fragmented to exercise the buffer reassembly.
    const encoder = new TextEncoder()
    const full = `data: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'split' } })}\n\n`
    const mid = Math.floor(full.length / 2)
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(full.slice(0, mid)))
        controller.enqueue(encoder.encode(full.slice(mid)))
        controller.close()
      },
    })
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })
    expect(await collectStream(stream)).toBe('split')
  })

  it('surfaces a mid-stream Anthropic `error` event instead of silently truncating', async () => {
    // 회귀: SSE `event: error`(overloaded 등)가 어떤 분기에도 안 걸려 무음 누락 →
    // 잘린 답이 정상 완료처럼 끝나 과금됐다. 이제 stream 이 error 로 끝나야 한다.
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        { type: 'content_block_delta', delta: { type: 'text_delta', text: 'partial' } },
        { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } },
      ])
    )
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({ systemPrompt: 's', userPrompt: 'u' })
    await expect(collectStream(stream)).rejects.toThrow(/Claude stream error.*overloaded/i)
  })
})

/**
 * Counselor model switch — the exact request bodies the two counselor routes send
 * (destiny `counselor.realtime`, compat `compatibility.counselor`), plus the SSE
 * guarantees the switch relies on: thinking/signature deltas never reach the user,
 * and a refusal stop is logged without any continuation or extra request.
 * No API key is used: the bodies are asserted byte-for-byte instead.
 */
describe('counselor model switch — request bodies and SSE handling', () => {
  const originalEnv = process.env
  const CC = { type: 'ephemeral', ttl: '1h' }

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  })

  afterEach(() => {
    global.fetch = ORIGINAL_FETCH
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  /** SSE chunk in the real wire framing (`event:` line + `data:` line). */
  function wireEvent(ev: { type: string } & Record<string, unknown>): string {
    return `event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`
  }

  it('destiny counselor: exact streaming body (no temperature, no thinking field, effort medium, fallback, cache breakpoints)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    // Same option shape as src/app/api/counselor/realtime/route.ts.
    await collectStream(
      await callClaudeStream({
        systemPrompt: 'SYS',
        userPrompt: 'q2',
        cachedUserContext: 'CTX',
        priorTurns: [
          { role: 'user', content: 'q1' },
          { role: 'assistant', content: 'a1' },
        ],
        feature: 'counselor.realtime',
        maxTokens: 10000,
        temperature: 0.7,
        label: 'counselor.realtime',
      })
    )

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.headers['anthropic-version']).toBe('2023-06-01')
    expect(init.headers['anthropic-beta']).toBe(
      'extended-cache-ttl-2025-04-11,server-side-fallback-2026-07-01'
    )
    expect(init.body).toBe(
      JSON.stringify({
        model: 'claude-opus-5-6',
        max_tokens: 10000,
        output_config: { effort: 'medium' },
        stream: true,
        system: [{ type: 'text', text: 'SYS', cache_control: CC }],
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'CTX', cache_control: CC },
              { type: 'text', text: 'q1' },
            ],
          },
          { role: 'assistant', content: [{ type: 'text', text: 'a1', cache_control: CC }] },
          { role: 'user', content: 'q2' },
        ],
        fallbacks: 'default',
      })
    )
    const body = JSON.parse(init.body)
    // Thinking cannot be turned off on this tier: any off value, and any sampling field, is a 400.
    for (const k of ['temperature', 'top_p', 'top_k', 'thinking']) {
      expect(body).not.toHaveProperty(k)
    }
    // No assistant prefill: the conversation ends on a user turn.
    expect(body.messages[body.messages.length - 1].role).toBe('user')
    // ≤ 4 cache breakpoints (system + context + last prior turn).
    expect(init.body.match(/"cache_control"/g)).toHaveLength(3)
  })

  it('compat counselor: same shape, output cap 32000 (route value passes through, larger is clamped)', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    for (const maxTokens of [10000, 32000, 40000]) {
      await collectStream(
        await callClaudeStream({
          systemPrompt: 'SYS',
          userPrompt: 'u',
          cachedUserContext: 'PAIR',
          feature: 'compatibility.counselor',
          maxTokens,
          temperature: 0.7,
          timeoutMs: 80000,
        })
      )
    }
    const bodies = fetchMock.mock.calls.map((c) => JSON.parse(c[1].body))
    expect(bodies.map((b) => b.max_tokens)).toEqual([10000, 32000, 32000])
    for (const b of bodies) {
      expect(b.model).toBe('claude-opus-5-6')
      expect(b.output_config).toEqual({ effort: 'medium' })
      expect(b).not.toHaveProperty('thinking')
      expect(b).not.toHaveProperty('temperature')
      expect(b.messages[b.messages.length - 1].role).toBe('user')
    }
  })

  it('destiny counselor: an output request above the policy cap is clamped to 32000', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    await collectStream(
      await callClaudeStream({
        systemPrompt: 's',
        userPrompt: 'u',
        feature: 'counselor.realtime',
        maxTokens: 39999,
      })
    )
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).max_tokens).toBe(32000)
  })

  it('an explicit legacy-model override keeps the pre-switch body byte-for-byte', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream, PREMIUM_CLAUDE_MODEL } = await import('@/lib/llm/claude')
    await collectStream(
      await callClaudeStream({
        systemPrompt: 'SYS',
        userPrompt: 'u',
        feature: 'counselor.realtime',
        model: PREMIUM_CLAUDE_MODEL,
        maxTokens: 3500,
        temperature: 0.7,
      })
    )
    expect(fetchMock.mock.calls[0][1].body).toBe(
      JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 3500,
        temperature: 0.7,
        output_config: { effort: 'medium' },
        stream: true,
        system: [{ type: 'text', text: 'SYS', cache_control: CC }],
        messages: [{ role: 'user', content: 'u' }],
      })
    )
  })

  it('sends between_tools only when the policy turns thinking off (explicit model, default policy → omitted)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([]))
    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaudeStream } = await import('@/lib/llm/claude')
    await collectStream(
      await callClaudeStream({ systemPrompt: 's', userPrompt: 'u', model: 'claude-sonnet-5-5' })
    )
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.model).toBe('claude-sonnet-5-5')
    expect(body).not.toHaveProperty('thinking')
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('output_config')
  })

  it('forwards only text deltas: thinking blocks, thinking_delta and signature_delta never reach the user', async () => {
    const events = [
      wireEvent({ type: 'message_start', message: { usage: { input_tokens: 40 } } }),
      wireEvent({
        type: 'content_block_start',
        index: 0,
        content_block: { type: 'thinking', thinking: '' },
      }),
      wireEvent({
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'thinking_delta', thinking: 'SECRET-REASONING' },
      }),
      // A non-text delta is dropped by its type even if it carries a `text` field.
      wireEvent({
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'thinking_delta', thinking: '', text: 'LEAK' },
      }),
      wireEvent({
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'signature_delta', signature: 'SIG==' },
      }),
      wireEvent({ type: 'content_block_stop', index: 0 }),
      wireEvent({
        type: 'content_block_start',
        index: 1,
        content_block: { type: 'text', text: '' },
      }),
      wireEvent({
        type: 'content_block_delta',
        index: 1,
        delta: { type: 'text_delta', text: 'Hello' },
      }),
      wireEvent({ type: 'ping' }),
      wireEvent({
        type: 'content_block_delta',
        index: 1,
        delta: { type: 'text_delta', text: ' world' },
      }),
      wireEvent({ type: 'content_block_stop', index: 1 }),
      wireEvent({
        type: 'message_delta',
        delta: { stop_reason: 'end_turn' },
        usage: { output_tokens: 9 },
      }),
      wireEvent({ type: 'message_stop' }),
    ]
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(events))
    global.fetch = fetchMock as unknown as typeof fetch

    const onStreamComplete = vi.fn()
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const text = await collectStream(
      await callClaudeStream({
        systemPrompt: 's',
        userPrompt: 'u',
        feature: 'counselor.realtime',
        onStreamComplete,
      })
    )
    expect(text).toBe('Hello world')
    expect(onStreamComplete).toHaveBeenCalledWith({
      stopReason: 'end_turn',
      usage: { input: 40, output: 9, cacheRead: 0, cacheWrite: 0 },
    })
  })

  it('logs a refusal stop with its category and reports stopReason "refusal" (no extra request)', async () => {
    const { logger } = await import('@/lib/logger')
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const events = [
      wireEvent({ type: 'message_start', message: { usage: { input_tokens: 40 } } }),
      wireEvent({
        type: 'message_delta',
        delta: {
          stop_reason: 'refusal',
          stop_details: { type: 'refusal', category: 'general_harms', explanation: null },
        },
        usage: { output_tokens: 0 },
      }),
      wireEvent({ type: 'message_stop' }),
    ]
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(events))
    global.fetch = fetchMock as unknown as typeof fetch

    const onStreamComplete = vi.fn()
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const text = await collectStream(
      await callClaudeStream({
        systemPrompt: 's',
        userPrompt: 'u',
        feature: 'counselor.realtime',
        label: 'counselor.realtime',
        onStreamComplete,
      })
    )
    expect(text).toBe('')
    expect(onStreamComplete.mock.calls[0][0]).toMatchObject({ stopReason: 'refusal' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(
      '[counselor.realtime] Claude stream refusal',
      expect.objectContaining({ model: 'claude-opus-5-6', category: 'general_harms' })
    )
  })
})

describe('cost metrics (claude.cost.usd_micro)', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  })

  afterEach(() => {
    global.fetch = ORIGINAL_FETCH
    process.env = originalEnv
    vi.doUnmock('@/lib/metrics/index')
    vi.restoreAllMocks()
  })

  it('prices 1h cache writes, 5m cache writes and cache reads per model', async () => {
    const { calculateUsdCost } = await import('@/lib/llm/claude')
    // counselor-model row: $2 in · $10 out · $0.10 read · $4 1h write · 5m write = $2.50.
    const usd = calculateUsdCost('claude-sonnet-5-5', {
      input_tokens: 1_000_000,
      output_tokens: 100_000,
      cache_read_input_tokens: 1_000_000,
      cache_creation_input_tokens: 2_000_000,
      cache_creation: {
        ephemeral_5m_input_tokens: 1_000_000,
        ephemeral_1h_input_tokens: 1_000_000,
      },
    })
    expect(usd).toBeCloseTo(2 + 1 + 0.1 + 2.5 + 4, 6)
    // No TTL breakdown → all writes priced as 1h (every cache_control here is 1h).
    expect(
      calculateUsdCost('claude-sonnet-5-5', { cache_creation_input_tokens: 1_000_000 })
    ).toBeCloseTo(4, 6)
    expect(calculateUsdCost('claude-sonnet-5-5', undefined)).toBe(0)
  })

  it('the streaming path records usd_micro, including the 1h cache write', async () => {
    const recordCounter = vi.fn()
    vi.doMock('@/lib/metrics/index', () => ({ recordCounter, recordExternalCall: vi.fn() }))
    const events = [
      {
        type: 'message_start',
        message: {
          usage: {
            input_tokens: 1000,
            cache_read_input_tokens: 2000,
            cache_creation_input_tokens: 5000,
            cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 5000 },
          },
        },
      },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } },
      { type: 'message_delta', usage: { output_tokens: 900 }, delta: { stop_reason: 'end_turn' } },
    ]
    global.fetch = vi.fn().mockResolvedValue(sseResponse(events)) as unknown as typeof fetch
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({
      systemPrompt: 's',
      userPrompt: 'u',
      feature: 'counselor.realtime',
    })
    await collectStream(stream)
    const usd = recordCounter.mock.calls.find((c) => c[0] === 'claude.cost.usd_micro')
    expect(usd).toBeDefined()
    const model = (usd![2] as { model: string }).model
    // 1000×in + 900×out + 2000×read + 5000×1h-write at that model's prices.
    const { calculateUsdCost } = await import('@/lib/llm/claude')
    const expected = calculateUsdCost(model, {
      input_tokens: 1000,
      output_tokens: 900,
      cache_read_input_tokens: 2000,
      cache_creation: { ephemeral_1h_input_tokens: 5000 },
    })
    expect(usd![1]).toBe(Math.round(expected * 1_000_000))
    // $4 in · $20 out · $0.20 read · $8 1h write.
    expect(model).toBe('claude-opus-5-6')
    expect(usd![1]).toBe(4_000 + 18_000 + 400 + 40_000)
  })

  it('a counselor turn answered by a fallback model is priced per attempt, each at its own model', async () => {
    const recordCounter = vi.fn()
    vi.doMock('@/lib/metrics/index', () => ({ recordCounter, recordExternalCall: vi.fn() }))
    const start = {
      type: 'message_start',
      message: { model: 'claude-opus-4-8', usage: { input_tokens: 1000 } },
    }
    const text = { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } }
    const stop = (usage: Record<string, unknown>) => ({
      type: 'message_delta',
      usage,
      delta: { stop_reason: 'end_turn' },
    })
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const cost = async (
      usage: Record<string, unknown>,
      feature: 'counselor.realtime' | 'default'
    ) => {
      recordCounter.mockClear()
      global.fetch = vi
        .fn()
        .mockResolvedValue(sseResponse([start, text, stop(usage)])) as unknown as typeof fetch
      await collectStream(await callClaudeStream({ systemPrompt: 's', userPrompt: 'u', feature }))
      return recordCounter.mock.calls.find((c) => c[0] === 'claude.cost.usd_micro')![1]
    }
    const iterations = [
      { type: 'message', model: 'claude-opus-5-6', input_tokens: 1000, output_tokens: 50 },
      {
        type: 'fallback_message',
        model: 'claude-opus-4-8',
        input_tokens: 1000,
        output_tokens: 900,
      },
    ]
    // 1000×$4 + 50×$20, then 1000×$5 + 900×$25.
    expect(await cost({ output_tokens: 900, iterations }, 'counselor.realtime')).toBe(
      4_000 + 1_000 + 5_000 + 22_500
    )
    // No breakdown: the serving model's price.
    expect(await cost({ output_tokens: 900 }, 'counselor.realtime')).toBe(5_000 + 22_500)
    // A model without fallbacks keeps its own price whatever the header says.
    expect(await cost({ output_tokens: 900 }, 'default')).toBe(1_000 + 4_500)
  })

  it('warns about a costly stream only above what a first counselor turn normally costs', async () => {
    const { logger } = await import('@/lib/logger')
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const run = async (written: number, output: number) => {
      warn.mockClear()
      global.fetch = vi.fn().mockResolvedValue(
        sseResponse([
          {
            type: 'message_start',
            message: { usage: { input_tokens: 500, cache_creation_input_tokens: written } },
          },
          {
            type: 'message_delta',
            usage: { output_tokens: output },
            delta: { stop_reason: 'end_turn' },
          },
        ])
      ) as unknown as typeof fetch
      await collectStream(
        await callClaudeStream({
          systemPrompt: 's',
          userPrompt: 'u',
          feature: 'compatibility.counselor',
        })
      )
      return warn.mock.calls.some((c) => String(c[0]).includes('high-cost'))
    }
    expect(await run(27_000, 18_000)).toBe(false) // a long first answer
    expect(await run(60_000, 32_000)).toBe(true) // twice the context and the whole output cap
  })
})
