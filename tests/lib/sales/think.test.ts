// The call itself: no money, no call; every way a call can end leaves the right amount on the ledger; the log never
// holds the prompt or the text. All numbers and prices are made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const callClaude = vi.hoisted(() => vi.fn())
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', async () => (await import('./fakeRedis')).cacheFake)
vi.mock('@/lib/logger', () => ({ logger: log }))
vi.mock('@/lib/db/prisma', () => ({ prisma: {} }))
vi.mock('@/lib/llm/claude', async (original) => ({
  extractJsonObject: (await original<typeof import('@/lib/llm/claude')>()).extractJsonObject,
  isClaudeAvailable: () => Boolean(process.env.ANTHROPIC_API_KEY),
  callClaude,
}))

import { emptyRedis, kept, redis } from './fakeRedis'
import { madeUpState } from './madeUpState'
import { madeUpReport } from './madeUpReport'
import { allowedCards } from '@/lib/sales/allowed'
import { SALES_SYSTEM } from '@/lib/sales/prompt'
import { think } from '@/lib/sales/think'
import { SALES_DAY_CAP_USD } from '@/lib/sales/types'
import { possibleOrders } from '@/lib/sales/workOrders'

const NOW = new Date('2027-02-15T11:10:00Z')
const DAY = 'sales:spend:day:2027-02-15'
const state = madeUpState()
const report = madeUpReport(NOW, { site: { last7: { visitors: 57 } } })
const input = {
  report,
  state,
  allowed: allowedCards(state, NOW, true, report),
  orders: possibleOrders(report, state, NOW, true),
  yearOnSale: true,
  reason: 'weekly' as const,
  now: NOW,
}
const soon = () => Date.now() + 280_000
const usd = () => Number(kept.get(DAY) ?? 0) / 1_000_000
const answer = (over: object = {}, body: object = {}) => ({
  text: JSON.stringify({
    stuck: '지난 7일에 온 사람은 57명이에요. 아직 적어서 몰라요.',
    cause: '아마 사이트를 아는 사람이 적은 것일 수 있어요.',
    week: '그대로 두고 한 주 더 세어 보세요.',
    pick: 2,
    pickWhy: '질문 카드를 시험해 봐요.',
    order: 1,
    ...body,
  }),
  usd: 0.21,
  model: 'made-up-model',
  stopReason: 'end_turn',
  ...over,
})
const broken = (name: string, more: object = {}) =>
  Object.assign(new Error('made-up message'), { name, ...more })

beforeEach(() => {
  emptyRedis()
  vi.stubEnv('ANTHROPIC_API_KEY', 'made-up-key')
  callClaude.mockReset().mockResolvedValue(answer())
  Object.values(log).forEach((fn) => fn.mockClear())
})
afterEach(() => vi.unstubAllEnvs())

describe('think', () => {
  it('gives the checked answer and leaves the real cost on the ledger', async () => {
    const thought = await think(input, soon())
    expect('checked' in thought && thought.checked.pick?.card).toBe('calendar_ask')
    expect('checked' in thought && thought.checked.fromCode).toEqual([])
    expect(usd()).toBe(0.21)
  })

  it('asks once, with the policy of this feature, a time limit and no second try', async () => {
    await think(input, soon())
    expect(callClaude).toHaveBeenCalledTimes(1)
    const [options] = callClaude.mock.calls[0]
    expect(options).toMatchObject({
      feature: 'sales.plan',
      systemPrompt: SALES_SYSTEM,
      retryOnTransportError: false,
    })
    expect(options.timeoutMs).toBeLessThanOrEqual(200_000)
    expect(options.abortSignal).toBeInstanceOf(AbortSignal)
  })

  it('has the worst case on the ledger while it waits, and that fits into a day', async () => {
    let waiting = 0
    callClaude.mockImplementation(async () => {
      waiting = usd()
      return answer()
    })
    await think(input, soon())
    expect(waiting).toBeGreaterThan(0.21)
    expect(waiting).toBeLessThan(SALES_DAY_CAP_USD / 2)
  })

  it.each([
    ['a refusal costs what it says', broken('ClaudeRefusalError', { usd: 0.03 }), 0.03],
    ['a call the API had no room for costs nothing', broken('ClaudeApiError', { status: 529 }), 0],
    ['a call it turned away costs nothing', broken('ClaudeApiError', { status: 429 }), 0],
  ])('%s', async (_name, err, cost) => {
    callClaude.mockRejectedValue(err)
    expect(await think(input, soon())).toEqual({ failed: 'ai_failed' })
    expect(usd()).toBe(cost)
  })

  it.each(['TimeoutError', 'AbortError', 'TypeError'])(
    'after a %s it may have been billed, so the worst case stays',
    async (name) => {
      callClaude.mockRejectedValue(broken(name))
      expect(await think(input, soon())).toEqual({ failed: 'ai_failed' })
      expect(usd()).toBeGreaterThan(0.3)
    }
  )

  it.each([500, 502, 504, undefined])(
    'after an error %s of the API it may have been billed, so the worst case stays',
    async (status) => {
      callClaude.mockRejectedValue(broken('ClaudeApiError', { status }))
      expect(await think(input, soon())).toEqual({ failed: 'ai_failed' })
      expect(usd()).toBeGreaterThan(0.3)
    }
  )

  it('without a cost in the answer the worst case stays', async () => {
    callClaude.mockResolvedValue(answer({ usd: 0 }))
    await think(input, soon())
    expect(usd()).toBeGreaterThan(0.3)
  })

  it.each([
    ['cut off', answer({ stopReason: 'max_tokens' })],
    ['no JSON', answer({ text: '미안해요.' })],
  ])('%s: failed, and paid for', async (_name, result) => {
    callClaude.mockResolvedValue(result)
    expect(await think(input, soon())).toEqual({ failed: 'ai_failed' })
    expect(usd()).toBe(0.21)
  })

  it('no reservation, no call', async () => {
    kept.set(DAY, String(1.9 * 1_000_000))
    expect(await think(input, soon())).toEqual({ failed: 'no_money' })
    redis.down = true
    expect(await think(input, soon())).toEqual({ failed: 'no_money' })
    expect(callClaude).not.toHaveBeenCalled()
  })

  it('the button stops earlier than the Monday', async () => {
    kept.set(DAY, String(0.9 * 1_000_000))
    expect(await think({ ...input, reason: 'asked' }, soon())).toEqual({ failed: 'no_money' })
    expect('checked' in (await think(input, soon()))).toBe(true)
    expect(callClaude).toHaveBeenCalledTimes(1)
  })

  it('too little time or no key: no call and nothing reserved', async () => {
    expect(await think(input, Date.now() + 60_000)).toEqual({ failed: 'ai_failed' })
    vi.stubEnv('ANTHROPIC_API_KEY', '')
    expect(await think(input, soon())).toEqual({ failed: 'ai_failed' })
    expect(callClaude).not.toHaveBeenCalled()
    expect(kept.size).toBe(0)
  })

  it('logs no prompt and no text', async () => {
    await think(input, soon())
    callClaude.mockResolvedValue(answer({}, { stuck: '대표님, 팔릴 거예요.' }))
    await think(input, soon())
    callClaude.mockRejectedValue(broken('Error'))
    await think(input, soon())
    const lines = JSON.stringify(Object.values(log).flatMap((fn) => fn.mock.calls))
    expect(lines).toContain('stuck:promise')
    expect(lines).not.toMatch(/[가-힣]/)
    expect(lines).not.toContain('made-up message')
  })
})
