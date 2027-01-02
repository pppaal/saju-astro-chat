/**
 * 소셜 Claude 예산 장부 (spend.ts) — redis-cache 는 인메모리 가짜로 대체.
 * 모드 표(각 행), 예산 env clamp, 예산을 넘는 예약 거절(+롤백), 동시 예약,
 * 정산(음수 delta 포함, 1회만), Redis 불가 → off (fail closed),
 * UTC 월/일 경계 키.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const fake = vi.hoisted(() => {
  const state = {
    up: true,
    incrFails: false,
    store: new Map<string, number>(),
    ttls: new Map<string, number>(),
    nx: new Set<string>(),
  }
  return state
})

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheIncrBy: vi.fn(async (key: string, delta: number, ttl: number) => {
    if (!fake.up || fake.incrFails) return null
    const v = (fake.store.get(key) ?? 0) + Math.round(delta)
    fake.store.set(key, v)
    fake.ttls.set(key, ttl)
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
  kindAllowedInMode,
  reserveSocialSpend,
  resetSocialSpendStateForTests,
  settleSocialSpend,
  socialBudgetUsd,
  socialLlmEnabled,
  socialMonthKey,
  type SocialSpendKind,
} from '@/lib/social/spend'

const DEC = new Date('2026-12-09T15:00:00Z') // 31일 달 → pace = 200/31
const PACE_MICRO = (200 * 1e6) / 31
const M = 'social:spend:2026-12'
const DAY = 'social:spend:day:2026-12-09'

const originalEnv = process.env

function setMicro(key: string, micro: number) {
  fake.store.set(key, micro)
}

beforeEach(() => {
  fake.up = true
  fake.incrFails = false
  fake.store.clear()
  fake.ttls.clear()
  fake.nx.clear()
  resetSocialSpendStateForTests()
  process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  delete process.env.SOCIAL_LLM
  delete process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD
})

afterEach(() => {
  process.env = originalEnv
})

describe('env parsing', () => {
  it('budget: default 200, clamp to [0, 200], non-numeric → default', () => {
    expect(socialBudgetUsd()).toBe(200)
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = '500'
    expect(socialBudgetUsd()).toBe(200)
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = 'abc'
    expect(socialBudgetUsd()).toBe(200)
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = '0'
    expect(socialBudgetUsd()).toBe(0)
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = ' 150.5 '
    expect(socialBudgetUsd()).toBe(150.5)
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = '-5'
    expect(socialBudgetUsd()).toBe(0)
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = ''
    expect(socialBudgetUsd()).toBe(200)
  })

  it('SOCIAL_LLM kill switch: off|false|0 (any case) → disabled; anything else → enabled', () => {
    expect(socialLlmEnabled()).toBe(true)
    for (const v of ['off', 'OFF', 'false', '0', ' off ']) {
      process.env.SOCIAL_LLM = v
      expect(socialLlmEnabled()).toBe(false)
    }
    for (const v of ['on', 'true', '1', '']) {
      process.env.SOCIAL_LLM = v
      expect(socialLlmEnabled()).toBe(true)
    }
  })
})

describe('kindAllowedInMode', () => {
  it('full → all; lean → draft + safety + reply + look + agent only; off → none', () => {
    const kinds: SocialSpendKind[] = [
      'draft',
      'judge',
      'safety',
      'reply',
      'learn',
      'visual',
      'look',
      'agent',
    ]
    expect(kinds.filter((k) => kindAllowedInMode('full', k))).toEqual(kinds)
    // lean 은 후보 1개·심사 없음 → 그 글의 안전 검사는 lean 에서도 돌아야 한다.
    expect(kinds.filter((k) => kindAllowedInMode('lean', k))).toEqual([
      'draft',
      'safety',
      'reply',
      // 만화는 봐야 나간다 → lean 에서도 본다.
      'look',
      'agent',
    ])
    expect(kinds.filter((k) => kindAllowedInMode('off', k))).toEqual([])
  })
})

describe('getSocialBudget — mode table (in order)', () => {
  it('full when nothing is spent; pace = budget / days in month; ledger redis', async () => {
    const b = await getSocialBudget(DEC)
    expect(b).toMatchObject({
      month: '2026-12',
      mode: 'full',
      reason: 'ok',
      ledger: 'redis',
      budgetUsd: 200,
      spentUsd: 0,
      todaySpentUsd: 0,
    })
    expect(b.paceUsd).toBeCloseTo(200 / 31, 9)
    expect(Object.keys(b.byKind).sort()).toEqual([
      'agent',
      'draft',
      'judge',
      'learn',
      'look',
      'reply',
      'safety',
      'visual',
    ])
  })

  it('reports spent / today / byKind in USD from the micro ledger', async () => {
    setMicro(`${M}:total`, 12_345_678)
    setMicro(DAY, 1_500_000)
    setMicro(`${M}:draft`, 10_000_000)
    setMicro(`${M}:reply`, 2_345_678)
    const b = await getSocialBudget(DEC)
    expect(b.spentUsd).toBeCloseTo(12.345678, 9)
    expect(b.todaySpentUsd).toBeCloseTo(1.5, 9)
    expect(b.byKind.draft).toBeCloseTo(10, 9)
    expect(b.byKind.reply).toBeCloseTo(2.345678, 9)
    expect(b.byKind.judge).toBe(0)
  })

  it('row 1: SOCIAL_LLM=off → off (kill_switch)', async () => {
    process.env.SOCIAL_LLM = 'off'
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'off', reason: 'kill_switch' })
  })

  it('row 1: budget 0 → off', async () => {
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = '0'
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'off', reason: 'budget_zero' })
  })

  it('row 1: no API key → off', async () => {
    delete process.env.ANTHROPIC_API_KEY
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'off', reason: 'no_api_key' })
  })

  it('row 2: month spent ≥ 100% → off', async () => {
    setMicro(`${M}:total`, 200_000_000)
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'off', reason: 'month_100pct' })
  })

  it('row 2: today ≥ 3 × pace → off', async () => {
    setMicro(`${M}:total`, Math.ceil(3 * PACE_MICRO))
    setMicro(DAY, Math.ceil(3 * PACE_MICRO))
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'off', reason: 'day_3x_pace' })
  })

  it('row 3: Redis ledger unavailable → off (fail closed)', async () => {
    fake.up = false
    expect(await getSocialBudget(DEC)).toMatchObject({
      mode: 'off',
      ledger: 'unavailable',
      reason: 'redis_unavailable',
      spentUsd: 0,
    })
  })

  it('row 4: month ≥ 85% → lean', async () => {
    setMicro(`${M}:total`, 170_000_000)
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'lean', reason: 'month_85pct' })
    setMicro(`${M}:total`, 169_999_999)
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'full' })
  })

  it('row 4: today ≥ 2 × pace → lean', async () => {
    setMicro(`${M}:total`, Math.ceil(2 * PACE_MICRO))
    setMicro(DAY, Math.ceil(2 * PACE_MICRO))
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'lean', reason: 'day_2x_pace' })
  })

  it('kill switch wins over every other row', async () => {
    process.env.SOCIAL_LLM = '0'
    fake.up = false
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'off', reason: 'kill_switch' })
  })

  it('pace follows the month length (February 2027 = 28 days)', async () => {
    const b = await getSocialBudget(new Date('2027-02-10T00:00:00Z'))
    expect(b.paceUsd).toBeCloseTo(200 / 28, 9)
  })
})

describe('reserveSocialSpend', () => {
  it('adds the estimate (micro-USD, ceil) to total, kind and UTC day with TTLs', async () => {
    const r = await reserveSocialSpend(0.13, 'draft', DEC)
    expect(r).toMatchObject({
      kind: 'draft',
      estimateUsd: 0.13,
      month: '2026-12',
      day: '2026-12-09',
      ledger: 'redis',
    })
    expect(typeof r?.id).toBe('string')
    expect(fake.store.get(`${M}:total`)).toBe(130_000)
    expect(fake.store.get(`${M}:draft`)).toBe(130_000)
    expect(fake.store.get(DAY)).toBe(130_000)
    expect(fake.ttls.get(`${M}:total`)).toBe(40 * 86400)
    expect(fake.ttls.get(`${M}:draft`)).toBe(40 * 86400)
    expect(fake.ttls.get(DAY)).toBe(3 * 86400)
  })

  it('denied when spent + estimate would cross the budget; the increment is rolled back', async () => {
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = '170'
    setMicro(`${M}:total`, 169_000_000) // 99.4% of 170 ⇒ lean, draft still allowed
    // 169 + 0.99 = 169.99 ≤ 170 → granted
    const ok = await reserveSocialSpend(0.99, 'draft', DEC)
    expect(ok).not.toBeNull()
    expect(fake.store.get(`${M}:total`)).toBe(169_990_000)
    const denied = await reserveSocialSpend(0.02, 'draft', DEC)
    expect(denied).toBeNull()
    expect(fake.store.get(`${M}:total`)).toBe(169_990_000) // rolled back
    expect(fake.store.get(`${M}:draft`)).toBe(990_000) // kind/day never touched by the denied one
  })

  it('exactly reaching the budget is allowed; one micro-dollar over is not', async () => {
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = '1'
    setMicro(`${M}:total`, 0)
    // pace = 1/31 → 3×pace ≈ 0.0968; today 0 → full
    expect(await reserveSocialSpend(1, 'draft', DEC)).not.toBeNull()
    expect(fake.store.get(`${M}:total`)).toBe(1_000_000)
    // now month ≥ 100% → off
    expect(await reserveSocialSpend(0.000001, 'draft', DEC)).toBeNull()
  })

  it('mode gates kinds: lean denies judge/visual/learn, allows draft/safety/reply', async () => {
    setMicro(`${M}:total`, 180_000_000) // 90% → lean
    for (const k of ['judge', 'visual', 'learn'] as const) {
      expect(await reserveSocialSpend(0.01, k, DEC)).toBeNull()
    }
    expect(await reserveSocialSpend(0.01, 'draft', DEC)).not.toBeNull()
    expect(await reserveSocialSpend(0.01, 'safety', DEC)).not.toBeNull()
    expect(await reserveSocialSpend(0.01, 'reply', DEC)).not.toBeNull()
  })

  it('off denies everything without touching the ledger', async () => {
    process.env.SOCIAL_LLM = 'off'
    expect(await reserveSocialSpend(0.01, 'draft', DEC)).toBeNull()
    expect(fake.store.size).toBe(0)
  })

  it('invalid estimate is denied (fail closed)', async () => {
    expect(await reserveSocialSpend(Number.NaN, 'draft', DEC)).toBeNull()
    expect(await reserveSocialSpend(-1, 'draft', DEC)).toBeNull()
    expect(fake.store.size).toBe(0)
  })

  it('concurrent reservations never push the recorded total above the budget', async () => {
    process.env.SOCIAL_LLM_MONTHLY_BUDGET_USD = '10'
    const results = await Promise.all(
      Array.from({ length: 40 }, () => reserveSocialSpend(1, 'draft', DEC))
    )
    const granted = results.filter(Boolean).length
    expect(granted).toBeGreaterThan(0)
    expect(granted).toBeLessThanOrEqual(10)
    expect(fake.store.get(`${M}:total`)!).toBeLessThanOrEqual(10_000_000)
    expect(fake.store.get(`${M}:total`)).toBe(granted * 1_000_000)
  })

  it('UTC month/day boundary: 2026-12-31T23:59Z vs 2027-01-01T00:00Z', async () => {
    const before = new Date('2026-12-31T23:59:00Z')
    const after = new Date('2027-01-01T00:00:00Z')
    expect(socialMonthKey(before)).toBe('2026-12')
    expect(socialMonthKey(after)).toBe('2027-01')
    const r1 = await reserveSocialSpend(0.5, 'reply', before)
    const r2 = await reserveSocialSpend(0.25, 'reply', after)
    expect(r1).toMatchObject({ month: '2026-12', day: '2026-12-31' })
    expect(r2).toMatchObject({ month: '2027-01', day: '2027-01-01' })
    expect(fake.store.get('social:spend:2026-12:total')).toBe(500_000)
    expect(fake.store.get('social:spend:day:2026-12-31')).toBe(500_000)
    expect(fake.store.get('social:spend:2027-01:total')).toBe(250_000)
    expect(fake.store.get('social:spend:2027-01:reply')).toBe(250_000)
    expect(fake.store.get('social:spend:day:2027-01-01')).toBe(250_000)
    // 새 달은 0 에서 시작 — 12월 지출이 1월 모드에 영향 없음
    expect((await getSocialBudget(after)).spentUsd).toBeCloseTo(0.25, 9)
  })
})

describe('settleSocialSpend', () => {
  it('applies a negative delta (actual < estimate) to total, kind and day', async () => {
    const r = (await reserveSocialSpend(0.13, 'draft', DEC))!
    await settleSocialSpend(r, 0.042)
    expect(fake.store.get(`${M}:total`)).toBe(42_000)
    expect(fake.store.get(`${M}:draft`)).toBe(42_000)
    expect(fake.store.get(DAY)).toBe(42_000)
  })

  it('applies a positive delta (actual > estimate)', async () => {
    const r = (await reserveSocialSpend(0.01, 'judge', DEC))!
    await settleSocialSpend(r, 0.0125)
    expect(fake.store.get(`${M}:total`)).toBe(12_500)
    expect(fake.store.get(`${M}:judge`)).toBe(12_500)
  })

  it('actual = estimate keeps the estimate (no ledger write besides the settled marker)', async () => {
    const r = (await reserveSocialSpend(0.2, 'learn', DEC))!
    await settleSocialSpend(r, 0.2)
    expect(fake.store.get(`${M}:total`)).toBe(200_000)
    expect(fake.nx.has(`social:spend:settled:${r.id}`)).toBe(true)
  })

  it('is idempotent per reservation id (same instance and across instances)', async () => {
    const r = (await reserveSocialSpend(0.1, 'draft', DEC))!
    await settleSocialSpend(r, 0.03)
    await settleSocialSpend(r, 0.03)
    expect(fake.store.get(`${M}:total`)).toBe(30_000)

    // 다른 인스턴스가 이미 정산한 예약: settled 마커가 있으면 장부를 건드리지 않는다.
    const r2 = (await reserveSocialSpend(0.1, 'draft', DEC))!
    fake.nx.add(`social:spend:settled:${r2.id}`)
    await settleSocialSpend(r2, 0)
    expect(fake.store.get(`${M}:total`)).toBe(130_000)
  })

  it('refund to zero (e.g. API 4xx) removes the whole estimate', async () => {
    const r = (await reserveSocialSpend(0.37, 'visual', DEC))!
    await settleSocialSpend(r, 0)
    expect(fake.store.get(`${M}:total`)).toBe(0)
    expect(fake.store.get(`${M}:visual`)).toBe(0)
    expect(fake.store.get(DAY)).toBe(0)
  })

  it('float noise does not create phantom micro-dollars (0.1 → 100000)', async () => {
    const r = (await reserveSocialSpend(0.1, 'reply', DEC))!
    expect(fake.store.get(`${M}:total`)).toBe(100_000)
    await settleSocialSpend(r, 0.1 + 0.2 - 0.2)
    expect(fake.store.get(`${M}:total`)).toBe(100_000)
  })
})

describe('Redis unavailable → fail closed (no instance memory ledger)', () => {
  it('fresh instance with Redis down: every kind is denied', async () => {
    fake.up = false
    for (const k of ['draft', 'reply', 'judge', 'safety', 'visual', 'learn'] as SocialSpendKind[]) {
      expect(await reserveSocialSpend(0.13, k, DEC)).toBeNull()
    }
    expect(await getSocialBudget(DEC)).toMatchObject({ mode: 'off', ledger: 'unavailable' })
  })

  it('review probe: $199.95 spent, Redis goes down, cold starts → nothing is granted; recovery sees the true total', async () => {
    setMicro(`${M}:total`, 199_950_000)
    expect(await reserveSocialSpend(0.13, 'draft', DEC)).toBeNull()
    fake.up = false
    let granted = 0
    for (let instance = 0; instance < 2; instance++) {
      resetSocialSpendStateForTests() // 콜드 스타트
      for (let i = 0; i < 40; i++) {
        if (await reserveSocialSpend(0.13, 'draft', DEC)) granted++
      }
    }
    expect(granted).toBe(0)
    fake.up = true
    resetSocialSpendStateForTests()
    expect(fake.store.get(`${M}:total`)).toBe(199_950_000)
    expect(await reserveSocialSpend(0.13, 'draft', DEC)).toBeNull()
  })

  it('read OK but INCRBY returns null → reservation denied, then off for the hold window', async () => {
    fake.incrFails = true
    expect(await reserveSocialSpend(0.2, 'reply', DEC)).toBeNull()
    fake.incrFails = false
    // 잠시 동안 Redis 를 다시 두드리지 않고 off 로 보고한다
    expect(await getSocialBudget(DEC)).toMatchObject({
      mode: 'off',
      ledger: 'unavailable',
      reason: 'redis_unavailable',
    })
    expect(await reserveSocialSpend(0.2, 'reply', DEC)).toBeNull()
    resetSocialSpendStateForTests()
    expect(await reserveSocialSpend(0.2, 'reply', DEC)).not.toBeNull()
  })
})
