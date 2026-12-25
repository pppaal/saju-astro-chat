import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LLM_POLICY, pricingFor, type LlmFeature } from '@/lib/config/llm-policy'
import { callClaude, callClaudeStream } from '@/lib/llm/claude'
import { tableMaxTokens, tableReplyCall } from '@/lib/tarot/table/server'

// 테이블의 모델은 생각을 끌 수 없는 세대다. 거기서 거절되는 값(400), 말없이 잘리는 길이, 환불보다 먼저 끝나는
// 라우트를 여기서 막는다. 다른 기능의 요청 모양은 tests/lib/llm 이 본다.

const { recordCounter } = vi.hoisted(() => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/metrics/index', async (load) => ({
  ...(await load<typeof import('@/lib/metrics/index')>()),
  recordCounter,
}))

const TABLE = ['tarot.table', 'tarot.table.followup'] as const satisfies readonly LlmFeature[]
const fetchMock = vi.fn<typeof fetch>()

/** followup 라우트가 callClaude 에 넘기는 길이와 시간. */
const replyCall = () =>
  tableReplyCall({
    language: 'en',
    today: '2026-12-26',
    mirrorUserLanguage: false,
    cards: [{ name: 'The Fool', isReversed: false }],
    userQuestion: 'Should I move to the coast?',
    overall: 'Yes, if the job is signed first.',
    reply: { told: null, texts: ['A man at the edge of a cliff.'], ask: '' },
    said: 'It is signed.',
  })

async function readingText(maxTokens: number): Promise<string> {
  const stream = await callClaudeStream({
    systemPrompt: 'rules',
    userPrompt: 'cards',
    feature: 'tarot.table',
    maxTokens,
    temperature: 0.7,
  })
  return new Response(stream.pipeThrough(new TextEncoderStream())).text()
}

beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const sent = () => {
  const init = fetchMock.mock.calls[0][1]
  return {
    headers: init?.headers as Record<string, string>,
    body: JSON.parse(String(init?.body)) as Record<string, unknown>,
  }
}

/** 이 세대가 받는 요청: 생각 · 샘플링 필드가 없고, effort 를 말하고, 손님의 말로 끝나고, 거절되면 API 가 대신할 모델을 찾는다. */
function expectShape(maxTokens: number) {
  const { body, headers } = sent()
  expect(body).toMatchObject({
    model: LLM_POLICY['tarot.table'].model,
    max_tokens: maxTokens,
    output_config: { effort: 'medium' },
    fallbacks: 'default',
  })
  for (const refused of ['thinking', 'temperature', 'top_p', 'top_k']) {
    expect(body).not.toHaveProperty(refused)
  }
  expect((body.messages as { role: string }[]).at(-1)?.role).toBe('user')
  expect(headers['anthropic-beta']).toContain('server-side-fallback')
}

describe('the table’s model', () => {
  it('writes the reading and the reply, and both think a little before they write', () => {
    const [reading, reply] = TABLE.map((feature) => LLM_POLICY[feature])
    expect(reply.model).toBe(reading.model)
    for (const policy of [reading, reply]) {
      expect(policy.effort).toBe('medium')
      expect(policy.thinking).toBeUndefined()
    }
  })

  it.each([1, 3, 5, 7])('gets the whole length for a reading of %i cards', async (cards) => {
    fetchMock.mockResolvedValue(new Response('data: {"type":"message_stop"}\n\n'))
    const maxTokens = tableMaxTokens(cards)
    await readingText(maxTokens)
    expect(sent().body.stream).toBe(true)
    expectShape(maxTokens)
  })

  it('gets the whole length for a reply', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        // 생각은 빈 채로 먼저 온다. 답에는 글만 남는다.
        content: [
          { type: 'thinking', thinking: '' },
          { type: 'text', text: 'Then go.' },
        ],
        stop_reason: 'end_turn',
      })
    )
    const call = await replyCall()
    const { text } = await callClaude({ ...call, temperature: 0.7 })
    expect(text).toBe('Then go.')
    expectShape(call.maxTokens)
  })

  it('leaves both routes time to give the credits back', async () => {
    const [reading, followup, call] = await Promise.all([
      import('@/app/api/tarot/interpret-stream/route'),
      import('@/app/api/tarot/followup/route'),
      replyCall(),
    ])
    // 답장은 한 번 실패하면 많아야 4초 쉬고 한 번 더 부른다(claude.ts).
    expect(followup.maxDuration * 1000).toBeGreaterThanOrEqual(2 * call.timeoutMs + 4000 + 15_000)
    expect(reading.maxDuration).toBeGreaterThanOrEqual(180)
  })

  it('is booked at the price of whoever wrote the answer', async () => {
    const { model } = LLM_POLICY['tarot.table']
    expect(pricingFor(model)).toEqual({ input: 4, output: 20, cacheRead: 0.2, cacheWrite1h: 8 })

    // 거절된 1,000 + 50 토큰, 그리고 대신 답한 모델의 1,000 + 900 토큰.
    const stoodIn = 'claude-opus-4-8'
    const iterations = [
      { type: 'message', model, input_tokens: 1000, output_tokens: 50 },
      { type: 'fallback_message', model: stoodIn, input_tokens: 1000, output_tokens: 900 },
    ]
    const events = [
      { type: 'message_start', message: { model: stoodIn, usage: { input_tokens: 1000 } } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ok' } },
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn' },
        usage: { output_tokens: 900, iterations },
      },
    ]
    fetchMock.mockResolvedValue(
      new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''))
    )
    recordCounter.mockClear()
    expect(await readingText(tableMaxTokens(3))).toBe('ok')
    const booked = recordCounter.mock.calls.find(([name]) => name === 'claude.cost.usd_micro')
    expect(booked?.[1]).toBe(1000 * 4 + 50 * 20 + 1000 * 5 + 900 * 25)
  })
})
