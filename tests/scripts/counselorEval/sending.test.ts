// @vitest-environment node
// The page that asks from the owner's browser: its counting of money, its limit, and what becomes of the answers.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { letterOf } from '../../../scripts/counselor-eval/blind'
import type { TurnRecord } from '../../../scripts/counselor-eval/job'
import { sendingPage, type Answer } from '../../../scripts/counselor-eval/page'
import {
  ask,
  freeCheck,
  sendAll,
  spentUsd,
  usdOf,
} from '../../../scripts/counselor-eval/sending.client.mjs'
import { blindSheet, takenRecord, technicalSheet } from '../../../scripts/counselor-eval/sheets'
import { HIGHEST_PRICING, pricingFor, resolveLlmPolicy } from '@/lib/config/llm-policy'
import { calculateCallUsd } from '@/lib/llm/claude'

const KEY = 'made-up-key'
const COUNSELOR_MODEL = resolveLlmPolicy('counselor.realtime').model
const prices = { [COUNSELOR_MODEL]: pricingFor(COUNSELOR_MODEL), other: HIGHEST_PRICING }
const body = (n: number) =>
  JSON.stringify({
    model: COUNSELOR_MODEL,
    max_tokens: 100,
    stream: true,
    output_config: { effort: 'medium' },
    system: [{ type: 'text', text: 'rules </script>' }],
    messages: [{ role: 'user', content: `question ${n}` }],
  })
const usage = {
  input_tokens: 1000,
  cache_read_input_tokens: 3000,
  cache_creation_input_tokens: 5000,
  cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 5000 },
  output_tokens: 700,
  output_tokens_details: { thinking_tokens: 200 },
}
const answered = (text: string, stop = 'end_turn') => {
  const events = [
    {
      type: 'message_start',
      message: { model: COUNSELOR_MODEL, usage: { ...usage, output_tokens: 1 } },
    },
    { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
    { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
    ...[text.slice(0, 3), text.slice(3)].map((t) => ({
      type: 'content_block_delta',
      index: 1,
      delta: { type: 'text_delta', text: t },
    })),
    { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 700 } },
    { type: 'message_stop' },
  ]
  return new Response(
    events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('')
  )
}
afterEach(() => vi.unstubAllGlobals())

describe('money', () => {
  it('counts a call as the site counts it, also when another model took over', () => {
    const iterations = [
      { ...usage, model: COUNSELOR_MODEL },
      { ...usage, model: 'a-model-nobody-knows' },
    ]
    for (const u of [usage, { ...usage, cache_creation: undefined }, { ...usage, iterations }])
      expect(usdOf(u, COUNSELOR_MODEL, prices)).toBeCloseTo(
        calculateCallUsd(u, COUNSELOR_MODEL, COUNSELOR_MODEL),
        10
      )
  })

  const calls = Array.from({ length: 6 }, (_, i) => ({ id: `a X${i}.t1`, body: body(i), worst: 1 }))
  const run = (maxUsd: number, usd: number | undefined, complete = true) => {
    const state = { answers: {}, book: [] } as Parameters<typeof sendAll>[0]['state']
    let highest = 0
    const send = vi.fn(async () => {
      highest = Math.max(highest, spentUsd(state))
      await Promise.resolve()
      return { text: 'x', complete, usd }
    })
    return {
      state,
      send,
      go: () => sendAll({ calls, state, maxUsd, send, save: () => {} }),
      top: () => highest,
    }
  }

  it('never books more than the limit, not even with three calls on the way', async () => {
    const r = run(3.5, 0.9)
    expect(await r.go()).toContain('한도')
    expect(r.top()).toBeLessThanOrEqual(3.5)
    // Three answers cost 2.7, and the worst case of a fourth no longer fits.
    expect(r.send).toHaveBeenCalledTimes(3)
    // Later, with a higher limit, only the open questions are asked.
    const more = vi.fn(async () => ({ text: 'x', complete: true, usd: 0.9 }))
    expect(
      await sendAll({ calls, state: r.state, maxUsd: 20, send: more, save: () => {} })
    ).toBeUndefined()
    expect(more).toHaveBeenCalledTimes(3)
  })

  it('waits near the limit instead of stopping while real costs are still unknown', async () => {
    const r = run(2.1, 0.2)
    expect(await r.go()).toBeUndefined()
    expect(r.send).toHaveBeenCalledTimes(6)
    expect(r.top()).toBeLessThanOrEqual(2.1)
  })

  it('stops after the first answer that does not come, and books it at its worst', async () => {
    const r = run(20, undefined, false)
    expect(await r.go()).toContain('끝까지 오지 않았어요')
    expect(r.send).toHaveBeenCalledTimes(1)
    expect(spentUsd(r.state)).toBe(1)
    // The broken answer stays beside the whole one that comes later.
    const send = async () => ({ text: 'whole', complete: true, usd: 0.1 })
    await sendAll({ calls, state: r.state, maxUsd: 20, send, save: () => {} })
    expect(r.state.answers['a X0.t1']).toMatchObject({ text: 'whole', earlier: [{ text: 'x' }] })
    expect(spentUsd(r.state)).toBeCloseTo(1.6)
  })
})

describe('the requests', () => {
  it('sends the prepared request as it is and keeps the answer as it is', async () => {
    const sent = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 529 }))
      .mockResolvedValueOnce(answered('답이에요.||FOLLOWUP||["다음?"]'))
    vi.stubGlobal('fetch', sent)
    const got = await ask(
      { id: 'a X.t1', body: body(1), beta: 'one,two' },
      KEY,
      prices,
      async () => {}
    )
    expect(got).toMatchObject({
      text: '답이에요.||FOLLOWUP||["다음?"]',
      blocks: ['thinking', 'text'],
      retries: 1,
      complete: true,
      stop: 'end_turn',
      model: COUNSELOR_MODEL,
    })
    expect((got as Answer).usd).toBeCloseTo(
      calculateCallUsd(usage, COUNSELOR_MODEL, COUNSELOR_MODEL),
      10
    )
    const [url, init] = sent.mock.calls[1]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.body).toBe(body(1))
    expect(init.headers).toMatchObject({ 'x-api-key': KEY, 'anthropic-beta': 'one,two' })
  })

  it('asks for free with nothing but the parts the counting takes', async () => {
    const sent = vi.fn(async (url: string, _init?: RequestInit) =>
      Response.json(url.includes('/models/') ? { id: COUNSELOR_MODEL } : { input_tokens: 9 })
    )
    vi.stubGlobal('fetch', sent)
    const calls = [1, 2].map((n) => ({ id: `a X${n}.t1`, body: body(n) }))
    expect(await freeCheck(calls, KEY)).toMatchObject({ tokens: { 'a X1.t1': 9, 'a X2.t1': 9 } })
    expect(sent.mock.calls.map(([url]) => url.split('/v1/')[1])).toEqual([
      `models/${COUNSELOR_MODEL}`,
      'messages/count_tokens',
      'messages/count_tokens',
    ])
    expect(Object.keys(JSON.parse(String(sent.mock.calls[1][1]!.body)))).toEqual([
      'model',
      'system',
      'messages',
      'output_config',
    ])
  })
})

