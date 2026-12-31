// Stands where fetch stands. A free run never leaves the computer: a short made-up answer comes back. A paid run sends
// the very same request on, but only to the AI service, only while the purse allows it, and reads the usage as it
// passes by. Every other address is refused.
import { calculateCallUsd } from '../../src/lib/llm/claude'
import { worstCaseCallUsd } from '../../src/lib/config/llm-policy'
import type { Purse } from './spend'
import { inputTokensOf, type ApiBody } from './tokens'

const SERVICE = 'https://api.anthropic.com/v1/messages'
/** The token count is an estimate; the purse counts with a quarter more. */
const MARGIN = 1.25

export interface ApiCall {
  body: ApiBody
  /** The optional parts of the service that the site asks for by name. */
  beta?: string
  status: number
  model?: string
  usage?: Record<string, unknown>
  stop?: string
  /** The answer came to its end, so the usage is the whole usage. */
  complete: boolean
  usd?: number
}

export const worstUsdOf = (body: ApiBody): number =>
  worstCaseCallUsd({
    model: body.model,
    inputTokens: inputTokensOf(body) * MARGIN,
    maxOutputTokens: body.max_tokens,
  })

const encoder = new TextEncoder()
const event = (type: string, data: object) =>
  encoder.encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)

/** A made-up answer in the wire format of the service. Costs nothing. */
export function madeUpAnswer(text: string, model: string): Response {
  const events = [
    event('message_start', {
      message: { id: 'm', model, usage: { input_tokens: 1, output_tokens: 1 } },
    }),
    event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    event('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }),
    event('content_block_stop', { index: 0 }),
    event('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } }),
    event('message_stop', {}),
  ]
  const body = new ReadableStream({
    start(c) {
      for (const e of events) c.enqueue(e)
      c.close()
    },
  })
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}

/** A line that is no JSON is none of our business: the site's own reader decides about it. */
const parsed = (text: string) => {
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

/** Reads one event of the service into the call. */
function note(call: ApiCall, line: string): void {
  if (!line.startsWith('data: {')) return
  const e = parsed(line.slice(6))
  if (e.type === 'message_start') {
    call.model = e.message?.model
    call.usage = { ...e.message?.usage }
  } else if (e.type === 'message_delta') {
    call.usage = { ...call.usage, ...e.usage }
    call.stop = e.delta?.stop_reason ?? call.stop
  } else if (e.type === 'message_stop') call.complete = true
}

/** Passes the bytes on unchanged and reads along. When the reader stops, the service is told to stop too. */
function readAlong(res: Response, call: ApiCall, onEnd: () => void): Response {
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  let over = false
  const end = () => {
    if (!over) onEnd()
    over = true
  }
  const body = new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        const { done, value } = await reader.read()
        if (done) {
          end()
          return c.close()
        }
        const lines = (rest + decoder.decode(value, { stream: true })).split('\n')
        rest = lines.pop() ?? ''
        for (const line of lines) note(call, line)
        c.enqueue(value)
      } catch (err) {
        end()
        c.error(err)
      }
    },
    async cancel(reason) {
      end()
      await reader.cancel(reason)
    },
  })
  return new Response(body, { status: res.status, headers: res.headers })
}

export interface EvalFetch {
  /** What a free run answers. */
  madeUp: (body: ApiBody) => string
  /** Only in a paid run. */
  paid?: { send: typeof fetch; purse: Purse; what: () => string }
  onCall: (call: ApiCall) => void
}

export function evalFetch({ madeUp, paid, onCall }: EvalFetch): typeof fetch {
  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url !== SERVICE) throw new Error(`counselor-eval: ${new URL(url).host} is not allowed`)
    const body = JSON.parse(String(init?.body)) as ApiBody
    const beta = new Headers(init?.headers).get('anthropic-beta') ?? undefined
    const call: ApiCall = { body, beta, status: 200, complete: false }
    if (!paid) {
      onCall(call)
      return readAlong(madeUpAnswer(madeUp(body), body.model), call, () => {})
    }
    const settle = paid.purse.take(worstUsdOf(body), paid.what())
    onCall(call)
    // A connection that breaks here may still be billed: the purse keeps the worst case.
    const res = await paid.send(input, init)
    call.status = res.status
    if (!res.ok || !res.body) {
      settle(0)
      return res
    }
    return readAlong(res, call, () => {
      if (!call.complete || !call.usage) return
      call.usd = calculateCallUsd(call.usage, call.model ?? body.model, body.model)
      settle(call.usd)
    })
  }
}
