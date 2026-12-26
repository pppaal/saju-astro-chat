// Stands in for the AI service: an SSE response in its wire format, played from
// a short script. Honours the abort signal of the request like a real fetch.

export type AnswerStep =
  | { text: string }
  /** Wait this many milliseconds. */
  | { wait: number }
  /** The service reports an error in the middle of the stream. */
  | { error: string }
  /** The service says why it stopped (end_turn, max_tokens, refusal). */
  | { stop: string }
  /** The connection closes without a word about why. */
  | { silence: true }
  /** Nothing more comes until the request is aborted. */
  | { hang: true }

const encoder = new TextEncoder()
const event = (type: string, data: object) =>
  encoder.encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)

export function answerStream(steps: AnswerStep[], signal?: AbortSignal | null): Response {
  const aborted = () =>
    Object.assign(new Error('This operation was aborted'), { name: 'AbortError' })
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      let gone = false
      const stopped = new Promise<void>((resolve) => {
        signal?.addEventListener('abort', () => {
          if (!gone) {
            gone = true
            c.error(aborted())
          }
          resolve()
        })
      })
      const send = (chunk: Uint8Array) => {
        if (!gone) c.enqueue(chunk)
      }
      const close = () => {
        if (!gone) c.close()
        gone = true
      }
      send(
        event('message_start', {
          message: { id: 'm', model: 'made-up', usage: { input_tokens: 10, output_tokens: 1 } },
        })
      )
      send(event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }))
      for (const step of steps) {
        if (gone) return
        if ('text' in step) {
          send(
            event('content_block_delta', {
              index: 0,
              delta: { type: 'text_delta', text: step.text },
            })
          )
          await Promise.resolve()
        } else if ('wait' in step) {
          await Promise.race([new Promise((r) => setTimeout(r, step.wait)), stopped])
        } else if ('error' in step) {
          send(event('error', { error: { type: step.error, message: 'made up' } }))
          return close()
        } else if ('stop' in step) {
          send(event('content_block_stop', { index: 0 }))
          send(
            event('message_delta', {
              delta: { stop_reason: step.stop },
              usage: { output_tokens: 5 },
            })
          )
          send(event('message_stop', {}))
          return close()
        } else if ('silence' in step) {
          return close()
        } else {
          await stopped
          return
        }
      }
      close()
    },
  })
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}

export interface CounselorFrame {
  content?: string
  done?: boolean
  incomplete?: boolean
  noCreditUsed?: boolean
  error?: string
}

/** Reads our own SSE answer to the end: the joined text, all frames, the last one. */
export async function readAnswer(res: Response) {
  const raw = await res.text()
  const frames = raw
    .split('\n\n')
    .map((block) => block.trim())
    .filter((block) => block.startsWith('data: {'))
    .map((block) => JSON.parse(block.slice(6)) as CounselorFrame)
  return {
    text: frames.map((f) => f.content ?? '').join(''),
    frames,
    last: frames[frames.length - 1] as CounselorFrame | undefined,
  }
}
