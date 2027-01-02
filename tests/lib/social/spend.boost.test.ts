/**
 * 소셜 지출 확대(2026-12) — kind 별 월 상한(sub-cap)과 부스트 조절기(getSocialBoost).
 * redis-cache 는 인메모리 가짜. 합성 장부 값만 쓴다.
 *
 * - 모든 kind 가 월 상한을 갖고, 넘는 예약은 'kind_cap' 으로 거절 + 합계·kind 롤백.
 * - SOCIAL_KIND_CAP_*_USD 는 낮출 수만 있다.
 * - 조절기: stage 0(부스트)/1(보통)/2(절약), SOCIAL_BOOST=off|on, 목표 clamp ≤ 160,
 *   "오늘" 조건: 에이전트 ≤ 0.5×pace, 오늘 합계 + 실행 최악 예약($6) ≤ 2×pace — 보통 부스트
 *   하루의 초안 실행 5번은 이 선 아래(크론 자신의 지출로는 꺼지지 않는다).
 * - 기본 상한 합계가 lean 선과 맞물린다: 조절기 목표 < lean(85%).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const fake = vi.hoisted(() => ({
  up: true,
  store: new Map<string, number>(),
  nx: new Set<string>(),
}))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheIncrBy: vi.fn(async (key: string, delta: number) => {
    if (!fake.up) return null
    const v = (fake.store.get(key) ?? 0) + Math.round(delta)
    fake.store.set(key, v)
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
  SOCIAL_BUDGET_CAP_USD,
  SOCIAL_KIND_CAP_DEFAULTS_USD,
  SOCIAL_SPEND_KINDS,
  BOOST_RUN_RESERVATION_USD,
  evaluateSocialBoost,
  getSocialBoost,
  getSocialBudget,
  reserveSocialSpendDetailed,
  resetSocialSpendStateForTests,
  socialBoostSetting,
  socialBoostTargetUsd,
  socialKindCapUsd,
  socialKindHeadroom,
  socialKindHeadrooms,
  SOCIAL_KIND_LOW_FLOOR,
  type SocialBudget,
  type SocialSpendKind,
} from '@/lib/social/spend'

const MICRO = 1e6
const M = 'social:spend:2026-12'
const dayKey = (d: string) => `social:spend:day:${d}`
const at = (iso: string) => new Date(iso)
// 2026-12 은 31일 — pace = 200/31 ≈ 6.45
const PACE = 200 / 31

const originalEnv = process.env

beforeEach(() => {
  fake.up = true
  fake.store.clear()
  fake.nx.clear()
  resetSocialSpendStateForTests()
  process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  for (const k of Object.keys(process.env)) {
    if (k.startsWith('SOCIAL_')) delete process.env[k]
  }
})

afterEach(() => {
  process.env = originalEnv
})

/** 월 합계·오늘·kind·에이전트 오늘을 장부에 심는다 (USD). */
function seed(opts: {
  day: string
  monthUsd?: number
  todayUsd?: number
  kinds?: Partial<Record<SocialSpendKind, number>>
  agentTodayUsd?: number
}) {
  fake.store.set(`${M}:total`, Math.round((opts.monthUsd ?? 0) * MICRO))
  fake.store.set(dayKey(opts.day), Math.round((opts.todayUsd ?? 0) * MICRO))
  for (const [k, v] of Object.entries(opts.kinds ?? {})) {
    fake.store.set(`${M}:${k}`, Math.round((v ?? 0) * MICRO))
  }
  if (opts.agentTodayUsd !== undefined) {
    fake.store.set(`${dayKey(opts.day)}:agent`, Math.round(opts.agentTodayUsd * MICRO))
  }
}

