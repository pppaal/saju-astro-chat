/**
 * streamClaudeWithContinuation — auto-continuation (prefill) loop.
 *
 * This wrapper is the most billing-sensitive LLM path: counselors rely on it to
 * stitch a single user-visible answer across multiple Anthropic rounds whenever
 * a round ends on stop_reason='max_tokens'. The tests below mock the underlying
 * callClaudeStream (same vi.mock style as claudeSSE.abort.test.ts) and assert:
 *   (a) single round under max_tokens → no continuation
 *   (b) max_tokens → prefill continuation loop stitches output
 *   (c) trailing-whitespace is trimmed before becoming the prefill
 *   (d) maxTotalOutputChars cap stops the loop
 *   (e) abort between rounds halts before burning more output tokens
 *   (f) partial-on-error degradation (keep what we have, don't reject)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { CallClaudeOptions } from '@/lib/llm/claude'

vi.mock('@/lib/llm/claude', () => ({
  callClaudeStream: vi.fn(),
}))

import { streamClaudeWithContinuation } from '@/lib/llm/claudeWithContinuation'
import { callClaudeStream } from '@/lib/llm/claude'

/**
 * Build a mock callClaudeStream round result: enqueues each chunk, fires
 * onStreamComplete with the given stopReason (mirroring real claude.ts which
 * fires it as the stream finishes), then closes.
 */
function makeRound(
  chunks: string[],
  stopReason: 'end_turn' | 'max_tokens' | 'stop_sequence' | 'refusal' | null
) {
  return (opts: CallClaudeOptions): Promise<ReadableStream<string>> => {
    return Promise.resolve(
      new ReadableStream<string>({
        start(controller) {
          for (const c of chunks) controller.enqueue(c)
          opts.onStreamComplete?.({ stopReason })
          controller.close()
        },
      })
    )
  }
}

/** Drain a ReadableStream<string> into the concatenated text + chunk array. */
async function drain(stream: ReadableStream<string>): Promise<{ text: string; chunks: string[] }> {
  const reader = stream.getReader()
  const chunks: string[] = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
  }
  return { text: chunks.join(''), chunks }
}

const baseOpts = { systemPrompt: 's', userPrompt: 'u' } as const

