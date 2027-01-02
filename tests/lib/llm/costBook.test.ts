/**
 * AI 비용 장부 — 서버가 다시 떠도 남는 하루 · 한 달 합계. 이름이 없는 AI 는 'other' 로 보이고,
 * 못 읽으면 0 이 아니라 'unread'. 장부가 멈추거나 실패해도 손님의 답은 그대로이고 늦지 않다.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const redis = vi.hoisted(() => ({
  up: true,
  hang: false,
  numbers: new Map<string, number>(),
  ttl: new Map<string, number>(),
}))
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))

const next = vi.hoisted(() => ({ after: vi.fn() }))

vi.mock('next/server', async (actual) => ({
  ...(await actual<typeof import('next/server')>()),
  after: next.after,
}))
vi.mock('@/lib/logger', () => ({ logger: log }))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheIncrBy: vi.fn((key: string, by: number, ttl: number) => {
    if (redis.hang) return new Promise(() => {})
    if (!redis.up) return Promise.resolve(null)
    const next = (redis.numbers.get(key) ?? 0) + by
    redis.numbers.set(key, next)
    if (ttl > 0) redis.ttl.set(key, ttl)
    return Promise.resolve(next)
  }),
  cacheMGetNumbersStrict: vi.fn((keys: string[]) => {
    if (redis.hang) return new Promise(() => {})
    return Promise.resolve(redis.up ? keys.map((key) => redis.numbers.get(key) ?? 0) : null)
  }),
}))

import { cacheIncrBy } from '@/lib/cache/redis-cache'
import { TEAM_OF_LABEL, bookCost, costLabelOf, noteCost, readCost } from '@/lib/llm/costBook'
import { callClaude } from '@/lib/llm/claude'
import { resetMetrics } from '@/lib/metrics'

const kst = (text: string) => new Date(`${text}+09:00`)

beforeEach(() => {
  vi.clearAllMocks()
  resetMetrics()
  redis.up = true
  redis.hang = false
  redis.numbers.clear()
  redis.ttl.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('noteCost', () => {
  it('adds the call to the day and to the month, both in Korean time', async () => {
    // 1 월 31 일 밤 UTC = 2 월 1 일 아침 한국.
    await noteCost('counselor.realtime', 1_200, new Date('2027-01-31T20:00:00Z'))
    await noteCost('counselor.realtime', 800, new Date('2027-01-31T21:00:00Z'))
    expect(Object.fromEntries(redis.numbers)).toEqual({
      'ai:cost:counselor.realtime:2027-02-01': 2_000,
      'ai:calls:counselor.realtime:2027-02-01': 2,
      'ai:cost:counselor.realtime:2027-02': 2_000,
      'ai:calls:counselor.realtime:2027-02': 2,
    })
    expect([...redis.ttl]).toHaveLength(4)
    expect(new Set(redis.ttl.values())).toEqual(new Set([400 * 24 * 60 * 60]))
  })

  it('sets the lifetime once, when the number is new, not with every answer', async () => {
    const at = kst('2027-01-04T12:00:00')
    await noteCost('tarot-daily', 10, at)
    vi.mocked(cacheIncrBy).mockClear()
    await noteCost('tarot-daily', 10, at)
    expect(vi.mocked(cacheIncrBy).mock.calls.map(([, , ttl]) => ttl)).toEqual([0, 0, 0, 0])
  })

  it('puts the continuation of an answer under the same name', () => {
    expect(costLabelOf('counselor.realtime:cont2')).toBe('counselor.realtime')
  })

  it('books an AI nobody named under "other", so it cannot hide', async () => {
    expect(costLabelOf('brand-new-job')).toBe('other')
    expect(costLabelOf('claude')).toBe('other')
    await noteCost('brand-new-job', 5, kst('2027-01-04T12:00:00'))
    expect(redis.numbers.get('ai:cost:other:2027-01-04')).toBe(5)
  })

  it('takes no number that is not one', async () => {
    await noteCost('sales-plan', Number.NaN)
    await noteCost('sales-plan', -3)
    expect(cacheIncrBy).not.toHaveBeenCalled()
  })

  it('gives up after two seconds when the store hangs, and never throws', async () => {
    vi.useFakeTimers()
    redis.hang = true
    let over = false
    void noteCost('sales-plan', 5).then(() => (over = true))
    await vi.advanceTimersByTimeAsync(2_100)
    expect(over).toBe(true)

    vi.mocked(cacheIncrBy).mockImplementationOnce(() => {
      throw new Error('away')
    })
    redis.hang = false
    await expect(noteCost('sales-plan', 5)).resolves.toBeUndefined()
  })
})

describe('readCost', () => {
  it('adds the days up per name', async () => {
    await noteCost('sales-plan', 10, kst('2027-01-04T09:00:00'))
    await noteCost('sales-plan', 30, kst('2027-01-05T09:00:00'))
    await noteCost('tarot-daily', 7, kst('2027-01-06T09:00:00'))
    const cost = await readCost(kst('2027-01-04T12:00:00'), kst('2027-01-05T12:00:00'))
    expect(cost).not.toBe('unread')
    if (cost === 'unread') return
    expect(cost['sales-plan']).toEqual({ usdMicro: 40, calls: 2 })
    expect(cost['tarot-daily']).toEqual({ usdMicro: 0, calls: 0 })
  })

  it('reads whole months from the month counter and the rest from the days', async () => {
    redis.numbers.set('ai:cost:sales-plan:2027-01', 1_000)
    redis.numbers.set('ai:cost:sales-plan:2027-01-15', 1_000)
    redis.numbers.set('ai:cost:sales-plan:2026-12-31', 50)
    redis.numbers.set('ai:cost:sales-plan:2027-02-01', 3)
    redis.numbers.set('ai:cost:sales-plan:2027-02-02', 900)
    const cost = await readCost(kst('2026-12-31T01:00:00'), kst('2027-02-01T23:00:00'))
    expect(cost === 'unread' ? cost : cost['sales-plan'].usdMicro).toBe(1_053)
  })

  it('says "unread" when the store is away or hangs, never zero', async () => {
    redis.up = false
    expect(await readCost(new Date(), new Date())).toBe('unread')
    vi.useFakeTimers()
    redis.up = true
    redis.hang = true
    const cost = readCost(new Date(), new Date())
    await vi.advanceTimersByTimeAsync(5_000)
    expect(await cost).toBe('unread')
  })
})

describe('the names', () => {
  // 손님 · 소셜 · 머리 · 도우미의 AI 는 모두 이 파일들을 거친다. 새 이름을 붙이고 장부에 안 적으면 여기서 걸린다.
  const SRC = path.resolve(__dirname, '../../../src')
  const CALLS_AI =
    /callClaude|callSocialModel|callSocialAgentModel|streamClaude|claudeSSE|\.\/llm'|social\/llm'/
  /** 폰 알림 이름. AI 가 아니다. */
  const NOT_AI = new Set(['social-crisis'])

  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name)
      if (statSync(full).isDirectory()) return files(full)
      return /\.tsx?$/.test(name) ? [full] : []
    })
  }

  it('has a team for every AI of the site', () => {
    const named = new Set<string>()
    for (const file of files(SRC)) {
      const text = readFileSync(file, 'utf8')
      if (!CALLS_AI.test(text)) continue
      for (const [line] of text.matchAll(/\blabel: .*/g)) {
        for (const [, label] of line.matchAll(/'([a-z][a-z0-9]*(?:[.-][a-z0-9]+)+)'/g)) {
          if (!NOT_AI.has(label)) named.add(label)
        }
      }
    }
    expect(named.size).toBeGreaterThan(12)
    expect([...named].filter((label) => !(label in TEAM_OF_LABEL))).toEqual([])
  })

  it('knows the AIs that are still being built, so they do not land in "other" on their first day', () => {
    const teams = ['social-toon-look', 'year.ai', 'year.ai.again:cont1'].map(
      (label) => TEAM_OF_LABEL[costLabelOf(label)]
    )
    expect(teams).toEqual(['posts', 'customers', 'customers'])
  })

  it('has a team for every kind of social call, which is named after its kind', () => {
    const llm = readFileSync(path.join(SRC, 'lib/social/llm.ts'), 'utf8')
    expect(llm).toContain('`social-${kind}`')
    for (const kind of ['draft', 'judge', 'safety', 'reply', 'learn', 'visual', 'agent']) {
      expect(TEAM_OF_LABEL).toHaveProperty(`social-${kind}`)
    }
  })
})

