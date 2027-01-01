// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answered, broken, cacheFake, redis, store } from './fakeRedis'

vi.mock('@/lib/cache/redis-cache', async () => (await import('./fakeRedis')).cacheFake)
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { round } from '@/lib/admin/counselorCompare/ask'
import {
  choose,
  claim,
  goOn,
  goOnAlone,
  readBook,
  spentUsd,
} from '@/lib/admin/counselorCompare/book'
import { CALLS, MAX_USD, TALKS, type Call } from '@/lib/admin/counselorCompare/questions'
import { readFile, readTalk, readView } from '@/lib/admin/counselorCompare/view'
import { pricingFor } from '@/lib/config/llm-policy'

const model = CALLS[0].body.model
const price = pricingFor(model)
const service = vi.fn<typeof fetch>()
/** Which call a request was. */
const callOf = (init?: RequestInit) => CALLS.find((c) => JSON.stringify(c.body) === init?.body)!
const idOf = (init?: RequestInit) => callOf(init).id

/** From now on every answer costs so much. The most that ever stood in the book comes back. */
function costing(usd: (call: Call) => number) {
  service.mockImplementation(async (_url, init) =>
    answered('Yes.', model, (usd(callOf(init)) * 1e6 - 30_000 * price.input) / price.output)
  )
  const booked = { most: 0 }
  const set = store.set.bind(store)
  vi.spyOn(store, 'set').mockImplementation((k, v) => {
    if (k.endsWith(':book')) booked.most = Math.max(booked.most, spentUsd(JSON.parse(v)))
    return set(k, v)
  })
  return booked
}
/** What a request and its whole answer cost, when the input has so many tokens. */
const costOf = (input: number, output: number) =>
  (input * price.cacheWrite1h + output * price.output) / 1e6
/** The factors were fitted on real bills: a Hangul syllable, a Chinese character, everything else. */
function inputTokens(call: Call): number {
  const { system, messages } = call.body as unknown as {
    system: Array<{ text: string }>
    messages: Array<{ content: string | Array<{ text: string }> }>
  }
  const text = [...system, ...messages.flatMap((m) => m.content)]
    .map((b) => (typeof b === 'string' ? b : b.text))
    .join('')
  const hangul = text.match(/[\uac00-\ud7a3]/g)?.length ?? 0
  const chinese = text.match(/[\u4e00-\u9fff]/g)?.length ?? 0
  return hangul * 1.434 + chinese * 4.599 + (text.length - hangul - chinese) * 0.457
}

