/**
 * streamClaudeAsSSE with `sendText: false`: nothing the model writes reaches the browser, while the
 * callbacks work as always. Without the option the bytes on the wire are those of before, written out here
 * letter by letter: both counselors and the calendar report read this stream.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/llm/claude', () => ({ callClaudeStream: vi.fn() }))

import { callClaudeStream } from '@/lib/llm/claude'
import { streamClaudeAsSSE, type ClaudeSSEOptions } from '@/lib/llm/claudeSSE'

type Stop = 'end_turn' | 'max_tokens'
/** The model writes these pieces and then stops, or breaks off. */
const model = (pieces: string[], end: Stop | Error = 'end_turn') =>
  vi.mocked(callClaudeStream).mockImplementation(async (opts) => {
    const rest = [...pieces]
    return new ReadableStream<string>({
      pull(controller) {
        const next = rest.shift()
        if (next !== undefined) return controller.enqueue(next)
        if (end instanceof Error) return controller.error(end)
        opts.onStreamComplete?.({ stopReason: end })
        controller.close()
      },
    })
  })
const wire = async (opts: Partial<ClaudeSSEOptions> = {}) => {
  const res = await streamClaudeAsSSE({ systemPrompt: 's', userPrompt: 'u', ...opts })
  return res.text()
}

beforeEach(() => void vi.mocked(callClaudeStream).mockReset())
afterEach(() => vi.useRealTimers())

describe('without the option the stream is what it always was', () => {
  const HELLO = 'data: {"content":"Hel","done":false}\n\ndata: {"content":"lo","done":false}\n\n'

  it.each([undefined, true])('sendText %s: every piece, then the last frame', async (sendText) => {
    model(['Hel', 'lo'])
    expect(await wire({ sendText })).toBe(`${HELLO}data: {"content":"","done":true}\n\n`)
  })

  it('with a transform and a last word', async () => {
    model(['Hel', 'lo'])
    const all = { transform: (t: string) => t.toUpperCase(), finalize: (t: string) => `(${t})` }
    expect(await wire(all)).toBe(
      'data: {"content":"HEL","done":false}\n\ndata: {"content":"LO","done":false}\n\n' +
        'data: {"content":"(HELLO)","done":true}\n\n'
    )
  })

  it('empty, cut off, broken before the first word and broken in the middle', async () => {
    model([])
    expect(await wire()).toBe('data: {"content":"","done":true,"error":"empty_response"}\n\n')
    model(['Hel', 'lo'], 'max_tokens')
    expect(await wire({ enableContinuation: true, maxContinuations: 0 })).toBe(
      `${HELLO}data: {"content":"","done":true,"incomplete":true}\n\n`
    )
    model([], new Error('no line'))
    expect(await wire()).toBe('data: {"content":"","done":true,"error":"no line"}\n\n')
    model(['Hel', 'lo'], new Error('no line'))
    expect(await wire()).toBe(`${HELLO}data: {"content":"","done":true,"error":"no line"}\n\n`)
  })
})

describe('sendText: false', () => {
  it('keeps the text on the server and hands it over whole', async () => {
    model(['A secret ', 'draft.'])
    const onComplete = vi.fn()
    expect(await wire({ sendText: false, onComplete })).toBe('data: {"content":"","done":true}\n\n')
    expect(onComplete.mock.calls).toEqual([['A secret draft.']])
  })

  it('also when it breaks off: the callback learns it, the browser gets no word of it', async () => {
    model(['A secret '], new Error('no line'))
    const onComplete = vi.fn()
    // Not the reason either: only the caller knows what the reader has in the end.
    expect(await wire({ sendText: false, onComplete })).toBe('data: {"content":"","done":true}\n\n')
    expect(onComplete.mock.calls).toEqual([['A secret ', { incomplete: true }]])
  })

  it('empty: the failure hook runs once, as always', async () => {
    model([])
    const onFailure = vi.fn()
    expect(await wire({ sendText: false, onFailure })).toBe('data: {"content":"","done":true}\n\n')
    expect(onFailure).toHaveBeenCalledTimes(1)
  })

  it('shows signs of life while the model thinks', async () => {
    vi.useFakeTimers({ now: 0 })
    let write!: () => void
    const thinking = new Promise<void>((done) => (write = done))
    vi.mocked(callClaudeStream).mockResolvedValue(
      new ReadableStream<string>({
        async start(controller) {
          await thinking
          controller.enqueue('A secret draft.')
          controller.close()
        },
      })
    )
    const seen = wire({ sendText: false })
    await vi.advanceTimersByTimeAsync(21_000)
    write()
    expect(await seen).toBe(': hb 10000\n\n: hb 20000\n\ndata: {"content":"","done":true}\n\n')
  })

  it('is not handed on to the model call', async () => {
    model(['x'])
    await wire({ sendText: false })
    expect(vi.mocked(callClaudeStream).mock.calls[0][0]).not.toHaveProperty('sendText')
  })
})

describe('stopSignal', () => {
  const thinks = () =>
    vi.mocked(callClaudeStream).mockImplementation(
      async ({ abortSignal }) =>
        new ReadableStream<string>({
          start: (c) => abortSignal!.addEventListener('abort', () => c.error(new Error('aborted'))),
        })
    )

  it('ends the writing also when it goes on without a reader, and the hook runs once', async () => {
    thinks()
    const stop = new AbortController()
    const onFailure = vi.fn()
    const res = await streamClaudeAsSSE({
      systemPrompt: 's',
      userPrompt: 'u',
      keepGeneratingOnDisconnect: true,
      stopSignal: stop.signal,
      onFailure,
    })
    stop.abort()
    await res.text()
    expect(onFailure).toHaveBeenCalledTimes(1)
  })

  it('a reader who leaves does not end it, and the signal is not handed on', async () => {
    thinks()
    const tab = new AbortController()
    await streamClaudeAsSSE({
      systemPrompt: 's',
      userPrompt: 'u',
      keepGeneratingOnDisconnect: true,
      abortSignal: tab.signal,
      stopSignal: new AbortController().signal,
    })
    tab.abort()
    const [asked] = vi.mocked(callClaudeStream).mock.calls[0]
    expect(asked.abortSignal!.aborted).toBe(false)
    expect(asked).not.toHaveProperty('stopSignal')
  })
})