describe('per-kind monthly sub-caps', () => {
  it('every kind has a cap; defaults draft 115 · judge 45 · safety 15 · visual 12 · look 15 · reply 30 · learn 5 · agent 50', () => {
    expect(SOCIAL_KIND_CAP_DEFAULTS_USD).toEqual({
      draft: 115,
      judge: 45,
      safety: 15,
      visual: 12,
      look: 15,
      reply: 30,
      learn: 5,
    })
    for (const k of SOCIAL_SPEND_KINDS) expect(socialKindCapUsd(k)).toBeGreaterThan(0)
    expect(socialKindCapUsd('agent')).toBe(50)
    // 합이 월 예산 $200 을 크게 넘지 않는다 — 한 종류가 예산을 혼자 먹지 못한다.
    // (안전 검사 $15 와 만화 그림 보기 $15 를 더해 237. 월 $200 상한은 합계 장부가 따로 지킨다 — 아래 테스트.)
    const nonAgent = Object.values(SOCIAL_KIND_CAP_DEFAULTS_USD).reduce((a, b) => a + b, 0)
    expect(nonAgent).toBe(237)
    // 안전 검사 상한을 올려도 월 예산은 그대로 $200.
    expect(SOCIAL_BUDGET_CAP_USD).toBe(200)
  })

  it('safety cap: default $15; the env can lower it but never raise it past $15', () => {
    expect(socialKindCapUsd('safety')).toBe(15)
    process.env.SOCIAL_KIND_CAP_SAFETY_USD = '20'
    expect(socialKindCapUsd('safety')).toBe(15)
    process.env.SOCIAL_KIND_CAP_SAFETY_USD = '10'
    expect(socialKindCapUsd('safety')).toBe(10)
    process.env.SOCIAL_KIND_CAP_SAFETY_USD = '0'
    expect(socialKindCapUsd('safety')).toBe(0)
  })

  it('env can only lower a cap (higher values clamp to the default; junk = default)', () => {
    process.env.SOCIAL_KIND_CAP_DRAFT_USD = '60'
    process.env.SOCIAL_KIND_CAP_JUDGE_USD = '999'
    process.env.SOCIAL_KIND_CAP_REPLY_USD = 'abc'
    process.env.SOCIAL_KIND_CAP_LEARN_USD = '-4'
    expect(socialKindCapUsd('draft')).toBe(60)
    expect(socialKindCapUsd('judge')).toBe(45)
    expect(socialKindCapUsd('reply')).toBe(30)
    expect(socialKindCapUsd('learn')).toBe(0)
  })

  it.each(['draft', 'judge', 'safety', 'visual', 'look', 'reply', 'learn'] as const)(
    '%s: a reservation over the kind cap is denied (kind_cap) and total + kind roll back',
    async (kind) => {
      const day = '2026-12-20'
      const cap = SOCIAL_KIND_CAP_DEFAULTS_USD[kind]
      seed({ day, monthUsd: 100, todayUsd: 1, kinds: { [kind]: cap - 0.05 } })
      const before = new Map(fake.store)
      const r = await reserveSocialSpendDetailed(0.2, kind, at(`${day}T09:00:00Z`))
      expect(r).toEqual({ ok: false, reason: 'kind_cap' })
      expect(fake.store.get(`${M}:total`)).toBe(before.get(`${M}:total`))
      expect(fake.store.get(`${M}:${kind}`)).toBe(before.get(`${M}:${kind}`))
      expect(fake.store.get(dayKey(day))).toBe(before.get(dayKey(day)))
      // 상한 안이면 통과 — 합계·kind·일 합계에 더한다.
      const ok = await reserveSocialSpendDetailed(0.04, kind, at(`${day}T09:00:00Z`))
      expect(ok.ok).toBe(true)
      expect(fake.store.get(`${M}:${kind}`)).toBe(Math.round((cap - 0.05 + 0.04) * MICRO))
    }
  )

  it('a lowered env cap applies at once (reply 5 with $4.95 spent ⇒ deny a $0.10 reply)', async () => {
    process.env.SOCIAL_KIND_CAP_REPLY_USD = '5'
    const day = '2026-12-20'
    seed({ day, monthUsd: 40, kinds: { reply: 4.95 } })
    const r = await reserveSocialSpendDetailed(0.1, 'reply', at(`${day}T09:00:00Z`))
    expect(r).toEqual({ ok: false, reason: 'kind_cap' })
  })

  it('the monthly budget still applies first (budget beats kind_cap)', async () => {
    const day = '2026-12-20'
    seed({ day, monthUsd: 199.99, kinds: { draft: 114.99 } })
    const r = await reserveSocialSpendDetailed(0.5, 'draft', at(`${day}T09:00:00Z`))
    expect(r.ok).toBe(false)
  })

  it('Redis write failure on the kind counter fails closed and rolls the total back', async () => {
    const day = '2026-12-20'
    seed({ day, monthUsd: 10 })
    const redis = await import('@/lib/cache/redis-cache')
    const incr = vi.mocked(redis.cacheIncrBy)
    let call = 0
    incr.mockImplementation(async (key: string, delta: number) => {
      call += 1
      if (call === 2) return null // kind counter
      const v = (fake.store.get(key) ?? 0) + Math.round(delta)
      fake.store.set(key, v)
      return v
    })
    const r = await reserveSocialSpendDetailed(0.3, 'judge', at(`${day}T09:00:00Z`))
    expect(r).toEqual({ ok: false, reason: 'ledger' })
    expect(fake.store.get(`${M}:total`)).toBe(10 * MICRO)
    incr.mockImplementation(async (key: string, delta: number) => {
      if (!fake.up) return null
      const v = (fake.store.get(key) ?? 0) + Math.round(delta)
      fake.store.set(key, v)
      return v
    })
  })

  it('getSocialBudget reports the caps for the admin page', async () => {
    const b = await getSocialBudget(at('2026-12-20T09:00:00Z'))
    expect(b.kindCaps).toEqual({
      draft: 115,
      judge: 45,
      safety: 15,
      visual: 12,
      look: 15,
      reply: 30,
      learn: 5,
      agent: 50,
    })
  })
})

