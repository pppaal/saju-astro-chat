import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tableApi } from '@/lib/tarot/table/client'
import type { ReadRequest } from '@/lib/tarot/table/api'
import type { TableStreamEvent } from '@/lib/tarot/table/stream'
import { seatsFor } from '@/lib/tarot/table/seats'
import { tarotInterpretStreamSchema, tarotSaveRequestSchema } from '@/lib/api/zodValidation'
import { chunksOf, DRAWN, QUESTION, READING, READING_TEXT } from '../../../fixtures/tarotTable'

const REQ: ReadRequest = {
  turnId: 'turn-1',
  drawKey: 'key',
  question: QUESTION,
  told: { kind: 'own', askId: 'stayOrGo.lean', text: 'my mom needs me close' },
  count: 3,
  cards: DRAWN,
  uiLang: 'en',
}

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()
const bodyOf = (call: number) => JSON.parse(String(fetchMock.mock.calls[call][1]?.body))

const sse = (messages: readonly object[], headers: Record<string, string> = {}) =>
  new Response(
    [...messages.map((m) => `data: ${JSON.stringify(m)}\n\n`), 'data: [DONE]\n\n'].join(''),
    { headers: { 'Content-Type': 'text/event-stream', ...headers } }
  )

async function read() {
  const events: TableStreamEvent[] = []
  const ids: string[] = []
  const result = await tableApi.read(REQ, {
    event: (e) => events.push(e),
    readingId: (id) => ids.push(id),
  })
  return { result, events, ids }
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('tableApi.read', () => {
  it('sends today’s request plus one field, and passes the cards on as they come', async () => {
    const content = chunksOf(READING_TEXT, 40).map((c) => ({ content: c }))
    fetchMock.mockResolvedValue(sse(content, { 'x-reading-id': 'tr_1' }))
    const { result, events, ids } = await read()
    expect(result).toEqual({ kind: 'done' })
    expect(ids).toEqual(['tr_1'])
    expect(events.filter((e) => e.type === 'card')).toHaveLength(3)

    const body = bodyOf(0)
    expect(body.table).toEqual({ v: 1, askId: 'stayOrGo.lean', own: 'my mom needs me close' })
    const parsed = tarotInterpretStreamSchema.safeParse(body)
    expect(parsed.success).toBe(true)
    // 스위치가 꺼진 서버는 table 을 못 본다.
    expect(parsed.success && 'table' in parsed.data).toBe(false)
    expect(parsed.data).toMatchObject({
      drawNonce: 'key',
      turnId: 'turn-1',
      userQuestion: QUESTION,
    })
  })

  it('knows a credit is back only from the server', async () => {
    const standIn = {
      content: JSON.stringify({
        overall: 'later',
        cards: READING.cards.map((c) => ({ position: c.position, interpretation: 'later' })),
        degraded: true,
      }),
    }
    fetchMock.mockResolvedValueOnce(sse([standIn, { refunded: true }]))
    expect((await read()).result).toMatchObject({ kind: 'failed', refund: 'back' })
    fetchMock.mockResolvedValueOnce(sse([standIn]))
    expect((await read()).result).toMatchObject({ kind: 'failed', refund: 'checking' })
    fetchMock.mockResolvedValueOnce(sse([{ content: '{"cards":[' }, { error: 'x' }]))
    expect((await read()).result).toMatchObject({ kind: 'failed', refund: 'checking' })
  })

  it.each([
    [402, 'credits', 'notCharged'],
    [401, 'signIn', 'notCharged'],
    [429, 'busy', 'notCharged'],
    [500, 'error', 'checking'],
  ])('%i → %s, %s', async (status, problem, refund) => {
    fetchMock.mockResolvedValue(new Response('{}', { status }))
    expect((await read()).result).toEqual({ kind: 'failed', problem, refund })
  })

  it('puts the cards down when the server says so', async () => {
    fetchMock.mockResolvedValue(sse([{ content: '{}' }], { 'X-Tarot-Safety': '1' }))
    expect((await read()).result).toEqual({ kind: 'care' })
  })

  it('fetches the finished reading when the line drops', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('network'))
    fetchMock.mockResolvedValueOnce(Response.json({ ready: true, content: READING_TEXT }))
    const { result, events } = await read()
    expect(result).toEqual({ kind: 'done' })
    expect(events.at(-1)?.type).toBe('done')
    expect(fetchMock.mock.calls[1][0]).toContain('/result?turnId=turn-1')
  })
})

