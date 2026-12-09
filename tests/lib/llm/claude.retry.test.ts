/**
 * callClaude — Anthropic 529 (Overloaded) retry behavior.
 *
 * Anthropic explicitly returns 529 for capacity events. fetchWithRetry's
 * retryStatusCodes list must include 529 so transient overload doesn't
 * surface as a user-visible failure.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const ORIGINAL_FETCH = global.fetch

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('callClaude retry behavior on Anthropic 529 (Overloaded)', () => {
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

  it('retries when Anthropic returns 529 then succeeds with 200', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'Overloaded' } }, 529))
      .mockResolvedValueOnce(
        jsonResponse({
          content: [{ type: 'text', text: 'ok' }],
          usage: { input_tokens: 10, output_tokens: 5 },
        })
      )

    global.fetch = fetchMock as unknown as typeof fetch

    const { callClaude } = await import('@/lib/llm/claude')

    const result = await callClaude({
      systemPrompt: 's',
      userPrompt: 'u',
      // keep delays small so the test runs quickly; fetchWithRetry uses
      // initialDelayMs=700 by default in claude.ts, which is fine.
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.text).toBe('ok')
  })

  it('default fetchWithRetry retryStatusCodes includes 529', async () => {
    // Defensive: also verify the http.ts default list at module level so
    // any direct fetchWithRetry caller (not just claude.ts) gets the fix.
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('overloaded', { status: 529 }))
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))

    global.fetch = fetchMock as unknown as typeof fetch

    const { fetchWithRetry } = await import('@/lib/http')

    const res = await fetchWithRetry('https://example.test/x', undefined, {
      // Override delays to keep the test fast — relies on defaults for status code list.
      maxRetries: 1,
      initialDelayMs: 1,
      maxDelayMs: 5,
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(res.status).toBe(200)
  })
})

describe('callClaude — retryOnTransportError: false (social calls)', () => {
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

  it('a timeout (AbortError) is not retried — no second, possibly billed attempt', async () => {
    const abort = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })
    const fetchMock = vi.fn().mockRejectedValue(abort)
    global.fetch = fetchMock as unknown as typeof fetch
    const { callClaude } = await import('@/lib/llm/claude')
    await expect(
      callClaude({
        feature: 'social.draft',
        systemPrompt: 's',
        userPrompt: 'u',
        retryOnTransportError: false,
      })
    ).rejects.toMatchObject({ name: 'FetchWithRetryError', isTimeout: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a network error is not retried either', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    global.fetch = fetchMock as unknown as typeof fetch
    const { callClaude } = await import('@/lib/llm/claude')
    await expect(
      callClaude({
        feature: 'social.reply',
        systemPrompt: 's',
        userPrompt: 'u',
        retryOnTransportError: false,
      })
    ).rejects.toMatchObject({ name: 'FetchWithRetryError' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('529 (not billed) is still retried once', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'Overloaded' } }, 529))
      .mockResolvedValueOnce(
        jsonResponse({
          content: [{ type: 'text', text: 'ok' }],
          usage: { input_tokens: 10, output_tokens: 5 },
        })
      )
    global.fetch = fetchMock as unknown as typeof fetch
    const { callClaude } = await import('@/lib/llm/claude')
    const result = await callClaude({
      systemPrompt: 's',
      userPrompt: 'u',
      retryOnTransportError: false,
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.text).toBe('ok')
  })

  it('default (existing callers): a timeout is still retried once', async () => {
    const abort = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(abort)
      .mockResolvedValueOnce(
        jsonResponse({
          content: [{ type: 'text', text: 'ok' }],
          usage: { input_tokens: 10, output_tokens: 5 },
        })
      )
    global.fetch = fetchMock as unknown as typeof fetch
    const { callClaude } = await import('@/lib/llm/claude')
    const result = await callClaude({ systemPrompt: 's', userPrompt: 'u' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.text).toBe('ok')
  })

  it('worst-case reservation ≥ the settled cost of a refusal + server fallback with 1h cache writes', async () => {
    const { worstCaseCallUsd, resolveLlmPolicy } = await import('@/lib/config/llm-policy')
    const policy = resolveLlmPolicy('social.draft')
    const inputTokens = 3000
    const out = policy.maxOutputTokens
    // 1차: 전부 1h 캐시 쓰기 + 출력 cap 전부, fallback: 최고 단가 모델로 같은 요청
    const iter = (model: string) => ({
      model,
      input_tokens: 0,
      cache_creation_input_tokens: inputTokens,
      output_tokens: out,
    })
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        model: 'claude-opus-4-8',
        content: [{ type: 'text', text: 'ok' }],
        stop_reason: 'end_turn',
        usage: {
          input_tokens: 0,
          output_tokens: out,
          iterations: [iter(policy.model), iter('claude-opus-4-8')],
        },
      })
    )
    global.fetch = fetchMock as unknown as typeof fetch
    const { callClaude } = await import('@/lib/llm/claude')
    const result = await callClaude({
      feature: 'social.draft',
      systemPrompt: 's',
      userPrompt: 'u',
      maxTokens: out,
      retryOnTransportError: false,
    })
    const reserved = worstCaseCallUsd({ model: policy.model, inputTokens, maxOutputTokens: out })
    expect(result.usd).toBeGreaterThan(0)
    expect(reserved).toBeGreaterThanOrEqual(result.usd - 1e-12)
  })
})
