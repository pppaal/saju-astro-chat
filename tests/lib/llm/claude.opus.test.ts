/**
 * callClaude — 소셜 전용 고품질 모델(항상 생각하는 세대) 요청/응답 규칙.
 *
 * - 요청: temperature/top_p/top_k/thinking 없음, output_config.effort 항상 명시,
 *   fallbacks "default" + 베타 헤더(캐시 베타와 콤마 결합), max_tokens ≥ 4000,
 *   정책 timeoutMs 로 fetch timeout 상향.
 * - 응답: text 블록만 이어 붙임(thinking/fallback 블록 무시 — 그 외 모델은 main 처럼 첫 text
 *   블록), refusal → ClaudeRefusalError
 *   (비용 포함), usage.iterations 시도별 과금, 표에 없는 모델은 최고 단가.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const ORIGINAL_FETCH = global.fetch
const MODEL = 'claude-opus-5-5'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function sseResponse(events: unknown[]): Response {
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const ev of events) controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`))
      controller.close()
    },
  })
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

type Init = { method: string; headers: Record<string, string>; body: string }

function installFetch(responseBody: unknown, status = 200) {
  const calls: Array<{ url: string; init: Init }> = []
  const fetchMock = vi.fn(async (url: string, init: Init) => {
    calls.push({ url, init })
    return jsonResponse(responseBody, status)
  })
  global.fetch = fetchMock as unknown as typeof fetch
  return { calls, fetchMock }
}

const OK_BODY = {
  model: MODEL,
  content: [{ type: 'text', text: '{"ok":true}' }],
  stop_reason: 'end_turn',
  usage: { input_tokens: 100, output_tokens: 50 },
}

describe('callClaude — always-thinking social model', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  })

  afterEach(() => {
    global.fetch = ORIGINAL_FETCH
    process.env = originalEnv
    vi.restoreAllMocks()
    vi.doUnmock('@/lib/http')
  })

  it('social.draft: no sampling params / thinking, explicit medium effort, fallbacks, beta pair', async () => {
    const { calls } = installFetch(OK_BODY)
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({
      feature: 'social.draft',
      systemPrompt: 'SYS',
      userPrompt: 'USER',
      temperature: 0.9,
      maxTokens: 6000,
    })
    expect(calls).toHaveLength(1)
    const body = JSON.parse(calls[0].init.body)
    expect(body.model).toBe(MODEL)
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('top_p')
    expect(body).not.toHaveProperty('top_k')
    expect(body).not.toHaveProperty('thinking')
    expect(body.output_config).toEqual({ effort: 'medium' })
    expect(body.fallbacks).toBe('default')
    expect(body.max_tokens).toBe(6000)
    expect(body.max_tokens).toBeGreaterThanOrEqual(4000)
    expect(body.system).toEqual([
      { type: 'text', text: 'SYS', cache_control: { type: 'ephemeral', ttl: '1h' } },
    ])
    expect(body.messages).toEqual([{ role: 'user', content: 'USER' }])
    // 마지막 턴은 항상 user (prefill 없음)
    expect(body.messages[body.messages.length - 1].role).toBe('user')
    expect(calls[0].init.headers['anthropic-beta']).toBe(
      'extended-cache-ttl-2025-04-11,server-side-fallback-2026-07-01'
    )
    expect(calls[0].init.headers['anthropic-version']).toBe('2023-06-01')
    expect(calls[0].init.headers['x-api-key']).toBe('test-key')
  })

  it('max_tokens is raised to at least 4000 (thinking headroom) and still capped by policy', async () => {
    const { calls } = installFetch(OK_BODY)
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({
      feature: 'social.reply',
      systemPrompt: 'S',
      userPrompt: 'U',
      maxTokens: 300,
    })
    await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' }) // default 1500
    await callClaude({
      feature: 'social.judge',
      systemPrompt: 'S',
      userPrompt: 'U',
      maxTokens: 99999,
    })
    expect(JSON.parse(calls[0].init.body).max_tokens).toBe(4000)
    expect(JSON.parse(calls[1].init.body).max_tokens).toBe(4000)
    expect(JSON.parse(calls[2].init.body).max_tokens).toBe(6000)
  })

  it('effort follows the policy row (reply low, learn high, visual medium, safety low)', async () => {
    const { calls } = installFetch(OK_BODY)
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ feature: 'social.reply', systemPrompt: 'S', userPrompt: 'U' })
    await callClaude({ feature: 'social.learn', systemPrompt: 'S', userPrompt: 'U' })
    await callClaude({ feature: 'social.visual', systemPrompt: 'S', userPrompt: 'U' })
    await callClaude({ feature: 'social.safety', systemPrompt: 'S', userPrompt: 'U' })
    expect(JSON.parse(calls[0].init.body).output_config).toEqual({ effort: 'low' })
    expect(JSON.parse(calls[1].init.body).output_config).toEqual({ effort: 'high' })
    expect(JSON.parse(calls[2].init.body).output_config).toEqual({ effort: 'medium' })
    expect(JSON.parse(calls[3].init.body).output_config).toEqual({ effort: 'low' })
    // 안전 검사도 생각 여유 4000 을 그대로 둔다.
    expect(JSON.parse(calls[3].init.body).max_tokens).toBe(4000)
  })

  it("explicit model without a policy effort still sends effort 'medium'", async () => {
    const { calls } = installFetch(OK_BODY)
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ model: MODEL, systemPrompt: 'S', userPrompt: 'U', temperature: 0.2 })
    const body = JSON.parse(calls[0].init.body)
    expect(body.output_config).toEqual({ effort: 'medium' })
    expect(body).not.toHaveProperty('temperature')
    expect(body.max_tokens).toBe(4000)
  })

  it('text = all text blocks joined in order; thinking and fallback blocks ignored', async () => {
    installFetch({
      model: MODEL,
      content: [
        { type: 'thinking', thinking: '', signature: 'sig' },
        { type: 'text', text: 'a' },
        { type: 'fallback', from: { model: 'x' }, to: { model: 'y' } },
        { type: 'text', text: 'b' },
      ],
      stop_reason: 'end_turn',
      usage: { input_tokens: 10, output_tokens: 10 },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r.text).toBe('ab')
    expect(r.model).toBe(MODEL)
    expect(r.stopReason).toBe('end_turn')
  })

  it('non-social models keep the main parse: first text block only', async () => {
    installFetch({
      content: [
        { type: 'text', text: 'a' },
        { type: 'text', text: 'b' },
      ],
      usage: { input_tokens: 10, output_tokens: 10 },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'tarot.daily', systemPrompt: 'S', userPrompt: 'U' })
    expect(r.text).toBe('a')
  })

  it('stop_reason max_tokens is surfaced (not thrown)', async () => {
    installFetch({ ...OK_BODY, stop_reason: 'max_tokens' })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r.stopReason).toBe('max_tokens')
  })

  it('refusal → ClaudeRefusalError carrying usd > 0 and the category (before reading text)', async () => {
    installFetch({
      model: MODEL,
      content: [{ type: 'text', text: 'partial' }],
      stop_reason: 'refusal',
      stop_details: { type: 'refusal', category: 'cyber', explanation: '...' },
      usage: { input_tokens: 1000, output_tokens: 200 },
    })
    const { callClaude, ClaudeRefusalError } = await import('@/lib/llm/claude')
    const err = await callClaude({
      feature: 'social.draft',
      systemPrompt: 'S',
      userPrompt: 'U',
    }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ClaudeRefusalError)
    const r = err as InstanceType<typeof ClaudeRefusalError>
    expect(r.name).toBe('ClaudeRefusalError')
    expect(r.category).toBe('cyber')
    expect(r.model).toBe(MODEL)
    // 1000 × $4/M + 200 × $20/M = 0.004 + 0.004
    expect(r.usd).toBeGreaterThan(0)
    expect(r.usd).toBeCloseTo(0.008, 9)
  })

  it('refusal without stop_details → category null', async () => {
    installFetch({ model: MODEL, content: [], stop_reason: 'refusal', usage: { input_tokens: 10 } })
    const { callClaude } = await import('@/lib/llm/claude')
    const err = (await callClaude({
      feature: 'social.reply',
      systemPrompt: 'S',
      userPrompt: 'U',
    }).catch((e: unknown) => e)) as { category: string | null; name: string }
    expect(err.name).toBe('ClaudeRefusalError')
    expect(err.category).toBeNull()
  })

  it('usage.iterations: each attempt priced by its own model (fallback attempt at $5/$25)', async () => {
    installFetch({
      model: 'claude-opus-5',
      content: [{ type: 'text', text: 'rescued' }],
      stop_reason: 'end_turn',
      usage: {
        input_tokens: 999999, // 최상위 값은 iterations 가 있으면 과금에 쓰지 않는다
        output_tokens: 999999,
        iterations: [
          { type: 'message', model: MODEL, input_tokens: 1000, output_tokens: 100 },
          {
            type: 'fallback_message',
            model: 'claude-opus-5',
            input_tokens: 1000,
            output_tokens: 500,
            cache_read_input_tokens: 2000,
          },
        ],
      },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    const first = (1000 * 4 + 100 * 20) / 1e6
    const second = (1000 * 5 + 500 * 25 + 2000 * 0.5) / 1e6
    expect(Math.abs(r.usd - (first + second))).toBeLessThan(1e-9)
    expect(r.model).toBe('claude-opus-5')
    expect(r.text).toBe('rescued')
  })

  it('iteration without its own model is priced by the response model', async () => {
    installFetch({
      model: 'claude-opus-4-8',
      content: [{ type: 'text', text: 'x' }],
      stop_reason: 'end_turn',
      usage: {
        iterations: [{ type: 'fallback_message', input_tokens: 1000, output_tokens: 1000 }],
      },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(Math.abs(r.usd - (1000 * 5 + 1000 * 25) / 1e6)).toBeLessThan(1e-9)
  })

  it('usd math for a known usage vector incl. 1h cache write (to 1e-9)', async () => {
    installFetch({
      model: MODEL,
      content: [{ type: 'text', text: 'x' }],
      stop_reason: 'end_turn',
      usage: {
        input_tokens: 1234,
        output_tokens: 2345,
        cache_read_input_tokens: 3456,
        cache_creation_input_tokens: 4567,
      },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    const expected = (1234 * 4 + 2345 * 20 + 3456 * 0.2 + 4567 * 8) / 1e6
    expect(Math.abs(r.usd - expected)).toBeLessThan(1e-9)
    expect(r.cacheCreateTokens).toBe(4567)
  })

  it('cache_creation TTL breakdown: 5m writes at 1.25× input, 1h at 2× input', async () => {
    installFetch({
      model: MODEL,
      content: [{ type: 'text', text: 'x' }],
      stop_reason: 'end_turn',
      usage: {
        input_tokens: 0,
        output_tokens: 0,
        cache_creation_input_tokens: 3000,
        cache_creation: { ephemeral_5m_input_tokens: 1000, ephemeral_1h_input_tokens: 2000 },
      },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    const expected = (1000 * 4 * 1.25 + 2000 * 8) / 1e6
    expect(Math.abs(r.usd - expected)).toBeLessThan(1e-9)
  })

  it('unknown response model is priced at the highest known rate (fail high)', async () => {
    installFetch({
      model: 'claude-mystery-9',
      content: [{ type: 'text', text: 'x' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 1000, output_tokens: 1000, cache_read_input_tokens: 1000 },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(Math.abs(r.usd - (1000 * 5 + 1000 * 25 + 1000 * 0.5) / 1e6)).toBeLessThan(1e-9)
  })

  it('dated snapshot of a known model is priced as that model', async () => {
    installFetch({
      model: 'claude-opus-5-5-20270101',
      content: [{ type: 'text', text: 'x' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 1000, output_tokens: 1000 },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(Math.abs(r.usd - (1000 * 4 + 1000 * 20) / 1e6)).toBeLessThan(1e-9)
  })

  it('no usage → usd 0', async () => {
    installFetch({ model: MODEL, content: [{ type: 'text', text: 'x' }], stop_reason: 'end_turn' })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ feature: 'social.draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r.usd).toBe(0)
  })

  it('legacy model usd now includes cache writes (metric fix, request unchanged)', async () => {
    installFetch({
      model: 'claude-haiku-4-5-20251001',
      content: [{ type: 'text', text: 'x' }],
      stop_reason: 'end_turn',
      usage: {
        input_tokens: 1000,
        output_tokens: 1000,
        cache_read_input_tokens: 1000,
        cache_creation_input_tokens: 1000,
      },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ systemPrompt: 'S', userPrompt: 'U' })
    expect(Math.abs(r.usd - (1000 * 1 + 1000 * 5 + 1000 * 0.1 + 1000 * 2) / 1e6)).toBeLessThan(1e-9)
    // 기존 모델은 refusal 검사를 하지 않는다 → stopReason 만 노출
    expect(r.stopReason).toBe('end_turn')
  })

  it('legacy model with stop_reason refusal does not throw (behaviour unchanged)', async () => {
    installFetch({
      model: 'claude-haiku-4-5-20251001',
      content: [{ type: 'text', text: 'sorry' }],
      stop_reason: 'refusal',
      usage: { input_tokens: 1, output_tokens: 1 },
    })
    const { callClaude } = await import('@/lib/llm/claude')
    const r = await callClaude({ systemPrompt: 'S', userPrompt: 'U' })
    expect(r.text).toBe('sorry')
    expect(r.stopReason).toBe('refusal')
  })

  it('non-2xx → ClaudeApiError with status and the unchanged message text', async () => {
    installFetch({ error: { type: 'invalid_request_error', message: 'bad' } }, 400)
    const { callClaude, ClaudeApiError } = await import('@/lib/llm/claude')
    const err = await callClaude({
      feature: 'social.draft',
      systemPrompt: 'S',
      userPrompt: 'U',
    }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ClaudeApiError)
    expect((err as InstanceType<typeof ClaudeApiError>).status).toBe(400)
    expect((err as Error).message).toMatch(/^Claude API error: 400 /)
    expect((err as Error).message).toContain('invalid_request_error')
  })

  it('policy timeoutMs raises the caller timeout (never lowers it); legacy features untouched', async () => {
    const fetchWithRetry = vi.fn(async () => jsonResponse(OK_BODY))
    vi.doMock('@/lib/http', () => ({ fetchWithRetry }))
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({
      feature: 'social.draft',
      systemPrompt: 'S',
      userPrompt: 'U',
      timeoutMs: 40000,
    })
    await callClaude({
      feature: 'social.learn',
      systemPrompt: 'S',
      userPrompt: 'U',
      timeoutMs: 999999,
    })
    await callClaude({
      feature: 'tarot.daily',
      systemPrompt: 'S',
      userPrompt: 'U',
      timeoutMs: 1234,
    })
    await callClaude({ feature: 'social.reply', systemPrompt: 'S', userPrompt: 'U' })
    const timeouts = fetchWithRetry.mock.calls.map(
      (c) => (c as unknown as [string, RequestInit, { timeoutMs: number }])[2].timeoutMs
    )
    expect(timeouts).toEqual([120000, 999999, 1234, 60000])
  })
})

describe('callClaudeStream — always-thinking social model', () => {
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

  it('same rules on the stream path; prefill becomes a user-turn continuation', async () => {
    const calls: Init[] = []
    global.fetch = vi.fn(async (_url: string, init: Init) => {
      calls.push(init)
      return sseResponse([
        { type: 'message_start', message: { usage: { input_tokens: 3 } } },
        { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: '' } },
        { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } },
        { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } },
      ])
    }) as unknown as typeof fetch
    const { callClaudeStream, CONTINUATION_USER_INSTRUCTION } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({
      feature: 'social.draft',
      systemPrompt: 'S',
      userPrompt: 'U',
      temperature: 0.9,
      prefillAssistant: 'PART',
    })
    const reader = stream.getReader()
    let out = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      out += value
    }
    expect(out).toBe('ok')
    const body = JSON.parse(calls[0].body)
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('thinking')
    expect(body.stream).toBe(true)
    expect(body.fallbacks).toBe('default')
    expect(body.output_config).toEqual({ effort: 'medium' })
    expect(body.max_tokens).toBe(4000)
    expect(body.messages).toEqual([
      { role: 'user', content: 'U' },
      { role: 'assistant', content: 'PART' },
      { role: 'user', content: CONTINUATION_USER_INSTRUCTION },
    ])
    expect(calls[0].headers['anthropic-beta']).toBe(
      'extended-cache-ttl-2025-04-11,server-side-fallback-2026-07-01'
    )
  })

  it('stream non-2xx → ClaudeApiError keeping the stream error text', async () => {
    global.fetch = vi.fn(
      async () => new Response('overloaded', { status: 529 })
    ) as unknown as typeof fetch
    const { callClaudeStream, ClaudeApiError } = await import('@/lib/llm/claude')
    const err = await callClaudeStream({
      feature: 'social.draft',
      systemPrompt: 'S',
      userPrompt: 'U',
    }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ClaudeApiError)
    expect((err as Error).message).toBe('Claude stream error: 529 overloaded')
  })
})

describe('model capability helpers', () => {
  it('modelRejectsSampling / modelUsesServerFallback: true only for the social model', async () => {
    const { modelRejectsSampling, modelUsesServerFallback } =
      await import('@/lib/config/llm-policy')
    expect(modelRejectsSampling(MODEL)).toBe(true)
    expect(modelUsesServerFallback(MODEL)).toBe(true)
    for (const m of ['claude-haiku-4-5-20251001', 'claude-sonnet-4-6', 'unknown-model']) {
      expect(modelRejectsSampling(m)).toBe(false)
      expect(modelUsesServerFallback(m)).toBe(false)
    }
  })

  // 리포트 모델은 샘플링·prefill 을 거부하지만 생각을 끌 수 있다(between_tools) — "항상 생각"
  // 규칙(effort 강제 · thinking 생략 · max_tokens ≥ 4000)은 받지 않는다. 상담 모델은 받는다.
  it('report model: rejects sampling + prefill, but is not always-thinking and has no server fallback', async () => {
    const {
      modelAlwaysThinks,
      modelRejectsSampling,
      modelSupportsPrefill,
      modelUsesServerFallback,
      worstCaseCallUsd,
    } = await import('@/lib/config/llm-policy')
    const REPORT = 'claude-sonnet-5-5'
    expect(modelRejectsSampling(REPORT)).toBe(true)
    expect(modelSupportsPrefill(REPORT)).toBe(false)
    expect(modelAlwaysThinks(REPORT)).toBe(false)
    expect(modelUsesServerFallback(REPORT)).toBe(false)
    for (const m of [MODEL, 'claude-opus-5-6']) {
      expect(modelAlwaysThinks(m)).toBe(true)
      expect(modelUsesServerFallback(m)).toBe(true)
      expect(modelRejectsSampling(m)).toBe(true)
      expect(modelSupportsPrefill(m)).toBe(false)
    }
    for (const m of ['claude-haiku-4-5-20251001', 'claude-sonnet-4-6', 'unknown-model']) {
      expect(modelAlwaysThinks(m)).toBe(false)
    }
    // 예약 상한: 리포트 모델은 4000 바닥 없이 요청한 출력 그대로 ($2 in / $10 out, 1h 쓰기 $4).
    expect(
      worstCaseCallUsd({ model: REPORT, inputTokens: 1_000_000, maxOutputTokens: 100 })
    ).toBeCloseTo(4 + 0.001, 9)
  })

  it('explicit report model on callClaude: no temperature even when passed, no social-only fields', async () => {
    const originalKey = process.env.ANTHROPIC_API_KEY
    process.env.ANTHROPIC_API_KEY = 'test-key'
    const bodies: Array<Record<string, unknown>> = []
    global.fetch = vi.fn(async (_url: string, init: { body: string }) => {
      bodies.push(JSON.parse(init.body))
      return new Response(
        JSON.stringify({ content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 1 } }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    }) as unknown as typeof fetch
    try {
      const { callClaude } = await import('@/lib/llm/claude')
      await callClaude({
        model: 'claude-sonnet-5-5',
        systemPrompt: 'S',
        userPrompt: 'U',
        temperature: 0.3,
        maxTokens: 500,
      })
    } finally {
      global.fetch = ORIGINAL_FETCH
      if (originalKey === undefined) delete process.env.ANTHROPIC_API_KEY
      else process.env.ANTHROPIC_API_KEY = originalKey
    }
    expect(bodies).toHaveLength(1)
    const b = bodies[0]
    expect(b).not.toHaveProperty('temperature')
    expect(b).not.toHaveProperty('fallbacks')
    expect(b).not.toHaveProperty('thinking') // default policy has no thinking 'off'
    expect(b).not.toHaveProperty('output_config') // default policy has no effort
    expect(b.max_tokens).toBe(500) // no always-thinking 4000 floor
  })

  it('modelSupportsPrefill: false for the social model and the current Sonnet, true for the default', async () => {
    const { modelSupportsPrefill } = await import('@/lib/config/llm-policy')
    expect(modelSupportsPrefill(MODEL)).toBe(false)
    expect(modelSupportsPrefill('claude-sonnet-4-6')).toBe(false)
    expect(modelSupportsPrefill('claude-haiku-4-5-20251001')).toBe(true)
    const claude = await import('@/lib/llm/claude')
    expect(claude.modelSupportsPrefill(MODEL)).toBe(false)
  })

  it('social policy rows match the SPEC table', async () => {
    const { resolveLlmPolicy } = await import('@/lib/config/llm-policy')
    const rows = {
      'social.draft': [6000, 0, 12000, 'medium', 120000],
      'social.judge': [6000, 0, 12000, 'medium', 120000],
      'social.reply': [4000, 0, 4000, 'low', 60000],
      'social.learn': [16000, 0, 24000, 'high', 200000],
      'social.visual': [6000, 0, 12000, 'medium', 120000],
    } as const
    for (const [feature, [maxOut, cont, chars, effort, timeout]] of Object.entries(rows)) {
      const p = resolveLlmPolicy(feature as keyof typeof rows)
      expect(p).toEqual({
        model: MODEL,
        maxOutputTokens: maxOut,
        maxContinuations: cont,
        maxTotalOutputChars: chars,
        effort,
        timeoutMs: timeout,
      })
    }
    // 기존 기능엔 timeoutMs 가 없다 (동작 불변)
    expect(resolveLlmPolicy('tarot.interpret').timeoutMs).toBeUndefined()
    expect(resolveLlmPolicy().timeoutMs).toBeUndefined()
  })
})