describe('streamClaudeWithContinuation', () => {
  beforeEach(() => {
    // mockReset (not clearAllMocks) so any unconsumed mockImplementationOnce
    // queue from a prior test cannot bleed into the next one.
    vi.mocked(callClaudeStream).mockReset()
  })

  it('(a) completes in a single round when stop_reason is not max_tokens', async () => {
    vi.mocked(callClaudeStream).mockImplementationOnce(makeRound(['hello ', 'world'], 'end_turn'))

    const stream = await streamClaudeWithContinuation({ ...baseOpts })
    const { text } = await drain(stream)

    expect(text).toBe('hello world')
    // No continuation → exactly one upstream call.
    expect(callClaudeStream).toHaveBeenCalledTimes(1)
    // First round must NOT carry a prefill.
    expect(vi.mocked(callClaudeStream).mock.calls[0][0].prefillAssistant).toBeUndefined()
  })

  it('(b) loops on max_tokens and stitches output across rounds with prefill', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['part-one'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['-part-two'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['-part-three'], 'end_turn'))

    const stream = await streamClaudeWithContinuation({ ...baseOpts })
    const { text } = await drain(stream)

    expect(text).toBe('part-one-part-two-part-three')
    expect(callClaudeStream).toHaveBeenCalledTimes(3)

    const calls = vi.mocked(callClaudeStream).mock.calls
    // Round 1: no prefill, base label.
    expect(calls[0][0].prefillAssistant).toBeUndefined()
    expect(calls[0][0].label).toBe('claude-stream')
    // Round 2: prefill = everything accumulated so far, continuation label.
    expect(calls[1][0].prefillAssistant).toBe('part-one')
    expect(calls[1][0].label).toBe('claude-stream:cont1')
    // Round 3: prefill = round1 + round2 accumulation.
    expect(calls[2][0].prefillAssistant).toBe('part-one-part-two')
    expect(calls[2][0].label).toBe('claude-stream:cont2')
  })

  it('(b2) stops continuing after maxContinuations even if still max_tokens', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['a'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['b'], 'max_tokens'))

    // maxContinuations: 1 → at most 2 rounds total.
    const stream = await streamClaudeWithContinuation({ ...baseOpts, maxContinuations: 1 })
    const { text } = await drain(stream)

    expect(text).toBe('ab')
    expect(callClaudeStream).toHaveBeenCalledTimes(2)
  })

  it('(c) trims trailing whitespace before using accumulated text as prefill', async () => {
    // max_tokens truncation often lands on a token boundary ending in \n/space.
    // Anthropic rejects assistant content with trailing whitespace, so the
    // wrapper must trim before prefilling — but the user-facing output keeps it.
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['line one\n\n  '], 'max_tokens'))
      .mockImplementationOnce(makeRound(['line two'], 'end_turn'))

    const stream = await streamClaudeWithContinuation({ ...baseOpts })
    const { text } = await drain(stream)

    // User still sees the original whitespace in the stitched output.
    expect(text).toBe('line one\n\n  line two')
    // But the prefill sent upstream is trimmed of trailing whitespace.
    expect(vi.mocked(callClaudeStream).mock.calls[1][0].prefillAssistant).toBe('line one')
  })

  it('(c2) sends undefined prefill when accumulated text is all whitespace', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['   \n '], 'max_tokens'))
      .mockImplementationOnce(makeRound(['real content'], 'end_turn'))

    const stream = await streamClaudeWithContinuation({ ...baseOpts })
    await drain(stream)

    // trim → empty → prefill must be undefined (prefilling empty is meaningless
    // and would still trip the Anthropic constraint).
    expect(vi.mocked(callClaudeStream).mock.calls[1][0].prefillAssistant).toBeUndefined()
  })

  it('(d) stops the loop when maxTotalOutputChars cap is reached', async () => {
    // Round 1 alone exceeds the cap → loop must terminate without a 2nd call.
    vi.mocked(callClaudeStream).mockImplementationOnce(makeRound(['xxxxxxxxxx'], 'max_tokens'))

    const stream = await streamClaudeWithContinuation({
      ...baseOpts,
      maxTotalOutputChars: 5,
    })
    const { text } = await drain(stream)

    // Cap is enforced mid-drain; the chunk that crosses the cap is still
    // delivered before close (the wrapper enqueues then checks).
    expect(text).toBe('xxxxxxxxxx')
    expect(callClaudeStream).toHaveBeenCalledTimes(1)
  })

  it('(d2) does not continue when accumulated length already meets the cap', async () => {
    // Exactly at cap after round 1 → even though stop_reason is max_tokens,
    // the accumulated.length < maxTotalOutputChars guard blocks continuation.
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['12345'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['SHOULD-NOT-APPEAR'], 'end_turn'))

    const stream = await streamClaudeWithContinuation({
      ...baseOpts,
      maxTotalOutputChars: 5,
    })
    const { text } = await drain(stream)

    expect(text).toBe('12345')
    expect(callClaudeStream).toHaveBeenCalledTimes(1)
  })

  it('(e) aborts between rounds without starting the next upstream call', async () => {
    const ctrl = new AbortController()

    vi.mocked(callClaudeStream)
      .mockImplementationOnce((opts) =>
        Promise.resolve(
          new ReadableStream<string>({
            start(controller) {
              controller.enqueue('round-one')
              // Simulate the client giving up right as round 1 finishes — abort
              // lands between rounds.
              ctrl.abort()
              opts.onStreamComplete?.({ stopReason: 'max_tokens' })
              controller.close()
            },
          })
        )
      )
      .mockImplementationOnce(makeRound(['round-two'], 'end_turn'))

    const stream = await streamClaudeWithContinuation({ ...baseOpts, abortSignal: ctrl.signal })
    const { text } = await drain(stream)

    // Round 1 content is delivered; round 2 is never started.
    expect(text).toBe('round-one')
    expect(callClaudeStream).toHaveBeenCalledTimes(1)
  })

  it('(e2) propagates the abortSignal into every upstream call', async () => {
    const ctrl = new AbortController()
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['a'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['b'], 'end_turn'))

    const stream = await streamClaudeWithContinuation({ ...baseOpts, abortSignal: ctrl.signal })
    await drain(stream)

    const calls = vi.mocked(callClaudeStream).mock.calls
    expect(calls[0][0].abortSignal).toBe(ctrl.signal)
    expect(calls[1][0].abortSignal).toBe(ctrl.signal)
  })

  it('(f) keeps partial output when a continuation round call throws', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['kept-partial'], 'max_tokens'))
      .mockRejectedValueOnce(new Error('upstream 500 on continuation'))

    const stream = await streamClaudeWithContinuation({ ...baseOpts })
    // Must NOT reject — degrade to partial.
    const { text } = await drain(stream)

    expect(text).toBe('kept-partial')
    expect(callClaudeStream).toHaveBeenCalledTimes(2)
  })

  it('(f2) keeps partial output when a continuation stream errors mid-read', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['first-round'], 'max_tokens'))
      .mockImplementationOnce(() => {
        // Deliver one partial chunk on the first pull, then error on the next —
        // models a stream that breaks AFTER some content already reached the
        // consumer (enqueue+error in the same start() would let the error
        // supersede the queued chunk before it's ever read).
        let pulls = 0
        return Promise.resolve(
          new ReadableStream<string>({
            pull(controller) {
              pulls += 1
              if (pulls === 1) {
                controller.enqueue('-second-partial')
              } else {
                controller.error(new Error('stream blew up mid-continuation'))
              }
            },
          })
        )
      })

    const stream = await streamClaudeWithContinuation({ ...baseOpts })
    const { text } = await drain(stream)

    // Partial from the failed continuation is preserved; no rejection.
    expect(text).toBe('first-round-second-partial')
  })

  it('(f3) rejects when the very first round call throws (nothing to degrade to)', async () => {
    vi.mocked(callClaudeStream).mockRejectedValueOnce(new Error('first round failed'))

    const stream = await streamClaudeWithContinuation({ ...baseOpts })
    await expect(drain(stream)).rejects.toThrow('first round failed')
  })

  it('(f4) rejects when the first round stream errors before any content', async () => {
    vi.mocked(callClaudeStream).mockImplementationOnce(() =>
      Promise.resolve(
        new ReadableStream<string>({
          start(controller) {
            controller.error(new Error('first stream errored empty'))
          },
        })
      )
    )

    const stream = await streamClaudeWithContinuation({ ...baseOpts })
    await expect(drain(stream)).rejects.toThrow('first stream errored empty')
  })

  // onTruncated — 잘린 종료 신호(과금 정확성: 소비자가 미완 표시에 사용).
  it('(g) does NOT fire onTruncated on a natural end_turn finish', async () => {
    vi.mocked(callClaudeStream).mockImplementationOnce(makeRound(['done'], 'end_turn'))
    const onTruncated = vi.fn()
    const stream = await streamClaudeWithContinuation({ ...baseOpts, onTruncated })
    await drain(stream)
    expect(onTruncated).not.toHaveBeenCalled()
  })

  it('(h) fires onTruncated once when continuation is exhausted still on max_tokens', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['a'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['b'], 'max_tokens'))
    const onTruncated = vi.fn()
    // maxContinuations:1 → 2 rounds, both max_tokens → 잘린 채 종료.
    const stream = await streamClaudeWithContinuation({
      ...baseOpts,
      maxContinuations: 1,
      onTruncated,
    })
    await drain(stream)
    expect(onTruncated).toHaveBeenCalledTimes(1)
  })

  it('(i) fires onTruncated once when the maxTotalOutputChars cap is hit', async () => {
    vi.mocked(callClaudeStream).mockImplementationOnce(makeRound(['xxxxxxxxxx'], 'max_tokens'))
    const onTruncated = vi.fn()
    const stream = await streamClaudeWithContinuation({
      ...baseOpts,
      maxTotalOutputChars: 5,
      onTruncated,
    })
    await drain(stream)
    expect(onTruncated).toHaveBeenCalledTimes(1)
  })

  it('(j) fires onTruncated when a continuation round throws (partial degrade)', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['kept'], 'max_tokens'))
      .mockRejectedValueOnce(new Error('upstream 500 on continuation'))
    const onTruncated = vi.fn()
    const stream = await streamClaudeWithContinuation({ ...baseOpts, onTruncated })
    await drain(stream)
    // 이어쓰기 실패로 잘린 partial → 미완 신호.
    expect(onTruncated).toHaveBeenCalledTimes(1)
  })
})

