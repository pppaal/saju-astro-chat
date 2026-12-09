/**
 * claude.ts buildMessages — Anthropic Messages API conversation rules, for every caller.
 *
 * The API rejects a request whose first message is not a user turn. The compat counselor
 * clamps its history to an even window, so from the 5th question on the window started with
 * an assistant turn and every request 400'd (live hotfix H1). buildMessages now normalises
 * priorTurns itself (normalizePriorTurns): leading assistant turns are dropped and consecutive
 * same-role turns are merged; a trailing unanswered user turn is joined with the new question.
 * A normal alternating conversation keeps its exact request body.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const ORIGINAL_FETCH = global.fetch
const CC = { type: 'ephemeral', ttl: '1h' }

function sseResponse(): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.close()
    },
  })
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

async function drain(stream: ReadableStream<string>): Promise<void> {
  const reader = stream.getReader()
  for (;;) {
    const { done } = await reader.read()
    if (done) break
  }
}

type Turn = { role: 'user' | 'assistant'; content: string }

async function sentMessages(priorTurns: Turn[], cachedUserContext = 'CTX', userPrompt = 'NOW') {
  const fetchMock = vi.fn().mockResolvedValue(sseResponse())
  global.fetch = fetchMock as unknown as typeof fetch
  const { callClaudeStream } = await import('@/lib/llm/claude')
  await drain(
    await callClaudeStream({
      systemPrompt: 'SYS',
      userPrompt,
      cachedUserContext,
      priorTurns,
      feature: 'compatibility.counselor',
    })
  )
  return JSON.parse(fetchMock.mock.calls[0][1].body).messages as Array<{
    role: string
    content: unknown
  }>
}

describe('buildMessages — first message is always a user turn (H1)', () => {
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

  it('compat 5th question: an 8-turn window that starts with an assistant turn is sent starting with user', async () => {
    // What the compat route used to pass on the 5th question: slice(-8) of
    // [q1 a1 q2 a2 q3 a3 q4 a4 q5] minus the final question → starts with a1.
    const prior: Turn[] = [
      { role: 'assistant', content: 'a1' },
      { role: 'user', content: 'q2' },
      { role: 'assistant', content: 'a2' },
      { role: 'user', content: 'q3' },
      { role: 'assistant', content: 'a3' },
      { role: 'user', content: 'q4' },
      { role: 'assistant', content: 'a4' },
    ]
    const messages = await sentMessages(prior, 'CTX', 'q5')
    expect(messages[0].role).toBe('user')
    expect(messages.map((m) => m.role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
      'user',
      'assistant',
      'user',
    ])
    // The cached chart context rides on the first (user) message.
    expect(messages[0].content).toEqual([
      { type: 'text', text: 'CTX', cache_control: CC },
      { type: 'text', text: 'q2' },
    ])
    expect(messages[messages.length - 1]).toEqual({ role: 'user', content: 'q5' })
  })

  it('prior turns that are only assistant turns are dropped → one user message with the context', async () => {
    const messages = await sentMessages([{ role: 'assistant', content: 'orphan answer' }])
    expect(messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'CTX', cache_control: CC },
          { type: 'text', text: 'NOW' },
        ],
      },
    ])
  })

  it('consecutive same-role prior turns are merged into one turn', async () => {
    const messages = await sentMessages([
      { role: 'user', content: 'q1' },
      { role: 'user', content: 'q1 again' },
      { role: 'assistant', content: 'a1' },
      { role: 'assistant', content: 'a1 more' },
    ])
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user'])
    expect(messages[0].content).toEqual([
      { type: 'text', text: 'CTX', cache_control: CC },
      { type: 'text', text: 'q1\n\nq1 again' },
    ])
    expect(messages[1].content).toEqual([
      { type: 'text', text: 'a1\n\na1 more', cache_control: CC },
    ])
  })

  it('a trailing unanswered user turn is joined with the new question (no user→user)', async () => {
    const messages = await sentMessages([
      { role: 'user', content: 'q1' },
      { role: 'assistant', content: 'a1' },
      { role: 'user', content: 'q2 (failed turn)' },
    ])
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user'])
    expect(messages[2].content).toEqual([
      { type: 'text', text: 'q2 (failed turn)', cache_control: CC },
      { type: 'text', text: 'NOW' },
    ])
  })

  it('a normal alternating conversation is sent unchanged', async () => {
    const messages = await sentMessages([
      { role: 'user', content: 'q1' },
      { role: 'assistant', content: 'a1' },
    ])
    expect(messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'CTX', cache_control: CC },
          { type: 'text', text: 'q1' },
        ],
      },
      { role: 'assistant', content: [{ type: 'text', text: 'a1', cache_control: CC }] },
      { role: 'user', content: 'NOW' },
    ])
  })
})

describe('buildMessages — empty turns never reach the API (H2)', () => {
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

  it('an empty assistant turn left by a failed answer is dropped; the user turns around it merge', async () => {
    const messages = await sentMessages([
      { role: 'user', content: 'q1' },
      { role: 'assistant', content: 'a1' },
      { role: 'user', content: 'q2' },
      { role: 'assistant', content: '' },
      { role: 'user', content: 'q3' },
      { role: 'assistant', content: 'a3' },
    ])
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user'])
    expect(messages[2].content).toBe('q2\n\nq3')
    const texts = JSON.stringify(messages)
    expect(texts).not.toContain('"text":""')
  })

  it('whitespace-only turns are dropped too', async () => {
    const messages = await sentMessages([
      { role: 'user', content: '  ' },
      { role: 'assistant', content: '\n' },
    ])
    expect(messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'CTX', cache_control: CC },
          { type: 'text', text: 'NOW' },
        ],
      },
    ])
  })
})
