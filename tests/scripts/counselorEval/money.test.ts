import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HIGHEST_PRICING, pricingFor, resolveLlmPolicy } from '@/lib/config/llm-policy'
import { evalFetch, worstUsdOf, type ApiCall } from '../../../scripts/counselor-eval/api'
import { refusePaid, versionEnv } from '../../../scripts/counselor-eval/job'
import { planCalls, sumUsd, worstPlanUsd } from '../../../scripts/counselor-eval/plan'
import { openPurse, SpendStop } from '../../../scripts/counselor-eval/spend'
import { estimateTokens, type ApiBody } from '../../../scripts/counselor-eval/tokens'

const MODEL = resolveLlmPolicy('counselor.realtime').model
const SERVICE = 'https://api.anthropic.com/v1/messages'
const price = pricingFor(MODEL)
const keep = { type: 'ephemeral', ttl: '1h' }

const bodyOf = (system: string, tables: string, question: string): ApiBody => ({
  model: MODEL,
  max_tokens: 1000,
  system: [{ type: 'text', text: system, cache_control: keep }],
  messages: [
    {
      role: 'user',
      content: [
        { type: 'text', text: tables, cache_control: keep },
        { type: 'text', text: question },
      ],
    },
  ],
})

let dir: string
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'counselor-eval-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))
const book = () => path.join(dir, 'book.jsonl')

describe('purse', () => {
  it('never lets a call start that could pass the limit', () => {
    const purse = openPurse(book(), 1)
    const settle = purse.take(0.6, 'one')
    expect(() => purse.take(0.5, 'two')).toThrow(SpendStop)
    expect(purse.stopped()).toContain('$1.00')
    settle(0.1)
    purse.take(0.5, 'two')(0.2)
    expect(purse.spentUsd()).toBeCloseTo(0.3)
  })

  it('goes on with the same purse after a stop and counts a call without an end at its worst', () => {
    const first = openPurse(book(), 1)
    first.take(0.3, 'one')(0.1)
    first.take(0.4, 'cut off by the stop')
    const second = openPurse(book(), 1)
    expect(second.spentUsd()).toBeCloseTo(0.5)
    expect(() => second.take(0.6, 'three')).toThrow(SpendStop)
  })

  it('is one purse for two runs at the same time', () => {
    const [one, two] = [openPurse(book(), 1), openPurse(book(), 1)]
    const settle = one.take(0.6, 'run one')
    expect(() => two.take(0.6, 'run two')).toThrow(SpendStop)
    two.take(0.3, 'run two')(0.2)
    settle(0.5)
    expect([one.spentUsd(), two.spentUsd()]).toEqual([0.7, 0.7])
  })

  it('keeps the worst case when the real cost is unknown, and wants a limit', () => {
    const purse = openPurse(book(), 1)
    purse.take(0.7, 'one')(undefined)
    expect(purse.spentUsd()).toBeCloseTo(0.7)
    for (const limit of [0, -1, NaN, Infinity])
      expect(() => openPurse(book(), limit)).toThrow(SpendStop)
  })

  it('never spends more than the limit, whatever the calls cost', () => {
    const purse = openPurse(book(), 5)
    let real = 0
    let n = 7
    for (let i = 0; i < 400; i++) {
      n = (n * 48271) % 2147483647
      const worst = 0.05 + (n % 100) / 100
      try {
        const settle = purse.take(worst, `${i}`)
        const cost = worst * ((n % 13) / 13)
        real += cost
        settle(cost)
      } catch (err) {
        expect(err).toBeInstanceOf(SpendStop)
      }
    }
    expect(real).toBeGreaterThan(3)
    expect(real).toBeLessThanOrEqual(5)
  })
})

/** The wire format of the service. */
const stream = (events: object[]) =>
  new Response(events.map((e) => `event: x\ndata: ${JSON.stringify(e)}\n\n`).join(''), {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  })
const whole = (usage: object) => [
  { type: 'message_start', message: { model: MODEL, usage: { input_tokens: 100 } } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'made up' } },
  { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage },
  { type: 'message_stop' },
]