describe('bookCost', () => {
  const booked = (label: string) =>
    [...redis.numbers.entries()].find(([key]) => key.startsWith(`ai:cost:${label}:`))?.[1]

  it('keeps the server awake for a note that has already started', async () => {
    bookCost('sales-plan', 1_234)
    expect(next.after).toHaveBeenCalledWith(expect.any(Promise))
    await next.after.mock.calls[0][0]
    expect(booked('sales-plan')).toBe(1_234)
  })

  it('books it outside a request as well, where after() throws', async () => {
    next.after.mockImplementationOnce(() => {
      throw new Error('outside a request scope')
    })
    expect(() => bookCost('sales-plan', 5)).not.toThrow()
    await vi.waitFor(() => expect(booked('sales-plan')).toBe(5))
  })

  it('lets a failing store fail alone', async () => {
    vi.mocked(cacheIncrBy).mockRejectedValueOnce(new Error('away'))
    bookCost('sales-plan', 5)
    await expect(next.after.mock.calls[0][0]).resolves.toBeUndefined()
  })
})

describe('the way into the book', () => {
  const SRC = path.resolve(__dirname, '../../../src')
  const read = (file: string) => readFileSync(path.join(SRC, file), 'utf8')

  it('is one function for every kind of call, so no cost is counted without being booked', () => {
    const claude = read('lib/llm/claude.ts')
    expect(claude.match(/'claude\.cost\.usd_micro'/g)).toHaveLength(1)
    expect(claude.match(/\brecordCost\(usd, model, label\)/g)).toHaveLength(3)
  })

  it('stays out of metrics.ts, which the browser loads as well', () => {
    expect(read('lib/metrics.ts')).not.toMatch(/next\/server|costBook/)
  })
})

describe("the customer's answer", () => {
  const ANSWER = {
    content: [{ type: 'text', text: 'Hello there' }],
    stop_reason: 'end_turn',
    usage: { input_tokens: 1_000, output_tokens: 1_000 },
  }
  const ask = () =>
    callClaude({
      feature: 'tarot.daily',
      label: 'tarot-daily',
      systemPrompt: 's',
      userPrompt: 'u',
      maxTokens: 100,
    } as Parameters<typeof callClaude>[0])

  beforeEach(() => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(ANSWER), { status: 200 }))
    )
  })

  it('ends in the book', async () => {
    await ask()
    await vi.waitFor(() =>
      expect([...redis.numbers.keys()].some((key) => key.startsWith('ai:cost:tarot-daily:'))).toBe(
        true
      )
    )
  })

  it('is the same and comes at once when the book hangs', async () => {
    redis.hang = true
    const started = Date.now()
    const { text } = await ask()
    expect(text).toBe('Hello there')
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  it('is the same when the book throws', async () => {
    vi.mocked(cacheIncrBy).mockImplementation(() => {
      throw new Error('away')
    })
    expect((await ask()).text).toBe('Hello there')
  })
})
