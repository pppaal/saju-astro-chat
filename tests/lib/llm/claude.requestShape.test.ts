/**
 * callClaude / callClaudeStream — 기존 모델 요청 모양 고정 (byte-identical pin).
 *
 * 새 모델 세트(항상 생각하는 모델: temperature 금지, effort 필수, fallback 베타)를
 * 추가하면서 기존 기능(타로·궁합·상담사)의 요청이 한 글자도 바뀌지 않았음을 보증한다.
 * URL · 헤더 · JSON body 를 *문자열 그대로* 비교한다 — 키 순서까지 포함.
 *
 * 이 파일은 claude.ts 수정 *전* 에 작성되어 원본(14c367f)에서 통과했고, 이후에도
 * 계속 통과해야 한다. 기대값을 바꾸고 싶어지면 그건 기존 기능의 요청이 바뀐다는
 * 뜻이다 — 의도한 변경인지 먼저 확인할 것.
 *
 * 상담 두 채널(counselor.realtime · compatibility.counselor)의 기대값은 상담 모델을 바꾸며
 * 의도적으로 바꾼 모양이다: 항상 생각하는 세대라 temperature·thinking 없음, effort 'medium' 명시,
 * max_tokens 바닥 4000, 서버측 fallback + 그 베타 헤더.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const ORIGINAL_FETCH = global.fetch
const ENDPOINT = 'https://api.anthropic.com/v1/messages'
const CACHE_1H = { type: 'ephemeral', ttl: '1h' }

const LEGACY_HEADERS = {
  'Content-Type': 'application/json',
  'x-api-key': 'test-key',
  'anthropic-version': '2023-06-01',
  'anthropic-beta': 'extended-cache-ttl-2025-04-11',
}

const CONTINUATION =
  'Your previous reply was cut off by the length limit. Continue it. Begin your output by ' +
  'repeating the last few words of your previous reply exactly as written, character for ' +
  'character (including a final word that was cut off part-way), and then carry straight on ' +
  'from there. The app joins the two parts by matching those repeated words, so put nothing ' +
  'before them. Keep the same language, tone and formatting. Do not restart, summarise or ' +
  'repeat anything else, and do not add any preamble, label or acknowledgement.'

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

async function drain(stream: ReadableStream<string>): Promise<string> {
  const reader = stream.getReader()
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    out += value
  }
  return out
}

type Captured = {
  url: string
  init: { method: string; headers: Record<string, string>; body: string }
}

function installJsonFetch(): Captured[] {
  const calls: Captured[] = []
  const fetchMock = vi.fn(async (url: string, init: Captured['init']) => {
    calls.push({ url, init })
    return jsonResponse({
      content: [{ type: 'text', text: 'ok' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    })
  })
  global.fetch = fetchMock as unknown as typeof fetch
  return calls
}

function installSseFetch(): Captured[] {
  const calls: Captured[] = []
  const fetchMock = vi.fn(async (url: string, init: Captured['init']) => {
    calls.push({ url, init })
    return sseResponse([
      { type: 'message_start', message: { usage: { input_tokens: 3 } } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } },
    ])
  })
  global.fetch = fetchMock as unknown as typeof fetch
  return calls
}

/** 상담 모델의 헤더 — 캐시 베타에 서버측 fallback 베타를 콤마로 잇는다. */
const COUNSELOR_HEADERS = {
  ...LEGACY_HEADERS,
  'anthropic-beta': 'extended-cache-ttl-2025-04-11,server-side-fallback-2026-07-01',
}

function expectRequest(c: Captured, expectedBody: unknown, headers = LEGACY_HEADERS) {
  expect(c.url).toBe(ENDPOINT)
  expect(c.init.method).toBe('POST')
  // 헤더: 값과 키 순서까지 동일.
  expect(JSON.stringify(c.init.headers)).toBe(JSON.stringify(headers))
  // body: 문자열 그대로 동일 (키 순서 포함).
  expect(c.init.body).toBe(JSON.stringify(expectedBody))
}

