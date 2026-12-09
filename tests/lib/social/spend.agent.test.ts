/**
 * 소셜 장부의 에이전트 kind (spend.ts) — 인메모리 Redis 가짜.
 * 일 상한 거절 + 롤백(월 합계·일 agent), 월 상한 거절 + 롤백(셋 다), lean 상한, off 거절,
 * 정산은 일 agent 를 delta 만큼 한 번만, INCRBY null → 'ledger' 거절, getSocialBudget.agent.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const fake = vi.hoisted(() => ({
  up: true,
  failKeys: new Set<string>(),
  store: new Map<string, number>(),
  nx: new Set<string>(),
  incrLog: [] as Array<{ key: string; delta: number }>,
}))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheIncrBy: vi.fn(async (key: string, delta: number) => {
    if (!fake.up || fake.failKeys.has(key)) return null
    const v = (fake.store.get(key) ?? 0) + Math.round(delta)
    fake.store.set(key, v)
    fake.incrLog.push({ key, delta: Math.round(delta) })
    return v
  }),
  cacheMGetNumbersStrict: vi.fn(async (keys: string[]) =>
    fake.up ? keys.map((k) => fake.store.get(k) ?? 0) : null
  ),
  cacheSetNx: vi.fn(async (key: string) => {
    if (!fake.up) return null
    if (fake.nx.has(key)) return false
    fake.nx.add(key)
    return true
  }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import {
  getSocialBudget,
  reserveSocialSpend,
  reserveSocialSpendDetailed,
  resetSocialSpendStateForTests,
  settleSocialSpend,
  socialAgentDailyCapUsd,
  socialAgentMonthlyCapUsd,
} from '@/lib/social/spend'

const NOW = new Date('2026-12-09T15:00:00Z')
const M = 'social:spend:2026-12'
const TOTAL = `${M}:total`
const AGENT_MONTH = `${M}:agent`
const DAY = 'social:spend:day:2026-12-09'
const AGENT_DAY = 'social:spend:day:2026-12-09:agent'
const MICRO = 1_000_000

const originalEnv = process.env
const get = (k: string) => fake.store.get(k) ?? 0

beforeEach(() => {
  fake.up = true
  fake.failKeys.clear()
  fake.store.clear()
  fake.nx.clear()
  fake.incrLog = []
  resetSocialSpendStateForTests()
  process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  for (const k of [
    'SOCIAL_LLM',
    'SOCIAL_LLM_MONTHLY_BUDGET_USD',
    'SOCIAL_AGENT_DAILY_USD',
    'SOCIAL_AGENT_LEAN_DAILY_USD',
    'SOCIAL_AGENT_MONTHLY_USD',
  ]) {
    delete process.env[k]
  }
})
afterEach(() => {
  process.env = originalEnv
})

describe('agent caps from env', () => {
  it('defaults: full $5/day, lean $2/day, off 0, month $50; clamped', () => {
    expect(socialAgentDailyCapUsd('full')).toBe(5)
    expect(socialAgentDailyCapUsd('lean')).toBe(2)
    expect(socialAgentDailyCapUsd('off')).toBe(0)
    expect(socialAgentMonthlyCapUsd()).toBe(50)
    process.env.SOCIAL_AGENT_DAILY_USD = '99'
    process.env.SOCIAL_AGENT_LEAN_DAILY_USD = '99'
    process.env.SOCIAL_AGENT_MONTHLY_USD = '999'
    expect(socialAgentDailyCapUsd('full')).toBe(20)
    expect(socialAgentDailyCapUsd('lean')).toBe(5)
    expect(socialAgentMonthlyCapUsd()).toBe(200)
    process.env.SOCIAL_AGENT_DAILY_USD = 'abc'
    expect(socialAgentDailyCapUsd('full')).toBe(5)
    process.env.SOCIAL_AGENT_DAILY_USD = '-3'
    expect(socialAgentDailyCapUsd('full')).toBe(0)
  })
})

describe('reserveSocialSpendDetailed — agent', () => {
  it('reserves on total, agent day, agent month and day total', async () => {
    const r = await reserveSocialSpendDetailed(1, 'agent', NOW)
    expect(r.ok).toBe(true)
    expect(get(TOTAL)).toBe(1 * MICRO)
    expect(get(AGENT_DAY)).toBe(1 * MICRO)
    expect(get(AGENT_MONTH)).toBe(1 * MICRO)
    expect(get(DAY)).toBe(1 * MICRO)
    // 순서: 월 합계 → 일 agent → 월 agent → 일 합계
    expect(fake.incrLog.map((x) => x.key)).toEqual([TOTAL, AGENT_DAY, AGENT_MONTH, DAY])
  })

  it('the daily cap denies and rolls back the total and the agent day', async () => {
    fake.store.set(AGENT_DAY, 4.5 * MICRO)
    fake.store.set(TOTAL, 10 * MICRO)
    const r = await reserveSocialSpendDetailed(1, 'agent', NOW)
    expect(r).toEqual({ ok: false, reason: 'agent_day_cap' })
    expect(get(TOTAL)).toBe(10 * MICRO)
    expect(get(AGENT_DAY)).toBe(4.5 * MICRO)
    expect(get(AGENT_MONTH)).toBe(0)
    expect(get(DAY)).toBe(0)
  })

  it('the monthly cap denies and rolls back all three', async () => {
    fake.store.set(AGENT_MONTH, 49.5 * MICRO)
    fake.store.set(TOTAL, 100 * MICRO)
    const r = await reserveSocialSpendDetailed(1, 'agent', NOW)
    expect(r).toEqual({ ok: false, reason: 'agent_month_cap' })
    expect(get(TOTAL)).toBe(100 * MICRO)
    expect(get(AGENT_DAY)).toBe(0)
    expect(get(AGENT_MONTH)).toBe(49.5 * MICRO)
    expect(get(DAY)).toBe(0)
  })

  it('lean mode uses the lean daily cap ($2)', async () => {
    // 월 ≥ 85% → lean
    fake.store.set(TOTAL, 171 * MICRO)
    expect((await getSocialBudget(NOW)).mode).toBe('lean')
    expect((await reserveSocialSpendDetailed(1.5, 'agent', NOW)).ok).toBe(true)
    expect(await reserveSocialSpendDetailed(1, 'agent', NOW)).toEqual({
      ok: false,
      reason: 'agent_day_cap',
    })
  })

  it('off mode denies before touching the ledger', async () => {
    fake.store.set(TOTAL, 200 * MICRO)
    expect(await reserveSocialSpendDetailed(0.5, 'agent', NOW)).toEqual({
      ok: false,
      reason: 'mode',
    })
    expect(fake.incrLog).toEqual([])
  })

  it('a zero cap means the agent is off (no ledger write)', async () => {
    process.env.SOCIAL_AGENT_DAILY_USD = '0'
    expect(await reserveSocialSpendDetailed(0.5, 'agent', NOW)).toEqual({
      ok: false,
      reason: 'agent_day_cap',
    })
    process.env.SOCIAL_AGENT_DAILY_USD = '5'
    process.env.SOCIAL_AGENT_MONTHLY_USD = '0'
    expect(await reserveSocialSpendDetailed(0.5, 'agent', NOW)).toEqual({
      ok: false,
      reason: 'agent_month_cap',
    })
    expect(fake.incrLog).toEqual([])
  })

  it('a null INCRBY on the agent day key → ledger denial, total rolled back', async () => {
    fake.failKeys.add(AGENT_DAY)
    const r = await reserveSocialSpendDetailed(1, 'agent', NOW)
    expect(r).toEqual({ ok: false, reason: 'ledger' })
    expect(get(TOTAL)).toBe(0)
  })

  it('a null INCRBY on the agent month key → ledger denial, total and agent day rolled back', async () => {
    fake.failKeys.add(AGENT_MONTH)
    const r = await reserveSocialSpendDetailed(1, 'agent', NOW)
    expect(r).toEqual({ ok: false, reason: 'ledger' })
    expect(get(TOTAL)).toBe(0)
    expect(get(AGENT_DAY)).toBe(0)
  })

  it('Redis down → no reservation at all', async () => {
    fake.up = false
    const r = await reserveSocialSpendDetailed(1, 'agent', NOW)
    expect(r.ok).toBe(false)
  })

  it('the month budget still applies to agent reservations', async () => {
    fake.store.set(TOTAL, 199.8 * MICRO)
    expect(await reserveSocialSpendDetailed(0.5, 'agent', NOW)).toEqual({
      ok: false,
      reason: 'budget',
    })
    expect(get(TOTAL)).toBe(199.8 * MICRO)
  })

  it('reserveSocialSpend (legacy shape) returns null on an agent denial', async () => {
    fake.store.set(AGENT_DAY, 5 * MICRO)
    expect(await reserveSocialSpend(0.1, 'agent', NOW)).toBeNull()
  })
})

describe('settleSocialSpend — agent', () => {
  it('moves the agent day by the delta exactly once', async () => {
    const r = await reserveSocialSpendDetailed(1, 'agent', NOW)
    if (!r.ok) throw new Error('reserve failed')
    await settleSocialSpend(r.reservation, 0.25)
    await settleSocialSpend(r.reservation, 0.25) // 두 번째는 무시
    expect(get(TOTAL)).toBe(0.25 * MICRO)
    expect(get(AGENT_DAY)).toBe(0.25 * MICRO)
    expect(get(AGENT_MONTH)).toBe(0.25 * MICRO)
    expect(get(DAY)).toBe(0.25 * MICRO)
  })

  it('a non-agent settle never touches the agent day key', async () => {
    const r = await reserveSocialSpendDetailed(1, 'draft', NOW)
    if (!r.ok) throw new Error('reserve failed')
    await settleSocialSpend(r.reservation, 0.5)
    expect(get(AGENT_DAY)).toBe(0)
    expect(fake.incrLog.some((x) => x.key === AGENT_DAY)).toBe(false)
  })
})

describe('getSocialBudget().agent', () => {
  it('reports today/month and allowed', async () => {
    fake.store.set(AGENT_DAY, 1.25 * MICRO)
    fake.store.set(AGENT_MONTH, 7 * MICRO)
    fake.store.set(TOTAL, 20 * MICRO)
    const b = await getSocialBudget(NOW)
    expect(b.agent).toEqual({
      todayUsd: 1.25,
      dailyCapUsd: 5,
      monthUsd: 7,
      monthlyCapUsd: 50,
      allowed: true,
      reason: 'ok',
    })
    expect(b.byKind.agent).toBe(7)
  })

  it('daily_cap / monthly_cap / mode_off / cap_zero reasons', async () => {
    fake.store.set(AGENT_DAY, 5 * MICRO)
    expect((await getSocialBudget(NOW)).agent).toMatchObject({
      allowed: false,
      reason: 'daily_cap',
    })
    fake.store.set(AGENT_DAY, 0)
    fake.store.set(AGENT_MONTH, 50 * MICRO)
    expect((await getSocialBudget(NOW)).agent.reason).toBe('monthly_cap')
    fake.store.set(AGENT_MONTH, 0)
    process.env.SOCIAL_AGENT_MONTHLY_USD = '0'
    expect((await getSocialBudget(NOW)).agent.reason).toBe('cap_zero')
    delete process.env.SOCIAL_AGENT_MONTHLY_USD
    process.env.SOCIAL_LLM = 'off'
    expect((await getSocialBudget(NOW)).agent).toMatchObject({
      allowed: false,
      reason: 'mode_off',
      dailyCapUsd: 0,
    })
  })
})