// The counselor model (counselor.realtime, compatibility.counselor) rejects assistant
// prefill, so claude.ts sends continuation as a user turn and the model restarts by
// repeating the last few words. The wrapper must hold the start of that round and
// cut the overlap.
describe('streamClaudeWithContinuation — stopping at the deadline', () => {
  beforeEach(() => {
    vi.mocked(callClaudeStream).mockReset()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  /** One word a second, until the caller aborts — as the real client does. */
  const endless = (words: number) => async (opts: CallClaudeOptions) =>
    new ReadableStream<string>({
      async start(controller) {
        for (let i = 0; i < words; i++) {
          await new Promise((r) => setTimeout(r, 1_000))
          if (opts.abortSignal?.aborted) {
            controller.error(new DOMException('aborted', 'AbortError'))
            return
          }
          controller.enqueue(`w${i} `)
        }
        opts.onStreamComplete?.({ stopReason: 'end_turn' })
        controller.close()
      },
    })

  it('keeps what is written and marks it as cut off', async () => {
    vi.mocked(callClaudeStream).mockImplementation(endless(100))
    const onTruncated = vi.fn()
    const read = drain(
      await streamClaudeWithContinuation({
        ...baseOpts,
        onTruncated,
        deadlineAt: Date.now() + 5_500,
      })
    )
    await vi.advanceTimersByTimeAsync(10_000)
    expect((await read).text).toBe('w0 w1 w2 w3 w4 ')
    expect(onTruncated).toHaveBeenCalledTimes(1)
    expect(callClaudeStream).toHaveBeenCalledTimes(1)
  })

  it('an answer that ends in time is whole, also when the deadline passes afterwards', async () => {
    vi.mocked(callClaudeStream).mockImplementation(endless(3))
    const onTruncated = vi.fn()
    const read = drain(
      await streamClaudeWithContinuation({
        ...baseOpts,
        onTruncated,
        deadlineAt: Date.now() + 5_500,
      })
    )
    await vi.advanceTimersByTimeAsync(20_000)
    expect((await read).text).toBe('w0 w1 w2 ')
    expect(onTruncated).not.toHaveBeenCalled()
  })

  it('without a single word it fails like any other call that gave nothing', async () => {
    vi.mocked(callClaudeStream).mockImplementation(endless(100))
    const read = drain(
      await streamClaudeWithContinuation({ ...baseOpts, deadlineAt: Date.now() + 500 })
    )
    const failed = expect(read).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(2_000)
    await failed
  })

  it('starts no new round when less than a minute is left', async () => {
    for (const [left, rounds] of [
      [59_000, 1],
      [61_000, 2],
    ]) {
      vi.mocked(callClaudeStream).mockReset()
      vi.mocked(callClaudeStream)
        .mockImplementationOnce(makeRound(['first '], 'max_tokens'))
        .mockImplementationOnce(makeRound(['second'], 'end_turn'))
      const onTruncated = vi.fn()
      await drain(
        await streamClaudeWithContinuation({
          ...baseOpts,
          onTruncated,
          deadlineAt: Date.now() + left,
        })
      )
      expect(callClaudeStream).toHaveBeenCalledTimes(rounds)
      expect(onTruncated).toHaveBeenCalledTimes(rounds === 1 ? 1 : 0)
    }
  })

  it('the caller can still stop it before the deadline', async () => {
    vi.mocked(callClaudeStream).mockImplementation(endless(100))
    const caller = new AbortController()
    const read = drain(
      await streamClaudeWithContinuation({
        ...baseOpts,
        abortSignal: caller.signal,
        deadlineAt: Date.now() + 90_000,
      })
    )
    await vi.advanceTimersByTimeAsync(2_500)
    caller.abort()
    await vi.advanceTimersByTimeAsync(2_000)
    expect((await read).text).toBe('w0 w1 ')
  })
})

describe('streamClaudeWithContinuation — user-turn continuation seams (no-prefill model)', () => {
  beforeEach(() => {
    vi.mocked(callClaudeStream).mockReset()
  })

  const sonnetOpts = { ...baseOpts, feature: 'counselor.realtime' as const }

  it('stitches the repeated anchor so the answer reads as one piece', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['This year favours ', 'your career'], 'max_tokens'))
      .mockImplementationOnce(
        makeRound(['your car', 'eer will flourish', ' if you keep going.'], 'end_turn')
      )

    const { text } = await drain(await streamClaudeWithContinuation({ ...sonnetOpts }))
    expect(text).toBe('This year favours your career will flourish if you keep going.')
    expect(vi.mocked(callClaudeStream).mock.calls[1][0].prefillAssistant).toBe(
      'This year favours your career'
    )
  })

  it('stitches a mid-word cut', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['You are entering a transf'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['entering a transformation phase.'], 'end_turn'))

    const { text } = await drain(await streamClaudeWithContinuation({ ...sonnetOpts }))
    expect(text).toBe('You are entering a transformation phase.')
  })

  it('streams long continuation rounds after the held head', async () => {
    const rest = 'x'.repeat(500)
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['Rest this spring.'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['this spring. ', 'Next, ', rest], 'end_turn'))

    const { text } = await drain(await streamClaudeWithContinuation({ ...sonnetOpts }))
    expect(text).toBe('Rest this spring. Next, ' + rest)
  })

  it('keeps the buffered head when the continuation stream errors', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['Steady days ahead.'], 'max_tokens'))
      .mockImplementationOnce(() => {
        // First pull delivers a short head (still under the hold size), the next
        // pull errors — the held head must still reach the consumer.
        let pulls = 0
        return Promise.resolve(
          new ReadableStream<string>({
            pull(controller) {
              pulls += 1
              if (pulls === 1) controller.enqueue('days ahead. Keep')
              else controller.error(new Error('mid-stream drop'))
            },
          })
        )
      })

    const onTruncated = vi.fn()
    const { text } = await drain(await streamClaudeWithContinuation({ ...sonnetOpts, onTruncated }))
    expect(text).toBe('Steady days ahead. Keep')
    expect(onTruncated).toHaveBeenCalledTimes(1)
  })

  it('applies the output cap to the flushed head', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['0123456789'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['0123456789abcdefghij'], 'end_turn'))

    const onTruncated = vi.fn()
    const { text } = await drain(
      await streamClaudeWithContinuation({ ...sonnetOpts, maxTotalOutputChars: 15, onTruncated })
    )
    expect(text).toBe('0123456789abcdefghij')
    expect(onTruncated).toHaveBeenCalledTimes(1)
  })

  it('stitches seams for the compat counselor too (same no-prefill model)', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['Your timing lines up in ', 'early spring'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['in early spring', ' for both of you.'], 'end_turn'))

    const { text } = await drain(
      await streamClaudeWithContinuation({ ...baseOpts, feature: 'compatibility.counselor' })
    )
    expect(text).toBe('Your timing lines up in early spring for both of you.')
  })

  it('does not continue after a refusal stop (continuation runs on max_tokens only)', async () => {
    vi.mocked(callClaudeStream).mockImplementationOnce(makeRound(['partial'], 'refusal'))

    const onTruncated = vi.fn()
    const { text } = await drain(await streamClaudeWithContinuation({ ...sonnetOpts, onTruncated }))
    expect(text).toBe('partial')
    expect(callClaudeStream).toHaveBeenCalledTimes(1)
    // A mid-stream refusal is not a finished answer: it is flagged so the cut-off marker is saved.
    expect(onTruncated).toHaveBeenCalledTimes(1)
  })

  it('round 1 max_tokens then round 2 refuses → truncated (not saved as complete)', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['Your spring months look '], 'max_tokens'))
      .mockImplementationOnce(makeRound([], 'refusal'))

    const onTruncated = vi.fn()
    const { text } = await drain(await streamClaudeWithContinuation({ ...sonnetOpts, onTruncated }))
    expect(text).toBe('Your spring months look ')
    expect(callClaudeStream).toHaveBeenCalledTimes(2)
    expect(onTruncated).toHaveBeenCalledTimes(1)
  })

  it('a natural end_turn is not truncated', async () => {
    vi.mocked(callClaudeStream).mockImplementationOnce(makeRound(['done.'], 'end_turn'))
    const onTruncated = vi.fn()
    await drain(await streamClaudeWithContinuation({ ...sonnetOpts, onTruncated }))
    expect(onTruncated).not.toHaveBeenCalled()
  })

  it('leaves the Haiku prefill path byte-identical (no seam handling)', async () => {
    vi.mocked(callClaudeStream)
      .mockImplementationOnce(makeRound(['your career'], 'max_tokens'))
      .mockImplementationOnce(makeRound(['your career again'], 'end_turn'))

    const { text, chunks } = await drain(
      await streamClaudeWithContinuation({ ...baseOpts, feature: 'tarot.interpret' })
    )
    // Prefill models continue mid-token; the wrapper must not cut anything.
    expect(text).toBe('your careeryour career again')
    expect(chunks).toEqual(['your career', 'your career again'])
  })
})

