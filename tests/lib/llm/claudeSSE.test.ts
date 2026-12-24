/**
 * streamClaudeAsSSE — onFailure(크레딧 환불 훅) 동작 보호.
 *
 * 스트림이 콘텐츠를 전혀 못 내보내면(즉시 에러 / 빈 완료) 정확히 한 번
 * onFailure 가 호출돼야 결제 후 빈 응답에 대한 자동 환불이 동작한다.
 * 콘텐츠가 하나라도 나오면 호출되면 안 된다.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/llm/claude', () => ({
  callClaudeStream: vi.fn(),
}))

import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { callClaudeStream } from '@/lib/llm/claude'

function streamFrom(tokens: string[]): ReadableStream<string> {
  return new ReadableStream<string>({
    start(controller) {
      for (const t of tokens) controller.enqueue(t)
      controller.close()
    },
  })
}

function erroringStream(): ReadableStream<string> {
  return new ReadableStream<string>({
    start(controller) {
      controller.error(new Error('backend boom'))
    },
  })
}

async function drain(res: Response): Promise<void> {
  const reader = res.body!.getReader()
  for (;;) {
    const { done } = await reader.read()
    if (done) break
  }
}

describe('streamClaudeAsSSE onFailure (credit refund hook)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does NOT call onFailure when content is delivered', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(streamFrom(['hello', ' world']))
    const onFailure = vi.fn()

    const res = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u', onFailure })
    await drain(res)

    expect(onFailure).not.toHaveBeenCalled()
  })

  it('calls onFailure exactly once when the stream completes empty', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(streamFrom([]))
    const onFailure = vi.fn()

    const res = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u', onFailure })
    await drain(res)

    expect(onFailure).toHaveBeenCalledTimes(1)
  })

  it('calls onFailure exactly once when the stream errors before any content', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(erroringStream())
    const onFailure = vi.fn()

    const res = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u', onFailure })
    await drain(res)

    expect(onFailure).toHaveBeenCalledTimes(1)
  })

  it('does NOT call onFailure when real tokens were delivered before a mid-stream error', async () => {
    // pull-based: first read delivers a token, second read errors. fullText is
    // non-empty by the time it throws → no refund (user got partial content).
    let pulls = 0
    vi.mocked(callClaudeStream).mockResolvedValue(
      new ReadableStream<string>({
        pull(controller) {
          pulls += 1
          if (pulls === 1) controller.enqueue('partial answer')
          else controller.error(new Error('mid-stream drop'))
        },
      })
    )
    const onFailure = vi.fn()

    const res = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u', onFailure })
    await drain(res)

    expect(onFailure).not.toHaveBeenCalled()
  })

  it('a throwing onFailure never breaks the stream', async () => {
    vi.mocked(callClaudeStream).mockResolvedValue(streamFrom([]))
    const onFailure = vi.fn().mockRejectedValue(new Error('refund failed'))

    const res = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u', onFailure })

    await expect(drain(res)).resolves.toBeUndefined()
    expect(onFailure).toHaveBeenCalledTimes(1)
  })
})

describe('streamClaudeAsSSE truncation (incomplete marking)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // 한 라운드를 흘리고 stop_reason 을 fire 하는 mock round (continuation wrapper 용).
  function roundWithStop(tokens: string[], stopReason: 'end_turn' | 'max_tokens') {
    return (opts: { onStreamComplete?: (i: { stopReason: string }) => void }) =>
      Promise.resolve(
        new ReadableStream<string>({
          start(controller) {
            for (const t of tokens) controller.enqueue(t)
            opts.onStreamComplete?.({ stopReason })
            controller.close()
          },
        })
      )
  }

  async function readBody(res: Response): Promise<string> {
    const reader = res.body!.getReader()
    const dec = new TextDecoder()
    let out = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      out += dec.decode(value)
    }
    return out
  }

  it('marks onComplete incomplete + emits done.incomplete when continuation is exhausted on max_tokens', async () => {
    vi.mocked(callClaudeStream).mockImplementation(
      roundWithStop(['cut-off mid'], 'max_tokens') as unknown as typeof callClaudeStream
    )
    const onComplete = vi.fn()

    const res = await streamClaudeAsSSE({
      systemPrompt: 's',
      userPrompt: 'u',
      enableContinuation: true,
      maxContinuations: 0, // 이어쓰기 불가 → 즉시 잘린 종료
      onComplete,
    })
    const body = await readBody(res)

    // 영속화 훅이 incomplete 마커와 함께 호출돼야 한다.
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(onComplete.mock.calls[0][0]).toBe('cut-off mid')
    expect(onComplete.mock.calls[0][1]).toEqual({ incomplete: true, cause: 'length' })
    // 클라이언트 done 프레임에도 incomplete 신호.
    expect(body).toContain('"done":true')
    expect(body).toContain('"incomplete":true')
  })

  it('natural end_turn → onComplete without incomplete, no done.incomplete', async () => {
    vi.mocked(callClaudeStream).mockImplementation(
      roundWithStop(['all done'], 'end_turn') as unknown as typeof callClaudeStream
    )
    const onComplete = vi.fn()

    const res = await streamClaudeAsSSE({
      systemPrompt: 's',
      userPrompt: 'u',
      enableContinuation: true,
      onComplete,
    })
    const body = await readBody(res)

    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(onComplete.mock.calls[0][1]).toBeUndefined()
    expect(body).not.toContain('"incomplete":true')
  })

  /** One round that sends `tokens` and then waits until the request is aborted. */
  const roundThatHangs = (tokens: string[]) =>
    ((opts: { abortSignal?: AbortSignal }) =>
      Promise.resolve(
        new ReadableStream<string>({
          start(controller) {
            for (const t of tokens) controller.enqueue(t)
            opts.abortSignal?.addEventListener('abort', () =>
              controller.error(new Error('aborted'))
            )
          },
        })
      )) as unknown as typeof callClaudeStream
  /** One round that sends `tokens` and then breaks or closes without a stop reason. */
  const roundThatEnds = (tokens: string[], how: 'error' | 'silence') => {
    let sent = 0
    return (() =>
      Promise.resolve(
        new ReadableStream<string>({
          pull(controller) {
            if (sent < tokens.length) controller.enqueue(tokens[sent++])
            else if (how === 'error') controller.error(new Error('mid-stream drop'))
            else controller.close()
          },
        })
      )) as unknown as typeof callClaudeStream
  }
  const lastFrame = (body: string) =>
    JSON.parse(
      body
        .split('\n\n')
        .filter((b) => b.startsWith('data: '))
        .at(-1)!
        .slice(6)
    )

  it.each([
    ['refusal', 'refused'],
    ['max_tokens', 'length'],
  ])('stop reason %s → cause %s', async (stop, cause) => {
    vi.mocked(callClaudeStream).mockImplementation(
      roundWithStop(['some words'], stop as 'max_tokens') as unknown as typeof callClaudeStream
    )
    const onComplete = vi.fn()
    await readBody(
      await streamClaudeAsSSE({
        systemPrompt: 's',
        userPrompt: 'u',
        enableContinuation: true,
        maxContinuations: 0,
        onComplete,
      })
    )
    expect(onComplete).toHaveBeenCalledWith('some words', { incomplete: true, cause })
  })

  it('a break in the middle → cause broken, with and without continuation', async () => {
    for (const enableContinuation of [true, false]) {
      vi.mocked(callClaudeStream).mockImplementation(roundThatEnds(['some words'], 'error'))
      const onComplete = vi.fn()
      const body = await readBody(
        await streamClaudeAsSSE({
          systemPrompt: 's',
          userPrompt: 'u',
          enableContinuation,
          onComplete,
        })
      )
      expect(onComplete).toHaveBeenCalledWith('some words', { incomplete: true, cause: 'broken' })
      expect(lastFrame(body)).toMatchObject({ done: true, incomplete: true })
    }
  })

  it('an end without a stop reason counts as broken only where the caller asks for it', async () => {
    for (const requireStopReason of [true, false]) {
      vi.mocked(callClaudeStream).mockImplementation(roundThatEnds(['some words'], 'silence'))
      const onComplete = vi.fn()
      await readBody(
        await streamClaudeAsSSE({
          systemPrompt: 's',
          userPrompt: 'u',
          enableContinuation: true,
          requireStopReason,
          onComplete,
        })
      )
      expect(onComplete.mock.calls[0][1]).toEqual(
        requireStopReason ? { incomplete: true, cause: 'broken' } : undefined
      )
    }
  })

  it('stops at deadlineAt and hands over what came (cause time), also after a disconnect', async () => {
    for (const enableContinuation of [true, false]) {
      vi.mocked(callClaudeStream).mockImplementation(roundThatHangs(['some words']))
      const onComplete = vi.fn()
      const res = await streamClaudeAsSSE({
        systemPrompt: 's',
        userPrompt: 'u',
        enableContinuation,
        keepGeneratingOnDisconnect: true,
        deadlineAt: Date.now() + 40,
        onComplete,
      })
      const reader = res.body!.getReader()
      await reader.read()
      await reader.cancel()
      await vi.waitFor(() =>
        expect(onComplete).toHaveBeenCalledWith('some words', { incomplete: true, cause: 'time' })
      )
    }
  })

  it('at deadlineAt without a single word → onFailure', async () => {
    vi.mocked(callClaudeStream).mockImplementation(roundThatHangs([]))
    const onFailure = vi.fn()
    const onComplete = vi.fn()
    const body = await readBody(
      await streamClaudeAsSSE({
        systemPrompt: 's',
        userPrompt: 'u',
        enableContinuation: true,
        deadlineAt: Date.now() + 20,
        onFailure,
        onComplete,
      })
    )
    expect(onFailure).toHaveBeenCalledTimes(1)
    expect(onComplete).not.toHaveBeenCalled()
    expect(lastFrame(body)).toMatchObject({ done: true, error: expect.any(String) })
  })

  it('the last frame waits for the hook and carries what it returns', async () => {
    vi.mocked(callClaudeStream).mockImplementation(roundThatEnds(['some words'], 'error'))
    let settled = false
    const broken = lastFrame(
      await readBody(
        await streamClaudeAsSSE({
          systemPrompt: 's',
          userPrompt: 'u',
          enableContinuation: true,
          onComplete: async () => {
            await new Promise((r) => setTimeout(r, 20))
            settled = true
            return { noCreditUsed: true }
          },
        })
      )
    )
    expect(settled).toBe(true)
    expect(broken).toEqual({ content: '', done: true, incomplete: true, noCreditUsed: true })

    vi.mocked(callClaudeStream).mockImplementation(
      roundWithStop(['some words'], 'max_tokens') as unknown as typeof callClaudeStream
    )
    const long = lastFrame(
      await readBody(
        await streamClaudeAsSSE({
          systemPrompt: 's',
          userPrompt: 'u',
          enableContinuation: true,
          maxContinuations: 0,
          onComplete: () => ({ incomplete: false, content: ' The end.' }),
        })
      )
    )
    expect(long).toEqual({ content: ' The end.', done: true })
  })
})

