/**
 * H2 (live hotfix) — a turn that produced nothing must surface as a failure, not as an
 * empty answer.
 *
 * On origin/main an upstream error before the first token made claudeSSE close the stream
 * with `{content:'',done:true,error}`. StreamProcessor ignored the `error` field and returned
 * `success: true, content: ''`, so the client kept an empty assistant bubble. That empty turn
 * rode along in the next request's history and the compat counselor rejected every later
 * question with 400 (chatMessageSchema content min(1)).
 *
 * These tests drive the REAL server SSE writer (streamClaudeAsSSE, with the upstream call
 * mocked) into the REAL client StreamProcessor, so the frame shape is checked end to end.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/llm/claude', () => ({
  callClaudeStream: vi.fn(),
}))

import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { callClaudeStream } from '@/lib/llm/claude'
import { StreamProcessor } from '@/lib/streaming/StreamProcessor'

function streamFrom(tokens: string[]): ReadableStream<string> {
  return new ReadableStream<string>({
    start(controller) {
      for (const t of tokens) controller.enqueue(t)
      controller.close()
    },
  })
}

function erroringStream(message: string): ReadableStream<string> {
  return new ReadableStream<string>({
    start(controller) {
      controller.error(new Error(message))
    },
  })
}

/** First read delivers `token`, the second read errors (mid-stream drop). */
function partialThenError(token: string): ReadableStream<string> {
  let n = 0
  return new ReadableStream<string>({
    pull(controller) {
      if (n++ === 0) controller.enqueue(token)
      else controller.error(new Error('mid-stream boom'))
    },
  })
}

async function frames(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text()
  return text
    .split('\n\n')
    .map((e) => e.trim())
    .filter((e) => e.startsWith('data: '))
    .map((e) => JSON.parse(e.slice(6)) as Record<string, unknown>)
}

describe('server error frame before any content → StreamResult.serverError (H2)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('upstream error before the first token: failure with serverError, no onChunk', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(erroringStream('Claude stream error: 529'))
    const sse = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u' })
    const onChunk = vi.fn()

    const result = await new StreamProcessor().process(sse, { onChunk })

    expect(result.success).toBe(false)
    expect(result.content).toBe('')
    expect(result.serverError).toBe('Claude stream error: 529')
    expect(onChunk).not.toHaveBeenCalled()
  })

  it('empty completion: the done frame carries error "empty_response"', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(streamFrom([]))
    const sse = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u' })

    const all = await frames(sse)
    const done = all[all.length - 1]
    expect(done).toEqual({ content: '', done: true, error: 'empty_response' })
  })

  it('empty completion: StreamProcessor reports serverError "empty_response"', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(streamFrom([]))
    const sse = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u' })

    const result = await new StreamProcessor().process(sse)

    expect(result.success).toBe(false)
    expect(result.serverError).toBe('empty_response')
  })

  it('normal answer: done frame has no error, result is a success without serverError', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(streamFrom(['hello', ' world']))
    const sse = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u' })

    const result = await new StreamProcessor().process(sse)

    expect(result.success).toBe(true)
    expect(result.content).toBe('hello world')
    expect(result.serverError).toBeUndefined()
  })

  it('error AFTER partial content keeps the partial answer (no serverError)', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(partialThenError('partial answer'))
    const sse = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u' })

    const result = await new StreamProcessor().process(sse)

    expect(result.content).toBe('partial answer')
    expect(result.serverError).toBeUndefined()
  })

  it('empty content frames (heartbeat-like) fire no onChunk', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        const enc = new TextEncoder()
        c.enqueue(enc.encode(`data: ${JSON.stringify({ content: '', done: false })}\n\n`))
        c.enqueue(enc.encode(`data: ${JSON.stringify({ content: 'hi', done: false })}\n\n`))
        c.enqueue(enc.encode(`data: ${JSON.stringify({ content: '', done: true })}\n\n`))
        c.close()
      },
    })
    const onChunk = vi.fn()

    const result = await new StreamProcessor().process(new Response(body), { onChunk })

    expect(result.content).toBe('hi')
    expect(result.success).toBe(true)
    expect(onChunk).toHaveBeenCalledTimes(1)
    expect(onChunk).toHaveBeenCalledWith('hi', 'hi')
  })
})