beforeEach(() => {
  store.clear()
  broken.clear()
  redis.down = false
  service.mockReset()
  service.mockImplementation(async (_url, init) => answered(`Answer to ${idOf(init)}`, model))
  vi.stubGlobal('fetch', service)
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('the prepared questions', () => {
  it('are five, each put once to one version', () => {
    expect(TALKS.map((t) => t.id)).toEqual(['D01', 'D02', 'D03', 'D17', 'D35'])
    expect(CALLS.map((c) => c.talk).sort()).toEqual(TALKS.map((t) => t.id))
    for (const c of CALLS) {
      expect(c).toMatchObject({ id: `next ${c.talk}.t1`, letter: '가', version: 'next' })
    }
  })

  it('are booked at no less than the whole request and the longest answer can cost', () => {
    for (const c of CALLS) {
      // The count of the letters was never more than 5 percent off.
      expect(c.worst).toBeGreaterThan(costOf(inputTokens(c) * 1.1, c.body.max_tokens))
      // A second model for a refused answer would have to be booked too.
      expect(c.body).not.toHaveProperty('fallbacks')
      expect(c.beta).not.toContain('fallback')
    }
  })

  it('go out with the dearest first, so that the least has to be left for the last one', () => {
    const worst = CALLS.map((c) => c.worst)
    expect(worst).toEqual([...worst].sort((a, b) => b - a))
  })
})

describe('the limit of two dollars', () => {
  it.each<[string, (call: Call) => number]>([
    ['25 cents each', () => 0.25],
    ['30 cents each', () => 0.3],
    ['35 cents each', () => 0.35],
    ['5,000 tokens for every answer', (c) => costOf(inputTokens(c) * 1.05, 5000)],
  ])('lets all five go: %s', async (_what, usd) => {
    const booked = costing(usd)
    await round()
    expect(await readView()).toMatchObject({ done: 5, stop: undefined, more: false })
    expect((await readView()).spentUsd).toBeCloseTo(
      CALLS.reduce((sum, c) => sum + usd(c), 0),
      4
    )
    expect(booked.most).toBeLessThanOrEqual(2)
  })

  it('holds when every answer costs the most it can: the rest is not asked, not even after a press', async () => {
    const booked = costing((c) => c.worst)
    await round()
    const view = await readView()
    expect(view).toMatchObject({ stop: 'limit', maxUsd: 2 })
    expect(view.done).toBeGreaterThan(0)
    expect(view.done).toBeLessThan(5)
    const sent = service.mock.calls.length
    await goOnAlone()
    await round()
    await goOn()
    await round()
    expect(service).toHaveBeenCalledTimes(sent)
    expect(booked.most).toBeLessThanOrEqual(2)
  })
})

describe('a round', () => {
  it('asks everything once, unchanged, and writes down what it really cost', async () => {
    await round()
    expect(service).toHaveBeenCalledTimes(5)
    expect(new Set(service.mock.calls.map(([, init]) => idOf(init))).size).toBe(5)
    const [url, init] = service.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(new Headers(init?.headers).get('anthropic-beta')).toBe(CALLS[0].beta)

    const view = await readView()
    const one = (30_000 * price.input + 3000 * price.output) / 1e6
    expect(view).toMatchObject({ done: 5, running: 0, all: 5, more: false })
    expect(view.spentUsd).toBeCloseTo(5 * one, 6)
  })

  it('asks one at a time, also when several pages ask', async () => {
    let now = 0
    let most = 0
    service.mockImplementation(async (_url, init) => {
      most = Math.max(most, ++now)
      await new Promise((done) => setTimeout(done, 5))
      now -= 1
      return answered(`Answer to ${idOf(init)}`, model)
    })
    await Promise.all([round(), round(), round()])
    expect(most).toBe(1)
    expect(service).toHaveBeenCalledTimes(5)
  })

  it('leaves the round before alone', async () => {
    const before = [
      ['counselor-compare:first:book', '{"attempts":{},"choices":{}}'],
      ['counselor-compare:first:answer:next D01.t1', '{"text":"Old","complete":true}'],
    ]
    for (const [k, v] of before) store.set(k, v)
    await round()
    await goOn()
    for (const [k, v] of before) expect(store.get(k)).toBe(v)
    const { round: name, answers } = await readFile()
    expect(name).toBe('second')
    expect(answers['next D01.t1'].text).toBe('Answer to next D01.t1')
  })

  it('stops at a refused request, which costs nothing, and goes on after the next press', async () => {
    service.mockResolvedValueOnce(
      new Response('{"error":{"message":"Your credit balance is too low"}}', { status: 400 })
    )
    await round()
    expect(service).toHaveBeenCalledTimes(1)
    expect(await readView()).toMatchObject({ done: 0, running: 0, spentUsd: 0, more: false })
    expect((await readView()).stop).toContain('credit balance')

    await goOn()
    await round()
    const view = await readView()
    expect(view.done).toBe(5)
    expect(view.stop).toBeUndefined()
  })

  it('counts a broken answer at the most it can cost, keeps it and asks again only after a press', async () => {
    service.mockImplementationOnce(async () => answered('Only half', model, 0, false))
    await round()
    expect(service).toHaveBeenCalledTimes(1)
    const half = await readView()
    expect(half).toMatchObject({ done: 0, more: false })
    expect(half.stop).toBeTruthy()
    // Its beginning told what went in; how long it would have become is not known.
    const most = (30_000 * price.input + CALLS[0].body.max_tokens * price.output) / 1e6
    expect(half.spentUsd).toBeCloseTo(most, 6)
    expect(half.spentUsd).toBeLessThan(CALLS[0].worst)
    // Half an answer is not shown as an answer.
    expect(await readTalk(CALLS[0].talk)).toEqual({})

    // An answer is known by the millisecond it was asked in. The fake service is quicker than that.
    await new Promise((done) => setTimeout(done, 5))
    await goOn()
    await round()
    const { answers } = await readFile()
    expect(answers[CALLS[0].id]).toMatchObject({
      text: `Answer to ${CALLS[0].id}`,
      earlier: [{ text: 'Only half', complete: false }],
    })
  })

  it('counts an answer that never began at its worst price', async () => {
    service.mockRejectedValueOnce(new TypeError('fetch failed'))
    await round()
    expect(await readView()).toMatchObject({ done: 0, spentUsd: CALLS[0].worst, more: false })
  })

  it('stops at a refusal that says nothing', async () => {
    service.mockImplementation(async () => new Response('', { status: 403 }))
    await round()
    expect(service).toHaveBeenCalledTimes(1)
    expect((await readView()).stop).toBe('HTTP 403')
  })

  it('goes on by itself after a stop, but only a few times', async () => {
    service.mockImplementation(async () => new Response('no', { status: 400 }))
    for (let run = 0; run < 10; run++) {
      await goOnAlone()
      await round()
    }
    expect(service).toHaveBeenCalledTimes(5)
    // A press still works.
    await goOn()
    await round()
    expect(service).toHaveBeenCalledTimes(6)
  })

  it('waits and tries again when the service is busy', async () => {
    vi.useFakeTimers()
    service.mockResolvedValueOnce(
      new Response('busy', { status: 429, headers: { 'retry-after': '2' } })
    )
    const going = round()
    await vi.advanceTimersByTimeAsync(5000)
    await vi.runAllTimersAsync()
    await going
    expect(service).toHaveBeenCalledTimes(6)
    expect((await readFile()).answers[CALLS[0].id].retries).toBe(1)
  })
})

describe('when Redis stumbles', () => {
  const answerOf = (id: string) => `counselor-compare:second:answer:${id}`
  const BOOK = 'counselor-compare:second:book'

  it.each([
    ['the answer', answerOf(CALLS[0].id)],
    ['the book', BOOK],
  ])('keeps a paid answer although %s cannot be written for a minute', async (_what, key) => {
    vi.useFakeTimers()
    service.mockImplementation(async (_url, init) => {
      const id = idOf(init)
      if (id === CALLS[0].id) {
        broken.add(key)
        setTimeout(() => broken.delete(key), 60_000)
      }
      return answered(`Answer to ${id}`, model)
    })
    const going = round()
    await vi.advanceTimersByTimeAsync(90_000)
    await going
    expect((await readView()).done).toBeGreaterThan(0)
    // Without the book nothing new is asked. The next round goes on where this one ended.
    const next = round()
    await vi.advanceTimersByTimeAsync(90_000)
    await next
    expect(service).toHaveBeenCalledTimes(5)
    const { answers } = await readFile()
    expect(Object.keys(answers)).toHaveLength(5)
    expect(answers[CALLS[0].id].earlier).toBeUndefined()
    expect(await readView()).toMatchObject({ done: 5, running: 0 })
  })

  it('gives up before the function ends, and does not ask the same again', async () => {
    vi.useFakeTimers()
    service.mockImplementationOnce(async () => {
      broken.add(BOOK)
      return answered('Here', model)
    })
    const started = Date.now()
    const going = round()
    await vi.advanceTimersByTimeAsync(300_000)
    await going
    expect(service).toHaveBeenCalledTimes(1)
    // The answer itself is there: the next one to look finds it, and nothing is asked twice.
    broken.clear()
    vi.setSystemTime(started + 400_000)
    expect((await claim())?.id).toBe(CALLS[1].id)
  })

  it('does not wait for ever for a Redis that says nothing', async () => {
    vi.useFakeTimers()
    const silent = vi.spyOn(cacheFake, 'cacheSetNx').mockReturnValue(new Promise(() => {}))
    const asked = expect(claim()).rejects.toThrow('not free')
    await vi.advanceTimersByTimeAsync(9_000)
    await asked
    silent.mockRestore()
  })

  it('writes nothing once the lock has gone to somebody else', async () => {
    await claim()
    const before = store.get(BOOK)
    const late = vi.spyOn(cacheFake, 'cacheGetManyResult').mockImplementationOnce(async () => {
      store.set('counselor-compare:second:lock', JSON.stringify('somebody else'))
      return { hit: true, data: [JSON.parse(before as string)] }
    })
    await expect(choose('D01', { good: [] })).rejects.toThrow('cannot be written')
    late.mockRestore()
    expect(store.get(BOOK)).toBe(before)
    expect(store.get('counselor-compare:second:lock')).toBe(JSON.stringify('somebody else'))
  })

  it('counts the time from the beginning of the function', async () => {
    await round(Date.now() - 80_000)
    expect(service).not.toHaveBeenCalled()
  })
})

describe('a call whose function was cut off', () => {
  it('counts as lost after its time, stops the round and stays on the bill', async () => {
    vi.useFakeTimers()
    expect((await claim())?.id).toBe(CALLS[0].id)
    expect(await claim()).toBeUndefined()
    vi.setSystemTime(Date.now() + 400_000)
    expect(await claim()).toBeUndefined()
    expect(await readView()).toMatchObject({ stop: 'lost', spentUsd: CALLS[0].worst })
    await goOn()
    expect((await claim())?.id).toBe(CALLS[0].id)
    expect(spentUsd(await readBook())).toBeCloseTo(2 * CALLS[0].worst, 6)
  })

  it('is not asked again when its answer had already come in', async () => {
    vi.useFakeTimers()
    await claim()
    store.set(
      `counselor-compare:second:answer:${CALLS[0].id}`,
      JSON.stringify({ text: 'Here', blocks: [], retries: 0, complete: true, usd: 0.3 })
    )
    vi.setSystemTime(Date.now() + 400_000)
    expect((await claim())?.id).toBe(CALLS[1].id)
    expect(spentUsd(await readBook())).toBeCloseTo(0.3 + CALLS[1].worst, 6)
  })
})

describe('without Redis', () => {
  it('nothing is asked', async () => {
    redis.down = true
    await round()
    expect(service).not.toHaveBeenCalled()
    await expect(readView()).rejects.toThrow('cannot be read')
  })
})

describe('what the page gets', () => {
  it('has the state of the one answer of every talk, and the choice', async () => {
    await claim()
    const { talks } = await readView()
    expect(talks.map((t) => t.answers)).toEqual(
      TALKS.map((t) => ({ 가: t.id === CALLS[0].talk ? 'running' : 'open' }))
    )
    await choose('D02', { good: ['가'] })
    expect((await readView()).talks.map((t) => t.choice)).toEqual([
      undefined,
      { good: ['가'] },
      undefined,
      undefined,
      undefined,
    ])
  })

  it('shows the answer without the marker, and the questions offered below it', async () => {
    service.mockImplementation(async () =>
      answered('**Stay.** Because.\n\n||FOLLOWUP||["What about May?","And money?"]', model)
    )
    await round()
    expect((await readTalk('D01'))['가']).toEqual({
      text: '**Stay.** Because.',
      next: ['What about May?', 'And money?'],
    })
    expect(await readTalk('nobody')).toEqual({})
  })
})
