import { describe, expect, it, vi, beforeEach } from 'vitest'
import { parseSseChunk, streamAgentTurn } from '@/app/admin/agent/sseClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function frame(event: string, data: unknown, id?: number): string {
  return `${id != null ? `id: ${id}\n` : ''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

/** fetch 응답 흉내 — ReadableStream 리더만 있으면 된다. */
function sseResponse(chunks: string[], status = 200) {
  const enc = new TextEncoder()
  let i = 0
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (k: string) =>
        k.toLowerCase() === 'content-type' ? 'text/event-stream; charset=utf-8' : null,
    },
    body: {
      getReader: () => ({
        read: async () =>
          i < chunks.length
            ? { value: enc.encode(chunks[i++]), done: false }
            : { value: undefined, done: true },
        releaseLock: () => {},
      }),
    },
    json: async () => {
      throw new Error('not json')
    },
  }
}

function jsonResponse(body: unknown, status: number) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (k: string) => (k.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    body: null,
    json: async () => body,
  }
}

describe('parseSseChunk', () => {
  it('parses complete frames with id lines and keeps the partial tail', () => {
    const buf =
      frame('turn_started', { conversationId: 'c_1', turnId: 't_1', kind: 'message', at: 'x' }, 1) +
      frame('step_started', { turnId: 't_1', step: 1, maxSteps: 8 }, 2) +
      'id: 3\nevent: assistant_text\ndata: {"turnId":"t_1"'
    const { events, rest } = parseSseChunk(buf)
    expect(events.map((e) => e.event)).toEqual(['turn_started', 'step_started'])
    expect(events[0].id).toBe('1')
    expect(events[1].data).toEqual({ turnId: 't_1', step: 1, maxSteps: 8 })
    expect(rest).toBe('id: 3\nevent: assistant_text\ndata: {"turnId":"t_1"')
  })

  it('reassembles a frame split across chunks', () => {
    const whole = frame(
      'assistant_text',
      { turnId: 't', step: 1, itemId: 'i', text: '안녕하세요' },
      7
    )
    const cut = 23
    const first = parseSseChunk(whole.slice(0, cut))
    expect(first.events).toHaveLength(0)
    const second = parseSseChunk(first.rest + whole.slice(cut))
    expect(second.events).toHaveLength(1)
    expect(second.events[0]).toMatchObject({
      event: 'assistant_text',
      id: '7',
      data: { text: '안녕하세요' },
    })
    expect(second.rest).toBe('')
  })

  it('ignores heartbeat comments and joins multi-line data', () => {
    const buf =
      ': ping\n\n' +
      'event: notice\ndata: {"turnId":"t",\ndata: "code":"stopped","messageKo":"멈췄어요"}\n\n' +
      ': ping\n\n'
    const { events, rest } = parseSseChunk(buf)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ event: 'notice', data: { code: 'stopped' } })
    expect(rest).toBe('')
  })

  it('handles CRLF framing, even with the CR/LF pair split between chunks', () => {
    const a = parseSseChunk(
      'event: done\r\ndata: {"turnId":"t","status":"complete","steps":1,"turnUsd":0}\r\n\r'
    )
    expect(a.events).toHaveLength(0)
    const b = parseSseChunk(a.rest + '\n')
    expect(b.events).toHaveLength(1)
    expect(b.events[0].event).toBe('done')
  })

  it('drops unknown events and non-JSON data', () => {
    const buf = 'event: mystery\ndata: {}\n\nevent: cost\ndata: not-json\n\n'
    expect(parseSseChunk(buf).events).toHaveLength(0)
  })
})

describe('streamAgentTurn', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('POSTs the body and emits events in order until done', async () => {
    const body =
      frame('turn_started', { conversationId: 'c', turnId: 't', kind: 'message', at: 'x' }, 1) +
      frame(
        'tool_call',
        {
          turnId: 't',
          step: 1,
          toolUseId: 'tu',
          name: 'get_status',
          labelKo: '현황 확인',
          inputSummary: {},
        },
        2
      ) +
      frame('done', { turnId: 't', status: 'complete', steps: 1, turnUsd: 0.01 }, 3)
    mockFetch.mockResolvedValueOnce(
      sseResponse([body.slice(0, 50), body.slice(50, 140), body.slice(140)])
    )
    const seen: string[] = []
    const result = await streamAgentTurn('/api/x', { text: 'hi', clientMessageId: 'u' }, (e) =>
      seen.push(e.event)
    )
    expect(seen).toEqual(['turn_started', 'tool_call', 'done'])
    expect(result).toMatchObject({
      status: 200,
      streamed: true,
      gotDone: true,
      preStreamCode: null,
    })
    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('/api/x')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ text: 'hi', clientMessageId: 'u' })
  })

  it('reports a stream that ends without done', async () => {
    mockFetch.mockResolvedValueOnce(
      sseResponse([frame('step_started', { turnId: 't', step: 1, maxSteps: 8 }, 1)])
    )
    const result = await streamAgentTurn('/api/x', {}, () => {})
    expect(result.gotDone).toBe(false)
    expect(result.streamed).toBe(true)
  })

  it('surfaces a JSON response (409 busy) as an error event', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({ success: false, error: { code: 'busy', message: 'busy' } }, 409)
    )
    const events: Array<{ event: string; data: unknown }> = []
    const result = await streamAgentTurn('/api/x', {}, (e) => events.push(e))
    expect(events).toHaveLength(1)
    expect(events[0].event).toBe('error')
    expect(events[0].data).toMatchObject({ turnId: null, code: 'busy', retryable: true })
    expect((events[0].data as { messageKo: string }).messageKo).toContain('다른 창')
    expect(result).toMatchObject({ status: 409, streamed: false, preStreamCode: 'busy' })
  })

  it('reads the agent code from an apiError-style body (503 budget_off)', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(
        {
          success: false,
          error: { code: 'SERVICE_UNAVAILABLE', message: 'budget_off', status: 503 },
        },
        503
      )
    )
    const events: Array<{ event: string; data: { code: string; retryable: boolean } }> = []
    await streamAgentTurn('/api/x', {}, (e) => events.push(e as never))
    expect(events[0].data.code).toBe('budget_off')
    expect(events[0].data.retryable).toBe(false)
  })

  it('turns a network failure into a retryable error event', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const events: Array<{ event: string; data: { retryable: boolean } }> = []
    const result = await streamAgentTurn('/api/x', {}, (e) => events.push(e as never))
    expect(events[0].event).toBe('error')
    expect(events[0].data.retryable).toBe(true)
    expect(result.status).toBe(0)
  })
})
