import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tableApi } from '@/lib/tarot/table/client'
import type { ReadRequest, ReplyRequest } from '@/lib/tarot/table/api'
import { parseTableReply } from '@/lib/tarot/table/request'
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

const REPLY: ReplyRequest = {
  readingId: 'tr_1',
  question: QUESTION,
  told: { kind: 'option', askId: 'stayOrGo.lean', optionId: 'go' },
  count: 3,
  uiLang: 'en',
  cards: DRAWN,
  seats: seatsFor(QUESTION, 3),
  texts: READING.cards.map((c) => c.interpretation),
  answer: READING.answer,
  closing: READING.answer.ifNot,
  before: [{ said: 'a', answer: 'b' }],
  said: 'The people',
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
    const reply = await tableApi.reply(REPLY, 'turn-1:r0')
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

  it('saves what was on the screen, under the seat names of the table', async () => {
    fetchMock.mockImplementation(async () => Response.json({ readingId: 'tr_1' }))
    const save = async (closing: string, question = QUESTION, headline = 'Look, slowly') => {
      const answer = { ...READING.answer, headline }
      const cards = READING.cards.map((card) => ({
        ...card,
        position: 'A seat the reader made up',
      }))
      const reading = { ...READING, cards, answer }
      const common = { readingId: 'tr_1', count: 3, uiLang: 'en', cards: DRAWN } as const
      await tableApi.save({ ...common, question, reading, closing })
      return bodyOf(fetchMock.mock.calls.length - 1)
    }
    const { ifYes, ifNot, overall } = READING.answer
    const [first] = READING.cards

    const yes = await save(ifYes)
    expect(yes.overallMessage).toBe(`Look, slowly.\n\n${overall}\n\n${ifYes}`)
    expect(yes.cardInsights[0].interpretation).toBe(first.interpretation)
    const seats = ['If you stay', 'If you look', 'What tips it']
    expect(yes.cards.map((c: { position: string }) => c.position)).toEqual(seats)
    expect(yes.cardInsights.map((c: { position: string }) => c.position)).toEqual(seats)

    // "Not quite" 를 누른 뒤 — 그때 이어진 말과 다른 마무리.
    const no = await save(ifNot)
    expect(no.overallMessage).toContain(ifNot)
    expect(no.cardInsights[0].interpretation).toBe(`${first.interpretation}\n\n${first.notQuite}`)

    const ko = await save(ifYes, '이 회사 계속 다닐까요?', '천천히 움직이는 쪽이에요.')
    expect(ko.cards[0].position).toBe('그대로 있으면')
    expect(ko.overallMessage).toMatch(/^천천히 움직이는 쪽이에요\.\n/)
  })

  it('keeps a long talk inside what the route accepts, newest last', async () => {
    fetchMock.mockResolvedValue(Response.json({ answer: 'ok' }))
    const before = Array.from({ length: 14 }, (_, i) => ({ said: `s${i}`, answer: `a${i}` }))
    await tableApi.reply({ ...REPLY, before }, 'k')
    const { history } = bodyOf(0)
    expect(history).toHaveLength(20)
    expect(history[0]).toEqual({ role: 'user', content: 's4' })
    expect(history.at(-1)).toEqual({ role: 'assistant', content: 'a13' })
  })

  it('drops the oldest words first when a Korean talk would be too big to send', async () => {
    fetchMock.mockResolvedValue(Response.json({ answer: 'ok' }))
    const before = Array.from({ length: 10 }, (_, i) => ({
      said: `${i}${'가'.repeat(299)}`,
      answer: '나'.repeat(2000),
    }))
    await tableApi.reply({ ...REPLY, before }, 'k')
    const sent = String(fetchMock.mock.calls[0][1]?.body)
    expect(new TextEncoder().encode(sent).length).toBeLessThan(64 * 1024)
    const { history } = bodyOf(0)
    expect(history.length).toBeGreaterThan(10)
    expect(history[0].role).toBe('user')
    expect(history.at(-2).content[0]).toBe('9')
  })

  it('sends what the reader said on every card, the closing that was shown and what they told', async () => {
    fetchMock.mockResolvedValue(Response.json({ answer: 'ok' }))
    await tableApi.reply(REPLY, 'k')
    const body = bodyOf(0)
    expect(body.table).toEqual({
      v: 1,
      askId: 'stayOrGo.lean',
      optionId: 'go',
      texts: REPLY.texts,
      advice: READING.answer.advice,
      ask: READING.answer.ask,
    })
    expect(body.overallMessage).toBe(
      [READING.answer.headline, READING.answer.overall, READING.answer.ifNot].join('\n\n')
    )
    expect(parseTableReply(body)).toEqual({
      told: REPLY.told,
      texts: REPLY.texts,
      advice: READING.answer.advice,
      ask: READING.answer.ask,
    })
  })

  it.each([
    [200, {}, 'checking', 'error'],
    [500, { refunded: true }, 'back', 'error'],
    [503, { refunded: false }, 'checking', 'error'],
    [500, {}, 'checking', 'error'],
    [402, {}, 'notCharged', 'credits'],
    [413, {}, 'notCharged', 'error'],
  ])('a reply that failed with %i %o', async (status, body, refund, problem) => {
    fetchMock.mockResolvedValue(Response.json(body, { status }))
    const result = await tableApi.reply(REPLY, 'k')
    expect(result).toEqual({ kind: 'failed', refund, problem, lost: false })
  })

  it('puts the cards down when a reply asks for help', async () => {
    const headers = { 'X-Tarot-Safety': '1' }
    fetchMock.mockResolvedValue(Response.json({ answer: 'call 988' }, { headers }))
    expect(await tableApi.reply(REPLY, 'k')).toEqual({ kind: 'care' })
  })
})