describe('boost governor — settings', () => {
  it('SOCIAL_BOOST: auto by default, off|false|0, on|true|1, junk = auto', () => {
    expect(socialBoostSetting()).toBe('auto')
    for (const v of ['off', 'FALSE', '0']) {
      process.env.SOCIAL_BOOST = v
      expect(socialBoostSetting()).toBe('off')
    }
    for (const v of ['on', 'True', '1']) {
      process.env.SOCIAL_BOOST = v
      expect(socialBoostSetting()).toBe('on')
    }
    process.env.SOCIAL_BOOST = 'max'
    expect(socialBoostSetting()).toBe('auto')
  })

  it('target: default 155, clamped to <= 160 and <= 80% of the budget (stays under lean at 85%)', () => {
    expect(socialBoostTargetUsd(200)).toBe(155)
    process.env.SOCIAL_BOOST_TARGET_USD = '190'
    expect(socialBoostTargetUsd(200)).toBe(160)
    process.env.SOCIAL_BOOST_TARGET_USD = '120'
    expect(socialBoostTargetUsd(200)).toBe(120)
    delete process.env.SOCIAL_BOOST_TARGET_USD
    // 예산을 120 으로 낮추면 목표도 96 (= 0.8 × 120) 아래로.
    expect(socialBoostTargetUsd(120)).toBe(96)
    for (const budget of [200, 150, 100]) {
      expect(socialBoostTargetUsd(budget)).toBeLessThan(0.85 * budget)
    }
  })
})

