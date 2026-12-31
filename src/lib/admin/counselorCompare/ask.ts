// Sends the prepared requests to the AI service, unchanged, and keeps every answer unchanged, also a broken one.
import { calculateCallUsd } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'
import { claim, keep, type Answer } from './book'
import type { Call } from './questions'

const SERVICE = 'https://api.anthropic.com/v1/messages'
/** The function has 300 seconds. What is still running shortly before that is ended in an orderly way. */
const ROUND_MS = 285_000
/** A new question starts only while there is time for a long answer: one that is cut off is paid for all the same. */
const ANSWER_MS = 210_000
/** After an answer has come, the book has until here to take it: it is paid for. */
const KEEP_MS = 294_000
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
const again = (status: number) => status === 429 || status >= 500

export async function ask(call: Call, signal: AbortSignal): Promise<Answer> {
  const started = Date.now()
  const got: Answer = { at: started, text: '', blocks: [], retries: 0, complete: false }
  try {
    let res: Response
    for (;;) {
      res = await fetch(SERVICE, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY ?? '',
          'anthropic-version': '2023-06-01',
          'anthropic-beta': call.beta,
        },
        body: JSON.stringify(call.body),
        signal,
      })
      got.status = res.status
      if (!again(res.status) || got.retries >= 2) break
      got.retries += 1
      await res.body?.cancel()
      const seconds = Math.min(30, Number(res.headers.get('retry-after')) || 10)
      await pause(seconds * 1000)
    }
    if (!res.ok || !res.body) {
      // A refused request costs nothing.
      return { ...got, usd: 0, error: (await res.text()).slice(0, 500) }
    }
    let rest = ''
    const decoder = new TextDecoder()
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const lines = (rest + decoder.decode(value, { stream: true })).split('\n')
      rest = lines.pop() ?? ''
      for (const line of lines) if (line.startsWith('data: {')) note(got, line.slice(6), started)
    }
  } catch (err) {
    got.error = err instanceof Error ? `${err.name}: ${err.message}` : String(err)
  }
  got.totalMs = Date.now() - started
  if (got.complete) {
    got.usd = calculateCallUsd(
      got.usage as Parameters<typeof calculateCallUsd>[0],
      got.model,
      call.body.model
    )
  } else if (got.model === call.body.model && !got.blocks.includes('fallback')) {
    const usage = { ...got.usage, output_tokens: call.body.max_tokens, iterations: undefined }
    got.atMost = calculateCallUsd(usage, got.model, call.body.model)
  }
  return got
}

/** One event of the service. */
function note(got: Answer, data: string, started: number): void {
  const e = JSON.parse(data)
  if (e.type === 'message_start') {
    got.model = e.message.model
    got.usage = { ...e.message.usage }
  } else if (e.type === 'content_block_start') {
    got.blocks.push(e.content_block.type)
    got.text += e.content_block.text ?? ''
  } else if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
    got.firstMs ??= Date.now() - started
    got.text += e.delta.text
  } else if (e.type === 'message_delta') {
    got.usage = { ...got.usage, ...e.usage }
    got.stop = e.delta?.stop_reason ?? got.stop
  } else if (e.type === 'message_stop') got.complete = true
  else if (e.type === 'error') got.error = JSON.stringify(e.error).slice(0, 500)
}

/**
 * One server function's worth of questions: whenever one is answered, the next ones go.
 * @param started when the server function began
 */
export async function round(started = Date.now()): Promise<void> {
  const end = started + ROUND_MS
  const signal = AbortSignal.timeout(Math.max(1, end - Date.now()))
  const running = new Set<Promise<void>>()
  const one = async (call: Call) => {
    const answer = await ask(call, signal)
    logger.info('[counselor-compare] answer', {
      call: call.id,
      complete: answer.complete,
      status: answer.status,
      usd: answer.usd,
      ms: answer.totalMs,
    })
    for (;;) {
      try {
        return await keep(call, answer)
      } catch (err) {
        if (Date.now() - started > KEEP_MS) throw err
        logger.warn('[counselor-compare] keeping the answer again', { call: call.id })
        await pause(2_000)
      }
    }
  }
  let failed: unknown
  try {
    while (!failed) {
      while (end - Date.now() > ANSWER_MS) {
        const call = await claim()
        if (!call) break
        const work: Promise<void> = one(call)
          .catch((err: unknown) => void (failed = err))
          .finally(() => running.delete(work))
        running.add(work)
      }
      if (!running.size) break
      await Promise.race(running)
    }
  } catch (err) {
    failed = err
  }
  if (failed) logger.error('[counselor-compare] round ended early', failed)
  await Promise.all(running)
}
