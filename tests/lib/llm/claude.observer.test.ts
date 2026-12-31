// The numbers a stream call tells its observer: which requests went out, and what the service says they used.
// The request itself and the text that comes back are the same with and without an observer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  callClaudeStream,
  type ClaudeCallObserver,
  type ClaudeStreamReport,
} from '@/lib/llm/claude'
import { streamClaudeAsSSE, type StreamSettled } from '@/lib/llm/claudeSSE'
import { pricingFor, resolveLlmPolicy } from '@/lib/config/llm-policy'

const feature = 'counselor.realtime' as const
const { model } = resolveLlmPolicy(feature)
const ask = { systemPrompt: 'Be kind.', userPrompt: 'Hello?', feature }

const frame = (data: object) => `data: ${JSON.stringify(data)}\n\n`
const START = {
  type: 'message_start',
  message: {
    model,
    usage: { input_tokens: 90, cache_read_input_tokens: 7, cache_creation_input_tokens: 3000 },
  },
}
const TEXT = { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hi there' } }
const END = (stop: string, usage: object) => ({
  type: 'message_delta',
  delta: { stop_reason: stop },
  usage,
})
const answer = (...events: object[]) =>
  new Response(events.map(frame).join(''), { headers: { 'Content-Type': 'text/event-stream' } })

const sent: string[] = []
const play = (...answers: Array<() => Response>) => {
  vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
    sent.push(String(init?.body))
    return answers[Math.min(sent.length, answers.length) - 1]()
  })
}
function watch() {
  const requests: string[] = []
  const reports: ClaudeStreamReport[] = []
  const observer: ClaudeCallObserver = {
    onRequest: (why, asked) => {
      expect(asked).toBe(model)
      requests.push(why)
    },
    onFinished: (r) => void reports.push(r),
  }
  return { requests, reports, observer }
}
const textOf = async (stream: ReadableStream<string>) => {
  let all = ''
  for await (const part of stream as unknown as AsyncIterable<string>) all += part
  return all
}

beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = 'made-up'
  sent.length = 0
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('callClaudeStream observer', () => {
  it('tells the tokens, the thinking part of them and the price; the request stays the same', async () => {
    play(() =>
      answer(
        START,
        TEXT,
        END('end_turn', { output_tokens: 50, output_tokens_details: { thinking_tokens: 20 } })
      )
    )
    const { requests, reports, observer } = watch()
    expect(await textOf(await callClaudeStream({ ...ask, observer }))).toBe('Hi there')
    await textOf(await callClaudeStream(ask))
    expect(sent[1]).toBe(sent[0])
    expect(requests).toEqual(['first'])
    const p = pricingFor(model)
    expect(reports).toEqual([
      {
        requestedModel: model,
        servedModel: model,
        fallback: false,
        complete: true,
        usage: {
          inputTokens: 90,
          outputTokens: 50,
          cacheReadTokens: 7,
          cacheWriteTokens: 3000,
          thinkingTokens: 20,
          usd: (90 * p.input + 50 * p.output + 7 * p.cacheRead + 3000 * p.cacheWrite1h) / 1e6,
        },
      },
    ])
  })

  it('says nothing about thinking when the service does not', async () => {
    play(() => answer(START, TEXT, END('end_turn', { output_tokens: 50 })))
    const { reports, observer } = watch()
    await textOf(await callClaudeStream({ ...ask, observer }))
    expect(reports[0].usage).not.toHaveProperty('thinkingTokens')
  })

  it('a request that another model answered: its name, and the tokens of both tries', async () => {
    const iterations = [
      { type: 'message', model, input_tokens: 90, output_tokens: 4 },
      { type: 'fallback_message', model: 'claude-other', input_tokens: 90, output_tokens: 40 },
    ]
    play(() => answer(START, TEXT, END('end_turn', { output_tokens: 40, iterations })))
    const { reports, observer } = watch()
    await textOf(await callClaudeStream({ ...ask, observer }))
    expect(reports[0]).toMatchObject({
      requestedModel: model,
      servedModel: 'claude-other',
      fallback: true,
      usage: { inputTokens: 180, outputTokens: 44 },
    })
  })

  it('a stream that breaks: what was told so far, marked as not complete, before the reader hears of it', async () => {
    play(() => answer(START, TEXT, { type: 'error', error: { type: 'overloaded_error' } }))
    const { reports, observer } = watch()
    const stream = await callClaudeStream({ ...ask, observer })
    await expect(textOf(stream)).rejects.toThrow('overloaded_error')
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({
      complete: false,
      usage: { inputTokens: 90, cacheWriteTokens: 3000, outputTokens: 0 },
    })
  })

  it('counts the retry before the first letter', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    play(
      () => new Response('busy', { status: 529 }),
      () => answer(START, TEXT, END('end_turn', { output_tokens: 5 }))
    )
    const { requests, reports, observer } = watch()
    const reading = callClaudeStream({ ...ask, observer }).then(textOf)
    await vi.advanceTimersByTimeAsync(5_000)
    await reading
    expect(requests).toEqual(['first', 'retry'])
    expect(reports).toHaveLength(1)
  })

  it('an observer that throws changes nothing', async () => {
    play(() => answer(START, TEXT, END('end_turn', { output_tokens: 5 })))
    const boom = () => {
      throw new Error('no')
    }
    const observer = { onRequest: boom, onFinished: boom }
    expect(await textOf(await callClaudeStream({ ...ask, observer }))).toBe('Hi there')
  })
})