describe('boost governor — stages at a pinned now', () => {
  it('day 1, nothing spent ⇒ boost (stage 0)', async () => {
    const g = await getSocialBoost(at('2026-12-01T08:35:00Z'))
    expect(g).toMatchObject({ boost: true, stage: 0, reason: 'boost', setting: 'auto' })
    expect(g.lineUsd).toBeCloseTo(3, 6)
  })

  it('mid-month on the line ⇒ boost; just over the line ⇒ standard (stage 1, over_line)', async () => {
    // 12/16: line = 155 × 15/31 + 3 = 78.0
    const line = (155 * 15) / 31 + 3
    seed({ day: '2026-12-16', monthUsd: line - 0.01 })
    let g = await getSocialBoost(at('2026-12-16T08:35:00Z'))
    expect(g.boost).toBe(true)
    expect(g.lineUsd).toBeCloseTo(line, 6)

    seed({ day: '2026-12-16', monthUsd: line + 0.5 })
    g = await getSocialBoost(at('2026-12-16T08:35:00Z'))
    expect(g).toMatchObject({ boost: false, stage: 1, reason: 'over_line' })
  })

  it('the line uses spend before today: today’s own drafts spend never flips the day', async () => {
    // 4 번째 초안 실행(10:05) 쯤 오늘 $3.7 — 월 합계에 포함돼도 판정은 "오늘 전까지" 로.
    const line = (155 * 15) / 31 + 3
    seed({ day: '2026-12-16', monthUsd: line - 0.2 + 3.7, todayUsd: 3.7 })
    const g = await getSocialBoost(at('2026-12-16T10:05:00Z'))
    expect(g.boost).toBe(true)
    expect(g.monthBeforeTodayUsd).toBeCloseTo(line - 0.2, 6)
    expect(g.todayUsd).toBeCloseTo(3.7, 6)
  })

  it('busy day: admin agent above 0.5 × pace today, or today + one run of reservations ($6) above 2 × pace ⇒ standard', async () => {
    expect(BOOST_RUN_RESERVATION_USD).toBe(6)
    seed({ day: '2026-12-16', monthUsd: 50, todayUsd: 4, agentTodayUsd: 0.5 * PACE + 0.1 })
    let g = await getSocialBoost(at('2026-12-16T09:05:00Z'))
    expect(g).toMatchObject({ boost: false, stage: 1, reason: 'busy_today' })

    // $200 · 31일: 2 × 6.45 − 6 = $6.90
    seed({ day: '2026-12-16', monthUsd: 60, todayUsd: 2 * PACE - 6 + 0.1, agentTodayUsd: 0 })
    g = await getSocialBoost(at('2026-12-16T10:35:00Z'))
    expect(g).toMatchObject({ boost: false, reason: 'busy_today' })

    // 보통 부스트 하루: 마지막 초안 실행(10:35) 직전 ~$3.7 (2x 생각이면 ~$6.0) — 크론 자신의
    // 지출로는 꺼지지 않는다.
    for (const todayUsd of [3.7, 6.0]) {
      seed({ day: '2026-12-16', monthUsd: 50 + todayUsd, todayUsd, agentTodayUsd: 0.2 })
      g = await getSocialBoost(at('2026-12-16T10:35:00Z'))
      expect(g.boost, `today $${todayUsd}`).toBe(true)
    }
  })

  it('stage 2: month before today above 0.825 × budget × elapsed ($165 line) ⇒ fewer candidates', async () => {
    // 12/21: stage-2 선 = 165 × 20/31 = 106.45
    const s2 = (165 * 20) / 31
    seed({ day: '2026-12-21', monthUsd: s2 + 0.5 })
    const g = await getSocialBoost(at('2026-12-21T08:35:00Z'))
    expect(g).toMatchObject({ boost: false, stage: 2, reason: 'over_stage2_line' })
    expect(g.stage2LineUsd).toBeCloseTo(s2, 6)
  })

  it('SOCIAL_BOOST=off ⇒ never boost; SOCIAL_BOOST=on ⇒ boost even over the line, but not in stage 2', async () => {
    process.env.SOCIAL_BOOST = 'off'
    let g = await getSocialBoost(at('2026-12-01T08:35:00Z'))
    expect(g).toMatchObject({ boost: false, stage: 1, reason: 'setting_off' })

    process.env.SOCIAL_BOOST = 'on'
    // 12/16: line 78.0 < 79.0 < stage-2 line 79.84
    seed({ day: '2026-12-16', monthUsd: 79 })
    g = await getSocialBoost(at('2026-12-16T08:35:00Z'))
    expect(g).toMatchObject({ boost: true, stage: 0, reason: 'forced_on' })

    seed({ day: '2026-12-16', monthUsd: (165 * 15) / 31 + 1 })
    g = await getSocialBoost(at('2026-12-16T08:35:00Z'))
    expect(g).toMatchObject({ boost: false, stage: 2 })
  })

  it('lean and off modes never boost (lean at 85% month or 2 × pace today; SOCIAL_LLM=off)', async () => {
    seed({ day: '2026-12-28', monthUsd: 171 })
    let g = await getSocialBoost(at('2026-12-28T08:35:00Z'))
    expect(g).toMatchObject({ boost: false, reason: 'mode_lean' })

    resetSocialSpendStateForTests()
    seed({ day: '2026-12-10', monthUsd: 40, todayUsd: 2 * PACE + 0.1 })
    g = await getSocialBoost(at('2026-12-10T12:00:00Z'))
    expect(g).toMatchObject({ boost: false, reason: 'mode_lean' })

    process.env.SOCIAL_LLM = 'off'
    g = await getSocialBoost(at('2026-12-10T12:00:00Z'))
    expect(g).toMatchObject({ boost: false, reason: 'mode_off' })
  })

  it('evaluateSocialBoost is pure over a budget snapshot (no ledger reads)', () => {
    const budget: SocialBudget = {
      month: '2026-12',
      spentUsd: 10,
      budgetUsd: 200,
      mode: 'full',
      todaySpentUsd: 2,
      paceUsd: PACE,
      byKind: { draft: 6, judge: 3, safety: 0, reply: 1, learn: 0, visual: 0, agent: 0 },
      ledger: 'redis',
      reason: 'ok',
      agent: {
        todayUsd: 0,
        dailyCapUsd: 5,
        monthUsd: 0,
        monthlyCapUsd: 50,
        allowed: true,
        reason: 'ok',
      },
    }
    const g = evaluateSocialBoost(budget, at('2026-12-05T08:35:00Z'))
    expect(g.boost).toBe(true)
    expect(g.monthBeforeTodayUsd).toBe(8)
  })
})