describe('fetch of a paid run', () => {
  const body = bodyOf('rules', 'tables', 'question')
  const init = { method: 'POST', body: JSON.stringify(body) }
  const paidFetch = (send: typeof fetch, limit = 50) => {
    const calls: ApiCall[] = []
    const purse = openPurse(book(), limit)
    const get = evalFetch({
      madeUp: () => 'never used',
      paid: { send, purse, what: () => 'a D01.t1' },
      onCall: (c) => calls.push(c),
    })
    return { get, purse, calls }
  }

  it('sends the same request on, passes every byte back and books the real cost', async () => {
    const usage = {
      input_tokens: 100,
      cache_read_input_tokens: 20_000,
      cache_creation_input_tokens: 1_000,
      cache_creation: { ephemeral_1h_input_tokens: 1_000 },
      output_tokens: 4_000,
    }
    const send = vi.fn(async () => stream(whole(usage)))
    const { get, purse, calls } = paidFetch(send as unknown as typeof fetch)
    const text = await (await get(SERVICE, init)).text()
    expect(send).toHaveBeenCalledWith(SERVICE, init)
    expect(text).toBe(await stream(whole(usage)).text())
    const own =
      (100 * price.input +
        20_000 * price.cacheRead +
        1_000 * price.cacheWrite1h +
        4_000 * price.output) /
      1_000_000
    expect(calls[0].usd).toBeCloseTo(own, 8)
    expect(purse.spentUsd()).toBeCloseTo(own, 8)
  })

  it('books the worst case when the answer breaks off, and nothing for a refusal of the service', async () => {
    const broken = paidFetch((async () => stream(whole({}).slice(0, 2))) as typeof fetch)
    await (await broken.get(SERVICE, init)).text()
    expect(broken.purse.spentUsd()).toBeCloseTo(worstUsdOf(body), 8)

    rmSync(book())
    const busy = paidFetch((async () => new Response('{}', { status: 529 })) as typeof fetch)
    expect((await busy.get(SERVICE, init)).status).toBe(529)
    expect(busy.purse.spentUsd()).toBe(0)
  })

  it('stops the service when the reader stops', async () => {
    const cancel = vi.fn()
    const endless = new ReadableStream({
      pull: (c) => c.enqueue(new TextEncoder().encode(': wait\n\n')),
      cancel,
    })
    const { get, purse } = paidFetch((async () => new Response(endless)) as typeof fetch)
    const reader = (await get(SERVICE, init)).body!.getReader()
    await reader.read()
    await reader.cancel()
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(purse.spentUsd()).toBeCloseTo(worstUsdOf(body), 8)
  })

  it('does not send when the purse says no, and never to another address', async () => {
    const send = vi.fn()
    const poor = paidFetch(send as unknown as typeof fetch, worstUsdOf(body) / 2)
    await expect(poor.get(SERVICE, init)).rejects.toThrow(SpendStop)
    await expect(poor.get('https://example.com/x', init)).rejects.toThrow('not allowed')
    expect(send).not.toHaveBeenCalled()
  })

  it('a free run answers by itself', async () => {
    const calls: ApiCall[] = []
    const get = evalFetch({ madeUp: () => 'hello', onCall: (c) => calls.push(c) })
    expect(await (await get(SERVICE, init)).text()).toContain('"text":"hello"')
    expect(calls).toHaveLength(1)
    await expect(get('https://example.com/x', init)).rejects.toThrow('not allowed')
  })
})

