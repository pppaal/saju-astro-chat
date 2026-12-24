/**
 * How the client learns that an answer reached its end: the last frame of the
 * server says it. Only when that frame never came (lost connection) the client
 * has to guess from the ||FOLLOWUP|| marker, and `serverEnd` stays empty.
 */
import { describe, it, expect } from 'vitest'
import { StreamProcessor } from '@/lib/streaming/StreamProcessor'

const encoder = new TextEncoder()

function sse(frames: object[], opts: { breakAfter?: boolean } = {}): Response {
  const parts = frames.map((f) => encoder.encode(`data: ${JSON.stringify(f)}\n\n`))
  let i = 0
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (i < parts.length) controller.enqueue(parts[i++])
        else if (opts.breakAfter) controller.error(new Error('connection lost'))
        else controller.close()
      },
    })
  )
}

const read = (res: Response) => new StreamProcessor().process(res)

describe('the last frame decides', () => {
  it('whole: also without the list of next questions', async () => {
    const r = await read(sse([{ content: 'A full answer.' }, { content: '', done: true }]))
    expect(r.serverEnd).toEqual({ incomplete: false, noCreditUsed: false })
    expect(r.truncated).toBe(false)
  })

  it('cut off, credit back', async () => {
    const r = await read(
      sse([
        { content: 'The first ten' },
        { content: '', done: true, incomplete: true, noCreditUsed: true },
      ])
    )
    expect(r.content).toBe('The first ten')
    expect(r.serverEnd).toEqual({ incomplete: true, noCreditUsed: true })
    expect(r.truncated).toBe(true)
  })

  it('cut off after the marker was already there: still cut off', async () => {
    const r = await read(
      sse([
        { content: 'Text ||FOLLOWUP||["a","b"]' },
        { content: '', done: true, incomplete: true, noCreditUsed: true },
      ])
    )
    expect(r.truncated).toBe(true)
  })

  it('an error after some words counts as cut off', async () => {
    const r = await read(
      sse([{ content: 'Some words' }, { content: '', done: true, error: 'upstream' }])
    )
    expect(r.serverEnd).toEqual({ incomplete: true, noCreditUsed: false, error: 'upstream' })
    expect(r.truncated).toBe(true)
  })

  it('nothing at all: the error keeps its name and says that the credit is back', async () => {
    const r = await read(
      sse([{ content: '', done: true, error: 'empty_response', noCreditUsed: true }])
    )
    expect(r.success).toBe(false)
    expect(r.serverError).toBe('empty_response')
    expect(r.serverEnd).toEqual({ incomplete: true, noCreditUsed: true, error: 'empty_response' })
  })

  it('a fault on the line after the last frame changes nothing', async () => {
    const r = await read(
      sse([{ content: 'A full answer.' }, { content: '', done: true }], { breakAfter: true })
    )
    expect(r.success).toBe(true)
    expect(r.truncated).toBe(false)
  })
})

describe('no last frame', () => {
  it('without the marker: the end is unknown', async () => {
    const r = await read(sse([{ content: 'Half of' }], { breakAfter: true }))
    expect(r.serverEnd).toBeUndefined()
    expect(r.truncated).toBe(true)
  })

  it('with the marker the text was complete', async () => {
    const r = await read(sse([{ content: 'All of it. ||FOLLOWUP||["a","b"]' }]))
    expect(r.serverEnd).toBeUndefined()
    expect(r.truncated).toBe(false)
    expect(r.followUps).toEqual(['a', 'b'])
  })
})