describe('kind headroom — the governor watches draft/judge/reply against their caps', () => {
  const snapshot = (
    byKind: Partial<Record<SocialSpendKind, number>>,
    spentUsd = 40
  ): SocialBudget => ({
    month: '2026-12',
    spentUsd,
    budgetUsd: 200,
    mode: 'full',
    todaySpentUsd: 0,
    paceUsd: PACE,
    byKind: { draft: 0, judge: 0, safety: 0, reply: 0, learn: 0, visual: 0, agent: 0, ...byKind },
    ledger: 'redis',
    reason: 'ok',
    agent: {
      todayUsd: 0,
      dailyCapUsd: 5,
      monthUsd: 0,
      monthlyCapUsd: 50,
      allowed: true,
      reason: 'ok',
    },
  })

  it('ok at or under cap × d/D; tight above it; low when what is left will not cover a 1-candidate month end', () => {
    const now = at('2026-12-16T08:35:00Z') // d = 16, D = 31, 16 days left including today
    const pace = (115 * 16) / 31 // ≈ 59.35
    expect(socialKindHeadroom('draft', pace - 0.01, 115, now)).toBe('ok')
    expect(socialKindHeadroom('draft', pace + 0.5, 115, now)).toBe('tight')
    // draft 바닥 = 남은 날 16 × $1.8 = $28.8 → 남은 상한이 그보다 적으면 low.
    expect(SOCIAL_KIND_LOW_FLOOR.draft.perDayUsd).toBe(1.8)
    expect(socialKindHeadroom('draft', 115 - 28.7, 115, now)).toBe('low')
    expect(socialKindHeadroom('draft', 115 - 28.9, 115, now)).toBe('tight')
    // judge 바닥 = $2 (하루치 심사), reply 바닥 = $1.
    expect(socialKindHeadroom('judge', 43.1, 45, now)).toBe('low')
    expect(socialKindHeadroom('reply', 29.5, 30, now)).toBe('low')
    expect(socialKindHeadroom('reply', 1, 30, now)).toBe('ok')
    expect(socialKindHeadrooms(snapshot({ draft: 10, judge: 44, reply: 0 }), now)).toEqual({
      draft: 'ok',
      judge: 'low',
      reply: 'ok',
    })
  })

  it('draft or judge above its pace ⇒ standard (kind_pace) even when the month total is under the line', () => {
    const now = at('2026-12-16T08:35:00Z')
    let g = evaluateSocialBoost(snapshot({ draft: 61, judge: 10 }, 71), now)
    expect(g).toMatchObject({ boost: false, stage: 1, reason: 'kind_pace' })
    expect(g.kindHeadroom).toEqual({ draft: 'tight', judge: 'ok', reply: 'ok' })
    g = evaluateSocialBoost(snapshot({ draft: 30, judge: 24 }, 54), now)
    expect(g.reason).toBe('kind_pace')
    // reply 만 페이스 위면 조절기는 그대로 부스트 (답글은 runReplies 가 그 kind 만 낮춘다).
    g = evaluateSocialBoost(snapshot({ draft: 30, judge: 10, reply: 20 }, 60), now)
    expect(g).toMatchObject({ boost: true, reason: 'boost' })
    expect(g.kindHeadroom.reply).toBe('tight')
  })

  it('SOCIAL_BOOST=on still respects kind pace; stage 2 and lean still win first', () => {
    const now = at('2026-12-16T08:35:00Z')
    process.env.SOCIAL_BOOST = 'on'
    expect(evaluateSocialBoost(snapshot({ draft: 61 }, 61), now).reason).toBe('kind_pace')
    expect(evaluateSocialBoost({ ...snapshot({ draft: 61 }, 61), mode: 'lean' }, now).reason).toBe(
      'mode_lean'
    )
  })

  it('getSocialBoost reads the per-kind ledger (heavy draft month ⇒ kind_pace, headroom reported)', async () => {
    seed({ day: '2026-12-20', monthUsd: 80, kinds: { draft: 75, judge: 5 } })
    const g = await getSocialBoost(at('2026-12-20T08:35:00Z'))
    // 12/20: draft pace = 115 × 20/31 ≈ 74.2 → 75 은 tight.
    expect(g).toMatchObject({ boost: false, reason: 'kind_pace' })
    expect(g.kindHeadroom.draft).toBe('tight')
  })
})