describe('the other requests', () => {
  it('draws with the spread that has this many cards', async () => {
    fetchMock.mockResolvedValue(Response.json({ drawnCards: DRAWN, drawNonce: 'n' }))
    const dealt = await tableApi.deal({ question: QUESTION, count: 3 })
    expect(dealt).toMatchObject({ ok: true, drawKey: 'n' })
    expect(bodyOf(0)).toMatchObject({ spreadId: 'past-present-future', userTopic: QUESTION })
    fetchMock.mockResolvedValue(Response.json({ drawnCards: DRAWN.slice(1), drawNonce: 'n' }))
    expect(await tableApi.deal({ question: QUESTION, count: 3 })).toMatchObject({ ok: false })
  })

  it('saves and replies in the shape the routes accept today', async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, readingId: 'tr_1' }))
    const common = { readingId: 'tr_1', question: QUESTION, count: 3, uiLang: 'en' } as const
    const saved = await tableApi.save({
      ...common,
      cards: DRAWN,
      reading: READING,
      closing: READING.answer.ifYes,
    })
    expect(saved).toBe('tr_1')
    expect(tarotSaveRequestSchema.safeParse(bodyOf(0)).error).toBeUndefined()

    fetchMock.mockResolvedValue(Response.json({ answer: 'Start with the people.' }))
    const reply = await tableApi.reply(
      {
        ...common,
        cards: DRAWN,
        seats: seatsFor(QUESTION, 3),
        answer: READING.answer,
        before: [{ said: 'a', answer: 'b' }],
        said: 'The people',
      },
      'turn-1:r0'
    )
    expect(reply).toEqual({ kind: 'done', answer: 'Start with the people.' })
    // 라우트의 followupRequestSchema 와 같은 한도(그 스키마는 라우트 안에 있어 가져올 수 없다).
    const body = bodyOf(1)
    expect(body.overallMessage.length).toBeLessThanOrEqual(4000)
    expect(body.cards).toHaveLength(3)
    expect(body.cards[0]).toEqual({
      position: 'If you stay',
      positionKo: '그대로 있으면',
      name: 'Ten of Wands',
      nameKo: DRAWN[0].card.nameKo,
      isReversed: false,
    })
    expect(body.history).toEqual([
      { role: 'user', content: 'a' },
      { role: 'assistant', content: 'b' },
    ])
    expect(body).toMatchObject({ question: 'The people', language: 'en', readingId: 'tr_1' })
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({ 'x-idempotency-key': 'turn-1:r0' })
  })

  it('keeps a long talk inside what the route accepts, newest last', async () => {
    fetchMock.mockResolvedValue(Response.json({ answer: 'ok' }))
    const before = Array.from({ length: 14 }, (_, i) => ({ said: `s${i}`, answer: `a${i}` }))
    await tableApi.reply(
      {
        readingId: null,
        question: QUESTION,
        count: 3,
        uiLang: 'en',
        cards: DRAWN,
        seats: seatsFor(QUESTION, 3),
        answer: READING.answer,
        before,
        said: 'And now?',
      },
      'k'
    )
    const { history } = bodyOf(0)
    expect(history).toHaveLength(20)
    expect(history[0]).toEqual({ role: 'user', content: 's4' })
    expect(history.at(-1)).toEqual({ role: 'assistant', content: 'a13' })
  })
})