describe('streamClaudeAsSSE: first letter and end', () => {
  const run = async (more: object = {}) => {
    const ends: StreamSettled[] = []
    const onFirstText = vi.fn()
    const watched = watch()
    const res = await streamClaudeAsSSE({
      ...ask,
      onFirstText,
      onSettled: (end) => void ends.push(end),
      observer: watched.observer,
      ...more,
    })
    return { ...watched, body: await res.text(), ends, onFirstText }
  }

  it('one first letter, one end, and the same bytes as without the hooks', async () => {
    play(() => answer(START, TEXT, TEXT, END('end_turn', { output_tokens: 5 })))
    const { body, ends, onFirstText } = await run()
    expect(onFirstText).toHaveBeenCalledTimes(1)
    expect(ends).toEqual([{ text: 'Hi thereHi there', end: 'complete' }])
    expect(await (await streamClaudeAsSSE(ask)).text()).toBe(body)
  })

  it('an answer that is written on: one end, the second request counted as a continuation', async () => {
    play(
      () => answer(START, TEXT, END('max_tokens', { output_tokens: 5 })),
      () => answer(START, TEXT, END('end_turn', { output_tokens: 5 }))
    )
    const { requests, reports, ends } = await run({ enableContinuation: true })
    expect(requests).toEqual(['first', 'continuation'])
    expect(reports).toHaveLength(2)
    expect(ends.map((e) => e.end)).toEqual(['complete'])
  })

  it('cut at the length limit, and an error before the first letter', async () => {
    play(() => answer(START, TEXT, END('max_tokens', { output_tokens: 5 })))
    const cut = await run({ enableContinuation: true, maxContinuations: 0 })
    expect(cut.ends).toEqual([{ text: 'Hi there', end: 'cut' }])

    sent.length = 0
    play(() => new Response('no', { status: 400 }))
    const failed = await run({ enableContinuation: true })
    expect(failed.ends).toEqual([{ text: '', end: 'error' }])
    expect(failed.onFirstText).not.toHaveBeenCalled()
    expect(failed.requests).toEqual(['first'])
    expect(failed.reports).toEqual([])
  })

  it('hooks that throw change nothing', async () => {
    play(() => answer(START, TEXT, END('end_turn', { output_tokens: 5 })))
    const boom = () => {
      throw new Error('no')
    }
    const { body } = await run({ onFirstText: boom, onSettled: boom })
    expect(body).toContain('Hi there')
    expect(body).not.toContain('error')
  })
})
