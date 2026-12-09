/**
 * callClaudeMessages — 소셜 어드민 에이전트의 도구 호출 루프용 Messages 호출.
 *
 * - body 키: model, max_tokens, output_config, system, tools, messages, fallbacks (이 순서)
 * - effort 항상 명시(medium), thinking·temperature·top_p·top_k·tool_choice·stream 없음
 * - 캐시 + 서버 fallback 베타 헤더
 * - 도구 정의·system·messages 는 받은 그대로 보낸다 (strict 포함)
 * - 응답 content 는 받은 그대로 (thinking.signature, fallback 블록, 모르는 블록 포함)
 * - usd = usage.iterations 합, refusal 은 throw 하지 않고 반환, non-2xx → ClaudeApiError,
 *   전송 오류 뒤 재시도 없음
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const ORIGINAL_FETCH = global.fetch
const MODEL = 'claude-opus-5-5'
const ENDPOINT = 'https://api.anthropic.com/v1/messages'

type Init = { method: string; headers: Record<string, string>; body: string }

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function installFetch(responseBody: unknown, status = 200) {
  const calls: Array<{ url: string; init: Init }> = []
  const fetchMock = vi.fn(async (url: string, init: Init) => {
    calls.push({ url, init })
    return jsonResponse(responseBody, status)
  })
  global.fetch = fetchMock as unknown as typeof fetch
  return { calls, fetchMock }
}

const TOOLS = [
  {
    name: 'get_status',
    description: 'Read the status.',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
    strict: true as const,
  },
  {
    name: 'pause',
    description: 'Pause.',
    input_schema: {
      type: 'object',
      properties: { scope: { type: 'string', enum: ['all', 'threads'] } },
      required: ['scope'],
      additionalProperties: false,
    },
    strict: true as const,
  },
]

const SYSTEM = [
  {
    type: 'text' as const,
    text: 'You are the ops assistant.',
    cache_control: { type: 'ephemeral' as const, ttl: '1h' as const },
  },
]

const MESSAGES = [
  {
    role: 'user' as const,
    content: [
      {
        type: 'text' as const,
        text: '오늘 상태 알려줘',
        cache_control: { type: 'ephemeral' as const, ttl: '1h' as const },
      },
    ],
  },
  { role: 'system' as const, content: '<turn_facts>now_et: 2026-12-09 12:00 ET</turn_facts>' },
]

const RESPONSE_CONTENT = [
  { type: 'thinking', thinking: 'Need status first.', signature: 'sig-AAA/+==' },
  { type: 'fallback', from: { model: MODEL }, to: { model: 'claude-opus-5' } },
  { type: 'mystery_block', payload: { nested: [1, 2, 3] }, flag: true },
  { type: 'text', text: '상태를 확인할게요.' },
  { type: 'tool_use', id: 'toolu_01', name: 'get_status', input: {} },
]

const OK_BODY = {
  model: MODEL,
  content: RESPONSE_CONTENT,
  stop_reason: 'tool_use',
  usage: { input_tokens: 100, output_tokens: 50 },
}

describe('callClaudeMessages', () => {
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

  async function call(extra: Record<string, unknown> = {}) {
    const { callClaudeMessages } = await import('@/lib/llm/claude')
    return callClaudeMessages({
      feature: 'social.agent',
      system: SYSTEM,
      tools: TOOLS,
      messages: MESSAGES,
      ...extra,
    })
  }

  it('body has exactly the expected keys, in order, with effort medium and fallbacks', async () => {
    const { calls } = installFetch(OK_BODY)
    await call()
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(ENDPOINT)
    expect(calls[0].init.method).toBe('POST')
    const body = JSON.parse(calls[0].init.body)
    expect(Object.keys(body)).toEqual([
      'model',
      'max_tokens',
      'output_config',
      'system',
      'tools',
      'messages',
      'fallbacks',
    ])
    expect(body.model).toBe(MODEL)
    expect(body.output_config).toEqual({ effort: 'medium' })
    expect(body.fallbacks).toBe('default')
    expect(body.max_tokens).toBe(8000)
    for (const banned of ['thinking', 'temperature', 'top_p', 'top_k', 'tool_choice', 'stream']) {
      expect(body).not.toHaveProperty(banned)
    }
    // 원문 문자열에도 없다 (중첩 어디에도).
    expect(calls[0].init.body).not.toContain('"tool_choice"')
    expect(calls[0].init.body).not.toContain('"temperature"')
  })

  it('sends the cache + server-fallback beta pair and the usual headers', async () => {
    const { calls } = installFetch(OK_BODY)
    await call()
    expect(calls[0].init.headers).toEqual({
      'Content-Type': 'application/json',
      'x-api-key': 'test-key',
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'extended-cache-ttl-2025-04-11,server-side-fallback-2026-07-01',
    })
  })

  it('passes system, tools (strict) and messages through unchanged', async () => {
    const { calls } = installFetch(OK_BODY)
    await call()
    const raw = calls[0].init.body
    const body = JSON.parse(raw)
    expect(body.tools).toEqual(TOOLS)
    expect(body.tools.every((t: { strict: boolean }) => t.strict === true)).toBe(true)
    expect(body.system).toEqual(SYSTEM)
    expect(body.messages).toEqual(MESSAGES)
    // 직렬화 = JSON.stringify 그대로 (키 순서까지).
    expect(raw).toContain(JSON.stringify(TOOLS))
    expect(raw).toContain(JSON.stringify(MESSAGES))
  })

  it('maxTokens is clamped to the policy cap and raised to the always-thinking floor', async () => {
    const { calls } = installFetch(OK_BODY)
    await call({ maxTokens: 999999 })
    await call({ maxTokens: 100 })
    expect(JSON.parse(calls[0].init.body).max_tokens).toBe(8000)
    expect(JSON.parse(calls[1].init.body).max_tokens).toBe(4000)
  })

  it('returns content deep-equal to the response, incl. signature, fallback and unknown blocks', async () => {
    installFetch(OK_BODY)
    const r = await call()
    expect(r.content).toEqual(RESPONSE_CONTENT)
    expect(JSON.stringify(r.content)).toBe(JSON.stringify(RESPONSE_CONTENT))
    expect(r.stopReason).toBe('tool_use')
    expect(r.model).toBe(MODEL)
    expect(r.hasUsage).toBe(true)
  })

  it('usd sums usage.iterations, each at its own model price', async () => {
    installFetch({
      model: 'claude-opus-5',
      content: [{ type: 'text', text: 'x' }],
      stop_reason: 'end_turn',
      usage: {
        input_tokens: 999999,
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
    const r = await call()
    const first = (1000 * 4 + 100 * 20) / 1e6
    const second = (1000 * 5 + 500 * 25 + 2000 * 0.5) / 1e6
    expect(Math.abs(r.usd - (first + second))).toBeLessThan(1e-9)
    expect(r.fallbackRan).toBe(true)
  })

  it('a refusal returns (does not throw) with stop details and usd', async () => {
    installFetch({
      model: MODEL,
      content: [],
      stop_reason: 'refusal',
      stop_details: { category: 'cyber' },
      usage: { input_tokens: 1000, output_tokens: 10 },
    })
    const r = await call()
    expect(r.stopReason).toBe('refusal')
    expect(r.stopDetails).toEqual({ category: 'cyber' })
    expect(r.content).toEqual([])
    expect(Math.abs(r.usd - (1000 * 4 + 10 * 20) / 1e6)).toBeLessThan(1e-9)
  })

  it('non-2xx throws ClaudeApiError with only the error type (no echo of the request)', async () => {
    const { fetchMock } = installFetch(
      { type: 'error', error: { type: 'invalid_request_error', message: 'secret prompt text' } },
      400
    )
    const { ClaudeApiError } = await import('@/lib/llm/claude')
    const err = (await call().catch((e: unknown) => e)) as InstanceType<typeof ClaudeApiError>
    expect(err).toBeInstanceOf(ClaudeApiError)
    expect(err.status).toBe(400)
    expect(err.message).toBe('Claude API error: 400 invalid_request_error')
    expect(err.message).not.toContain('secret prompt text')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('no retry after a transport error (a billed first attempt must not be hidden)', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('fetch failed')
    })
    global.fetch = fetchMock as unknown as typeof fetch
    await expect(call()).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('an unreadable 2xx body throws claude_bad_response', async () => {
    global.fetch = vi.fn(
      async () => new Response('not json', { status: 200 })
    ) as unknown as typeof fetch
    await expect(call()).rejects.toThrow('claude_bad_response')
  })

  it('throws before any fetch when the API key is missing', async () => {
    delete process.env.ANTHROPIC_API_KEY
    const { fetchMock } = installFetch(OK_BODY)
    await expect(call()).rejects.toThrow('ANTHROPIC_API_KEY is not set')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('social.agent policy row', async () => {
    const { resolveLlmPolicy } = await import('@/lib/config/llm-policy')
    expect(resolveLlmPolicy('social.agent')).toEqual({
      model: MODEL,
      maxOutputTokens: 8000,
      maxContinuations: 0,
      maxTotalOutputChars: 16000,
      effort: 'medium',
      timeoutMs: 120000,
    })
  })
})
