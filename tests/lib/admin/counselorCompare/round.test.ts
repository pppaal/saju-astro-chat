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
import { CALLS, LETTERS, MAX_USD, TALKS } from '@/lib/admin/counselorCompare/questions'
import { readFile, readTalk, readView } from '@/lib/admin/counselorCompare/view'
import { pricingFor } from '@/lib/config/llm-policy'

const model = CALLS[0].body.model
const service = vi.fn<typeof fetch>()
/** Which call a request was. */
const idOf = (init?: RequestInit) => CALLS.find((c) => JSON.stringify(c.body) === init?.body)?.id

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
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('the prepared questions', () => {
  it('are eight talks with three answers each, and any two of them fit under the limit', () => {
    expect(TALKS).toHaveLength(8)
    expect(CALLS).toHaveLength(24)
    for (const t of TALKS) {
      const mine = CALLS.filter((c) => c.talk === t.id)
      expect(mine.map((c) => c.letter).sort()).toEqual([...LETTERS])
      expect(new Set(mine.map((c) => c.version)).size).toBe(3)
    }
    expect(Math.max(...CALLS.map((c) => c.worst)) * 2).toBeLessThan(MAX_USD)
  })

  it('do not always hide the same version behind the same letter', () => {
    const order = (talk: string) =>
      LETTERS.map((l) => CALLS.find((c) => c.talk === talk && c.letter === l)?.version).join()
    expect(new Set(TALKS.map((t) => order(t.id))).size).toBeGreaterThan(2)
  })

  it('go out by letter, so the order in which answers arrive gives no version away', () => {
    for (const t of TALKS) {
      expect(CALLS.filter((c) => c.talk === t.id).map((c) => c.letter)).toEqual([...LETTERS])
    }
    const first = CALLS.filter((c) => c.letter === '가').map((c) => c.version)
    expect(new Set(first).size).toBeGreaterThan(1)
  })
})

describe('a round', () => {
  it('asks everything once, unchanged, and writes down what it really cost', async () => {
    await round()
    expect(service).toHaveBeenCalledTimes(24)
    expect(new Set(service.mock.calls.map(([, init]) => idOf(init))).size).toBe(24)
    const [url, init] = service.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(new Headers(init?.headers).get('anthropic-beta')).toBe(CALLS[0].beta)

    const view = await readView()
    const price = pricingFor(model)
    const one = (30_000 * price.input + 3000 * price.output) / 1e6
    expect(view).toMatchObject({ done: 24, running: 0, all: 24, more: false })
    expect(view.spentUsd).toBeCloseTo(24 * one, 6)
  })

  it('sends the first question alone', async () => {
    let free = () => {}
    service.mockImplementationOnce(
      (_url, init) =>
        new Promise((done) => (free = () => done(answered(`Answer to ${idOf(init)}`, model))))
    )
    const going = round()
    await vi.waitFor(() => expect(service).toHaveBeenCalledTimes(1))
    await new Promise((done) => setTimeout(done, 50))
    expect(service).toHaveBeenCalledTimes(1)
    free()
    await going
    expect(service).toHaveBeenCalledTimes(24)
  })

  it('asks nothing twice when two pages ask at the same time', async () => {
    await Promise.all([round(), round(), round()])
    expect(service).toHaveBeenCalledTimes(24)
  })

  it('never goes past the limit, whatever the answers cost', async () => {
    service.mockImplementation(async () => answered('Long', model, 90_000))
    let highest = 0
    const set = store.set.bind(store)
    vi.spyOn(store, 'set').mockImplementation((k, v) => {
      if (k.endsWith(':book')) highest = Math.max(highest, spentUsd(JSON.parse(v)))
      return set(k, v)
    })
    // Every answer is dear, but not dearer than its worst case: only the sum can go past the limit.
    await round()
    vi.restoreAllMocks()
    const view = await readView()
    expect(view.stop).toBe('limit')
    expect(view.done).toBeLessThan(24)
    expect(highest).toBeLessThanOrEqual(MAX_USD)
    const sent = service.mock.calls.length
    await goOn()
    await round()
    expect(service).toHaveBeenCalledTimes(sent)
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
    expect(view.done).toBe(24)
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
    const price = pricingFor(model)
    const most = (30_000 * price.input + CALLS[0].body.max_tokens * price.output) / 1e6
    expect(half.spentUsd).toBeCloseTo(most, 6)
    expect(half.spentUsd).toBeLessThan(CALLS[0].worst)
    // Half an answer is not shown as an answer.
    expect(await readTalk(CALLS[0].talk)).toEqual({})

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

  it('does not go on by itself once the limit is reached', async () => {
    service.mockImplementation(async () => answered('Long', model, 90_000))
    await round()
    const sent = service.mock.calls.length
    await goOnAlone()
    await round()
    expect((await readView()).stop).toBe('limit')
    expect(service).toHaveBeenCalledTimes(sent)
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
    expect(service).toHaveBeenCalledTimes(25)
    expect((await readFile()).answers[CALLS[0].id].retries).toBe(1)
  })
})

describe('when Redis stumbles', () => {
  const answerOf = (id: string) => `counselor-compare:first:answer:${id}`
  const BOOK = 'counselor-compare:first:book'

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
    expect(service).toHaveBeenCalledTimes(24)
    const { answers } = await readFile()
    expect(Object.keys(answers)).toHaveLength(24)
    expect(answers[CALLS[0].id].earlier).toBeUndefined()
    expect(await readView()).toMatchObject({ done: 24, running: 0 })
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
      store.set('counselor-compare:first:lock', JSON.stringify('somebody else'))
      return { hit: true, data: [JSON.parse(before as string)] }
    })
    await expect(choose('D01', { best: 'same', good: [] })).rejects.toThrow('cannot be written')
    late.mockRestore()
    expect(store.get(BOOK)).toBe(before)
    expect(store.get('counselor-compare:first:lock')).toBe(JSON.stringify('somebody else'))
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
      `counselor-compare:first:answer:${CALLS[0].id}`,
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

describe('what the page may know', () => {
  it('names the versions only when all eight talks have a choice', async () => {
    await round()
    for (const [i, t] of TALKS.entries()) {
      expect(JSON.stringify(await readView())).not.toMatch(/"(a|e0|e1)"|versions/)
      await choose(t.id, { best: i ? '가' : 'same', good: i ? ['가', '다'] : [] })
    }
    const { talks } = await readView()
    for (const t of talks) {
      for (const l of LETTERS) {
        const call = CALLS.find((c) => c.talk === t.id && c.letter === l)
        expect(t.versions?.[l]).toBe(call?.version)
      }
    }
    expect(talks[0].choice).toEqual({ best: 'same', good: [] })
  })

  it('names them after the talks that are complete when the limit ended it early', async () => {
    service.mockImplementation(async () => answered('Long', model, 60_000))
    await round()
    const early = await readView()
    expect(early.stop).toBe('limit')
    const complete = early.talks.filter((t) => LETTERS.every((l) => t.answers[l] === 'done'))
    expect(complete.length).toBeGreaterThan(0)
    expect(complete.length).toBeLessThan(TALKS.length)
    expect(early.talks[0].versions).toBeUndefined()
    for (const t of complete) await choose(t.id, { best: 'same', good: [] })
    expect((await readView()).talks[0].versions).toBeDefined()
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