// End to end with the real claude.ts request builder (fetch mocked): the counselor's
// continuation round goes out as assistant(partial) + user(instruction) — never a
// trailing assistant prefill, which the counselor model rejects with a 400 — and keeps
// the same model, effort and thinking setting as round 1 (between_tools does not allow
// the effort to change mid-conversation).
describe('streamClaudeWithContinuation — counselor continuation request (real claude.ts)', () => {
  const ORIGINAL_FETCH = global.fetch
  const originalKey = process.env.ANTHROPIC_API_KEY

  function sse(events: unknown[]): Response {
    const enc = new TextEncoder()
    return new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          for (const ev of events) c.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`))
          c.close()
        },
      }),
      { status: 200 }
    )
  }
  const textRound = (text: string, stop: string) => [
    { type: 'content_block_delta', delta: { type: 'text_delta', text } },
    { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 1 } },
  ]

  beforeEach(async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key'
    const actual = await vi.importActual<typeof import('@/lib/llm/claude')>('@/lib/llm/claude')
    vi.mocked(callClaudeStream).mockReset()
    vi.mocked(callClaudeStream).mockImplementation(actual.callClaudeStream)
  })

  afterEach(() => {
    global.fetch = ORIGINAL_FETCH
    if (originalKey === undefined) delete process.env.ANTHROPIC_API_KEY
    else process.env.ANTHROPIC_API_KEY = originalKey
  })

  it.each(['counselor.realtime', 'compatibility.counselor'] as const)(
    '%s: round 2 is a user-turn continuation with the round-1 request settings',
    async (feature) => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(sse(textRound('This year favours your career', 'max_tokens')))
        .mockResolvedValueOnce(sse(textRound('your career will flourish.', 'end_turn')))
      global.fetch = fetchMock as unknown as typeof fetch
      const { CONTINUATION_USER_INSTRUCTION } =
        await vi.importActual<typeof import('@/lib/llm/claude')>('@/lib/llm/claude')

      const { text } = await drain(
        await streamClaudeWithContinuation({ ...baseOpts, feature, temperature: 0.7 })
      )
      expect(text).toBe('This year favours your career will flourish.')
      expect(fetchMock).toHaveBeenCalledTimes(2)

      const [r1, r2] = fetchMock.mock.calls.map((c) => JSON.parse(c[1].body))
      expect(r2.messages.slice(-2)).toEqual([
        { role: 'assistant', content: 'This year favours your career' },
        { role: 'user', content: CONTINUATION_USER_INSTRUCTION },
      ])
      for (const body of [r1, r2]) {
        expect(body.model).toBe('claude-opus-5-6')
        expect(body.output_config).toEqual({ effort: 'medium' })
        expect(body).not.toHaveProperty('thinking')
        expect(body).not.toHaveProperty('temperature')
        expect(body.messages[body.messages.length - 1].role).toBe('user')
      }
    }
  )
})