// End to end with the real claude.ts SSE parser behind streamClaudeAsSSE (fetch mocked),
// as the counselor routes call it: thinking content must never reach the client, and a
// refusal stop with no text goes down the existing empty-output path (one refund hook
// call, no continuation request). Charge/refund code itself is untouched.
describe('streamClaudeAsSSE — counselor model stream (real claude.ts parser)', () => {
  const ORIGINAL_FETCH = global.fetch
  const originalKey = process.env.ANTHROPIC_API_KEY

  function upstream(events: Array<Record<string, unknown>>): Response {
    const enc = new TextEncoder()
    return new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          for (const ev of events) {
            c.enqueue(enc.encode(`event: ${String(ev.type)}\ndata: ${JSON.stringify(ev)}\n\n`))
          }
          c.close()
        },
      }),
      { status: 200, headers: { 'content-type': 'text/event-stream' } }
    )
  }

  async function readBody(res: Response): Promise<string> {
    const reader = res.body!.getReader()
    const dec = new TextDecoder()
    let out = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      out += dec.decode(value)
    }
    return out
  }

  /** Concatenated `content` of the non-final SSE frames the client receives. */
  function clientText(body: string): string {
    return body
      .split('\n\n')
      .filter((f) => f.startsWith('data: '))
      .map((f) => JSON.parse(f.slice(6)) as { content: string; done: boolean })
      .filter((f) => !f.done)
      .map((f) => f.content)
      .join('')
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    process.env.ANTHROPIC_API_KEY = 'test-key'
    const actual = await vi.importActual<typeof import('@/lib/llm/claude')>('@/lib/llm/claude')
    vi.mocked(callClaudeStream).mockImplementation(actual.callClaudeStream)
  })

  afterEach(() => {
    global.fetch = ORIGINAL_FETCH
    if (originalKey === undefined) delete process.env.ANTHROPIC_API_KEY
    else process.env.ANTHROPIC_API_KEY = originalKey
  })

  it('emits only the text of text blocks (thinking / signature deltas filtered)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      upstream([
        { type: 'message_start', message: { usage: { input_tokens: 12 } } },
        {
          type: 'content_block_start',
          index: 0,
          content_block: { type: 'thinking', thinking: '' },
        },
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'thinking_delta', thinking: 'SECRET-REASONING' },
        },
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'signature_delta', signature: 'SIG==' },
        },
        { type: 'content_block_stop', index: 0 },
        { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Your ' } },
        { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'answer.' } },
        { type: 'content_block_stop', index: 1 },
        { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } },
        { type: 'message_stop' },
      ])
    )
    global.fetch = fetchMock as unknown as typeof fetch
    const onFailure = vi.fn()
    const onComplete = vi.fn()

    const res = await streamClaudeAsSSE({
      systemPrompt: 's',
      userPrompt: 'u',
      feature: 'counselor.realtime',
      enableContinuation: true,
      onFailure,
      onComplete,
    })
    const body = await readBody(res)

    expect(clientText(body)).toBe('Your answer.')
    expect(body).not.toContain('SECRET-REASONING')
    expect(body).not.toContain('SIG==')
    expect(onComplete).toHaveBeenCalledWith('Your answer.')
    expect(onFailure).not.toHaveBeenCalled()
  })

  it('a refusal with no text: one upstream request, refund hook once, no continuation', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      upstream([
        { type: 'message_start', message: { usage: { input_tokens: 12 } } },
        {
          type: 'message_delta',
          delta: { stop_reason: 'refusal', stop_details: { type: 'refusal', category: null } },
          usage: { output_tokens: 0 },
        },
        { type: 'message_stop' },
      ])
    )
    global.fetch = fetchMock as unknown as typeof fetch
    const onFailure = vi.fn()
    const onComplete = vi.fn()

    const res = await streamClaudeAsSSE({
      systemPrompt: 's',
      userPrompt: 'u',
      feature: 'compatibility.counselor',
      enableContinuation: true,
      onFailure,
      onComplete,
    })
    await readBody(res)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(onFailure).toHaveBeenCalledTimes(1)
    expect(onComplete).not.toHaveBeenCalled()
  })
})