it('the page names no version, may talk to one address, and holds the requests unharmed', () => {
  const call = { version: 'e1', talk: 'X1', who: '민서', say: '<b>?', worst: 1 }
  const html = sendingPage({
    calls: [{ ...call, id: 'e1 X1.t1', body: body(1) }],
    versions: ['a', 'e0', 'e1'],
    seed: 's',
    maxUsd: 5,
    guess: 10,
    commit: 'c',
  })
  const visible = html.slice(
    html.indexOf('<body>'),
    html.indexOf('<script type="application/json"')
  )
  expect(visible).not.toMatch(/\b(e0|e1|a-plus)\b/)
  expect(visible).toContain('&lt;b&gt;?')
  expect(html).toContain('connect-src https://api.anthropic.com"')
  const job = JSON.parse(html.match(/id="job">(.*?)<\/script>/s)![1])
  expect(job.calls[0].body).toBe(body(1))
})

describe('the answers on paper', () => {
  const free = {
    id: 'X1.t2',
    lang: 'ko',
    sizes: [],
    calls: [],
    metrics: { variant: 'a', servedModel: 'none', missingTables: 0, continuations: 0 },
  } as unknown as TurnRecord
  const answer: Answer = {
    status: 200,
    text: '## 까닭\n그래요. 2031년 9월 9일이에요.||FOLLOWUP||["다음?"]',
    complete: true,
    stop: 'end_turn',
    model: COUNSELOR_MODEL,
    usage,
    retries: 1,
    firstMs: 2000,
    totalMs: 9000,
  }
  const record = takenRecord(free, answer, JSON.parse(body(1)))
  const versions = ['a', 'e0', 'e1']
  const talk = {
    id: 'X1',
    who: '민서',
    turns: [
      { say: '첫 질문', given: '앞의 답', got: {} },
      {
        say: '다음 질문',
        got: Object.fromEntries(
          versions.map((v) => [
            v,
            v === 'e1' ? undefined : { answer: `${v}: ${answer.text}`, record },
          ])
        ),
      },
    ],
  }

  it('keeps the numbers of the service', () => {
    expect(record).toMatchObject({ paid: true, cutOff: false, datesNotInRequest: ['2031-09-09'] })
    expect(record.metrics).toMatchObject({
      outcome: 'answered',
      servedModel: COUNSELOR_MODEL,
      fallback: 0,
      cacheReadTokens: 3000,
      cacheWriteTokens: 5000,
      outputTokens: 700,
      thinkingTokens: 200,
      calls: 2,
      retries: 1,
      firstTextMs: 2000,
    })
  })

  it('shows the full answers under letters, and the versions only on the other sheet', () => {
    const blind = blindSheet(talk, versions, 's')
    expect(blind.match(/^# 답 .$/gm)).toEqual(['# 답 가', '# 답 나', '# 답 다'])
    expect(blind).toContain('## 까닭\n그래요. 2031년 9월 9일이에요.')
    expect(blind).toContain('(답이 오지 않았어요)')
    expect(blind).not.toContain(COUNSELOR_MODEL)
    const technical = technicalSheet(talk, versions, 's')
    expect(technical).toContain(`a: ${answer.text}`)
    expect(technical).toContain(`a (${letterOf('X1', 'a', versions, 's')})`)
  })

  it('mixes the letters from talk to talk', () => {
    const orders = Array.from({ length: 12 }, (_, i) =>
      versions.map((v) => letterOf(`X${i}`, v, versions, 's')).join('')
    )
    expect(new Set(orders).size).toBeGreaterThan(3)
    for (const o of orders) expect([...o].sort().join('')).toBe('가나다')
  })
})