describe('start of a paid run', () => {
  const env = { ANTHROPIC_API_KEY: 'made-up' }
  const plan = { maxUsd: 30, expectedUsd: 20, reserveUsd: 2, dirty: false }

  it('needs a limit, a key, committed code, a plan below the limit, and no build machine', () => {
    expect(refusePaid(plan, env)).toBeUndefined()
    expect(refusePaid(plan, { ...env, CI: 'true' })).toContain('build machine')
    expect(refusePaid({ ...plan, maxUsd: NaN }, env)).toContain('--max-usd')
    expect(refusePaid(plan, {})).toContain('ANTHROPIC_API_KEY')
    expect(refusePaid({ ...plan, dirty: true }, env)).toContain('commit')
    expect(refusePaid({ ...plan, expectedUsd: 29 }, env)).toContain('$31.00')
  })

  it('hands over only the named parts of the environment, and the key only to a paid run', () => {
    const real = {
      PATH: '/bin',
      ANTHROPIC_API_KEY: 'real-key',
      DATABASE_URL: 'postgresql://real',
      UPSTASH_REDIS_REST_URL: 'https://real',
      COUNSELOR_MEMORY: 'on',
    }
    const free = versionEnv({ version: 'e1', scenarios: 's', out: 'o' }, real)
    expect(JSON.stringify(free)).not.toContain('real')
    expect(free).toMatchObject({ PATH: '/bin', COUNSELOR_VARIANT: 'e1' })
    expect(Object.keys(free)).not.toContain('COUNSELOR_MEMORY')
    const paid = { maxUsd: 1, book: 'b' }
    const env = versionEnv({ version: 'e1', scenarios: 's', out: 'o', paid }, real)
    expect(env.ANTHROPIC_API_KEY).toBe('real-key')
    expect(env.COUNSELOR_EVAL_JOB).not.toContain('real-key')
  })
})

describe('plan', () => {
  const rules = 'r'.repeat(4000)
  const tables = 't'.repeat(40_000)
  const guess = { outputTokens: 5000, earlierAnswerTokens: 3000, secondsPerCall: 100 }
  const usd = (tokens: number, per: number) => (tokens * per) / 1_000_000

  it('writes the instruction once, reads it for the next person, and forgets it after an hour', () => {
    const [first, second] = planCalls(
      [bodyOf(rules, tables, 'q'), bodyOf(rules, `other ${tables}`, 'q')],
      guess
    )
    expect(first).toMatchObject({
      read: 0,
      written: estimateTokens(rules) + estimateTokens(tables),
    })
    expect(second.read).toBe(estimateTokens(rules))
    const slow = planCalls([bodyOf(rules, tables, 'q'), bodyOf(rules, tables, 'q')], {
      ...guess,
      secondsPerCall: 3601,
    })
    expect(slow[1].read).toBe(0)
  })

  it('a later question of the same person reads the tables too', () => {
    const [, later] = planCalls([bodyOf(rules, tables, 'q'), bodyOf(rules, tables, 'next')], guess)
    expect(later).toMatchObject({ written: 0, fresh: estimateTokens('next') })
    expect(later.usd).toBeCloseTo(
      usd(estimateTokens(rules) + estimateTokens(tables), price.cacheRead) +
        usd(estimateTokens('next'), price.input) +
        usd(5000, price.output),
      8
    )
  })

  it('counts an earlier answer that was given as it is, and a made-up one at the usual length', () => {
    const after = (answer: string) => {
      const body = bodyOf(rules, tables, 'q')
      body.messages.unshift({ role: 'user', content: 'x' }, { role: 'assistant', content: answer })
      return planCalls([body], { ...guess, earlierAnswerTokens: 500 })[0]
    }
    const all = (c: ReturnType<typeof after>) => c.read + c.written + c.fresh
    const given = 'word '.repeat(2000)
    expect(all(after(given)) - all(after('short'))).toBeCloseTo(estimateTokens(given) - 500)
  })

  it('the worst case is above every guess, also at the price of the dearest replacement', () => {
    const bodies = [bodyOf(rules, tables, 'q')]
    const worst = worstPlanUsd(bodies, 1)
    expect(worst).toBeGreaterThan(sumUsd(planCalls(bodies, { ...guess, outputTokens: 1000 })))
    expect(worst).toBeGreaterThan(2 * usd(1000, HIGHEST_PRICING.output))
  })
})

it('the book holds costs and names of questions, nothing else', () => {
  openPurse(book(), 1).take(0.5, 'a D01.t1')(0.1)
  const lines = readFileSync(book(), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
  const { id } = lines[0]
  expect(lines).toEqual([
    { id: expect.any(String), what: 'a D01.t1', worst: 0.5 },
    { id, usd: 0.1 },
  ])
})