describe('legacy request shape pin — callClaude', () => {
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

  it('tarot.interpret (maxTokens 4000, temperature 0.6, cachedUserContext)', async () => {
    const calls = installJsonFetch()
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({
      feature: 'tarot.interpret',
      systemPrompt: 'SYS-TAROT',
      userPrompt: 'USER-Q',
      cachedUserContext: 'CTX-CARDS',
      maxTokens: 4000,
      temperature: 0.6,
    })
    expect(calls).toHaveLength(1)
    expectRequest(calls[0], {
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4000,
      temperature: 0.6,
      system: [{ type: 'text', text: 'SYS-TAROT', cache_control: CACHE_1H }],
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'CTX-CARDS', cache_control: CACHE_1H },
            { type: 'text', text: 'USER-Q' },
          ],
        },
      ],
    })
  })

  it('pictures go in front of the text of the last turn; no pictures changes nothing', async () => {
    const calls = installJsonFetch()
    const { callClaude } = await import('@/lib/llm/claude')
    const images = [
      { mediaType: 'image/jpeg' as const, data: 'AAAA' },
      { mediaType: 'image/png' as const, data: 'BBBB' },
    ]
    const base = { feature: 'tarot.followup' as const, systemPrompt: 'S', userPrompt: 'U' }
    await callClaude({ ...base, images })
    await callClaude({ ...base, images: [] })
    await callClaude(base)
    const body = (i: number) => JSON.parse(calls[i].init.body) as { messages: unknown }
    expect(body(0).messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'BBBB' } },
          { type: 'text', text: 'U' },
        ],
      },
    ])
    expect(calls[1].init.body).toBe(calls[2].init.body)
    expect({ ...body(0), messages: null }).toEqual({ ...body(2), messages: null })
  })

  it('tarot.followup (defaults → clamped to policy cap 700)', async () => {
    const calls = installJsonFetch()
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ feature: 'tarot.followup', systemPrompt: 'S', userPrompt: 'U' })
    expectRequest(calls[0], {
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 700,
      temperature: 0.7,
      system: [{ type: 'text', text: 'S', cache_control: CACHE_1H }],
      messages: [{ role: 'user', content: 'U' }],
    })
  })

  it('tarot.daily (defaults)', async () => {
    const calls = installJsonFetch()
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ feature: 'tarot.daily', systemPrompt: 'S', userPrompt: 'U' })
    expectRequest(calls[0], {
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      temperature: 0.7,
      system: [{ type: 'text', text: 'S', cache_control: CACHE_1H }],
      messages: [{ role: 'user', content: 'U' }],
    })
  })

  it('compatibility.counselor (priorTurns + cachedUserContext)', async () => {
    const calls = installJsonFetch()
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({
      feature: 'compatibility.counselor',
      systemPrompt: 'S-COMPAT',
      userPrompt: 'Q2',
      cachedUserContext: 'SNAP',
      priorTurns: [
        { role: 'user', content: 'Q1' },
        { role: 'assistant', content: 'A1' },
      ],
    })
    const expected = {
      model: 'claude-opus-5-6',
      max_tokens: 4000,
      output_config: { effort: 'medium' },
      system: [{ type: 'text', text: 'S-COMPAT', cache_control: CACHE_1H }],
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'SNAP', cache_control: CACHE_1H },
            { type: 'text', text: 'Q1' },
          ],
        },
        { role: 'assistant', content: [{ type: 'text', text: 'A1', cache_control: CACHE_1H }] },
        { role: 'user', content: 'Q2' },
      ],
      fallbacks: 'default',
    }
    expectRequest(calls[0], expected, COUNSELOR_HEADERS)
  })

  it('counselor.realtime (effort medium, no temperature, no thinking field, server fallback)', async () => {
    const calls = installJsonFetch()
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ feature: 'counselor.realtime', systemPrompt: 'S', userPrompt: 'U' })
    const expected = {
      model: 'claude-opus-5-6',
      max_tokens: 4000,
      output_config: { effort: 'medium' },
      system: [{ type: 'text', text: 'S', cache_control: CACHE_1H }],
      messages: [{ role: 'user', content: 'U' }],
      fallbacks: 'default',
    }
    expectRequest(calls[0], expected, COUNSELOR_HEADERS)
  })

  it('default (no feature)', async () => {
    const calls = installJsonFetch()
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ systemPrompt: 'S', userPrompt: 'U' })
    expectRequest(calls[0], {
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      temperature: 0.7,
      system: [{ type: 'text', text: 'S', cache_control: CACHE_1H }],
      messages: [{ role: 'user', content: 'U' }],
    })
  })

  it("feature: 'default' is the same as no feature", async () => {
    const calls = installJsonFetch()
    const { callClaude } = await import('@/lib/llm/claude')
    await callClaude({ feature: 'default', systemPrompt: 'S', userPrompt: 'U' })
    expectRequest(calls[0], {
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      temperature: 0.7,
      system: [{ type: 'text', text: 'S', cache_control: CACHE_1H }],
      messages: [{ role: 'user', content: 'U' }],
    })
  })
})

describe('legacy request shape pin — callClaudeStream', () => {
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

  it('counselor.realtime + prefillAssistant → user-turn continuation (no trailing assistant)', async () => {
    const calls = installSseFetch()
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({
      feature: 'counselor.realtime',
      systemPrompt: 'S-RT',
      userPrompt: 'U-RT',
      prefillAssistant: 'PARTIAL ANSWER',
    })
    expect(await drain(stream)).toBe('hi')
    const expected = {
      model: 'claude-opus-5-6',
      max_tokens: 4000,
      output_config: { effort: 'medium' },
      stream: true,
      system: [{ type: 'text', text: 'S-RT', cache_control: CACHE_1H }],
      messages: [
        { role: 'user', content: 'U-RT' },
        { role: 'assistant', content: 'PARTIAL ANSWER' },
        { role: 'user', content: CONTINUATION },
      ],
      fallbacks: 'default',
    }
    expectRequest(calls[0], expected, COUNSELOR_HEADERS)
  })

  it('tarot.interpret + prefillAssistant → trailing assistant prefill', async () => {
    const calls = installSseFetch()
    const { callClaudeStream } = await import('@/lib/llm/claude')
    const stream = await callClaudeStream({
      feature: 'tarot.interpret',
      systemPrompt: 'S-T',
      userPrompt: 'U-T',
      prefillAssistant: 'PREFILL',
      temperature: 0.6,
    })
    expect(await drain(stream)).toBe('hi')
    expectRequest(calls[0], {
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2000,
      temperature: 0.6,
      stream: true,
      system: [{ type: 'text', text: 'S-T', cache_control: CACHE_1H }],
      messages: [
        { role: 'user', content: 'U-T' },
        { role: 'assistant', content: 'PREFILL' },
      ],
    })
  })
})
