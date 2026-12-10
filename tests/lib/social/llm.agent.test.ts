/**
 * callSocialAgentModel — 에이전트 모델 호출의 유일한 문 (src/lib/social/llm.ts).
 * 진짜 spend.ts + 진짜 callClaudeMessages, Redis 는 인메모리 가짜, fetch 는 mock.
 *
 * - 예약이 fetch 보다 먼저, 거절이면 fetch 0회
 * - Redis 불가 → fetch 0회
 * - 남은 시간 < 75초(에이전트 단계 창) → 'deadline', 예약 없음
 * - 라우트 마감에 끊긴 호출 → 'deadline'(이어서 진행 가능), 추정치는 장부에 유지
 * - 한 단계의 최악 예약액이 오늘 한도를 넘는 큰 대화 → conversation_too_large (fetch 0회)
 * - 정산: 성공·refusal → result.usd, ClaudeApiError → 0, 전송 오류 → 추정치 유지
 * - 추정: lastUsage 사용, 한글은 1자 = 1토큰
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const fake = vi.hoisted(() => ({
  up: true,
  store: new Map<string, number>(),
  nx: new Set<string>(),
  events: [] as string[],
}))

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheIncrBy: vi.fn(async (key: string, delta: number) => {
    if (!fake.up) return null
    const v = (fake.store.get(key) ?? 0) + Math.round(delta)
    fake.store.set(key, v)
    fake.events.push(`incr:${key}:${Math.round(delta)}`)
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

import { logger } from '@/lib/logger'
import {
  AGENT_MIN_STEP_WINDOW_MS,
  agentStepFit,
  callSocialAgentModel,
  estimateAgentTokens,
  estimateSocialAgentUsd,
  type SocialAgentModelRequest,
} from '@/lib/social/llm'
import { resetSocialSpendStateForTests } from '@/lib/social/spend'

const ORIGINAL_FETCH = global.fetch
const originalEnv = process.env
const MODEL = 'claude-opus-5-5'
const TOTAL = `social:spend:${new Date().toISOString().slice(0, 7)}:total`
const MICRO = 1_000_000

function ok(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function req(over: Partial<SocialAgentModelRequest> = {}): SocialAgentModelRequest {
  return {
    system: [
      { type: 'text', text: 'SYSTEM-SECRET', cache_control: { type: 'ephemeral', ttl: '1h' } },
    ],
    tools: [
      {
        name: 'get_status',
        description: 'd',
        input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
        strict: true,
      },
    ],
    messages: [{ role: 'user', content: [{ type: 'text', text: 'ADMIN-MESSAGE-TEXT' }] }],
    deadlineMs: Date.now() + 200_000,
    estimate: { requestText: 'x'.repeat(3000), newText: '', lastUsage: null },
    ...over,
  }
}

function installFetch(impl: () => Promise<Response>) {
  const fetchMock = vi.fn(async () => {
    fake.events.push('fetch')
    return impl()
  })
  global.fetch = fetchMock as unknown as typeof fetch
  return fetchMock
}

const totalMicro = () => fake.store.get(TOTAL) ?? 0

beforeEach(() => {
  fake.up = true
  fake.store.clear()
  fake.nx.clear()
  fake.events = []
  resetSocialSpendStateForTests()
  vi.clearAllMocks()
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
  global.fetch = ORIGINAL_FETCH
  process.env = originalEnv
})

describe('callSocialAgentModel', () => {
  it('reserves before fetch, then settles to the actual usd', async () => {
    installFetch(async () =>
      ok({
        model: MODEL,
        content: [
          { type: 'thinking', thinking: 't', signature: 'sig' },
          { type: 'text', text: '안녕하세요' },
        ],
        stop_reason: 'end_turn',
        usage: { input_tokens: 1000, output_tokens: 100 },
      })
    )
    const r = await callSocialAgentModel(req())
    expect(r.ok).toBe(true)
    const firstFetch = fake.events.indexOf('fetch')
    const firstIncr = fake.events.findIndex((e) => e.startsWith(`incr:${TOTAL}:`))
    expect(firstIncr).toBeGreaterThanOrEqual(0)
    expect(firstIncr).toBeLessThan(firstFetch)
    const usd = (1000 * 4 + 100 * 20) / 1e6
    if (!r.ok) throw new Error('unreachable')
    expect(Math.abs(r.usd - usd)).toBeLessThan(1e-9)
    expect(totalMicro()).toBe(Math.round(usd * MICRO))
    expect(r.content[0]).toEqual({ type: 'thinking', thinking: 't', signature: 'sig' })
  })

  it('a reservation denial never calls fetch (daily cap)', async () => {
    process.env.SOCIAL_AGENT_DAILY_USD = '0.01'
    const fetchMock = installFetch(async () => ok({}))
    const r = await callSocialAgentModel(req())
    expect(r).toMatchObject({ ok: false, reason: 'agent_daily_cap', usd: 0 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(totalMicro()).toBe(0)
  })

  it('Redis unavailable → no fetch', async () => {
    fake.up = false
    const fetchMock = installFetch(async () => ok({}))
    const r = await callSocialAgentModel(req())
    expect(r.ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('budget off (kill switch) → disabled, no fetch', async () => {
    process.env.SOCIAL_LLM = 'off'
    const fetchMock = installFetch(async () => ok({}))
    expect(await callSocialAgentModel(req())).toMatchObject({ ok: false, reason: 'disabled' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('less than the agent step window (75 s) left → deadline, no reservation, no fetch', async () => {
    expect(AGENT_MIN_STEP_WINDOW_MS).toBe(75_000)
    const fetchMock = installFetch(async () => ok({}))
    const r = await callSocialAgentModel(req({ deadlineMs: Date.now() + 74_000 }))
    expect(r).toMatchObject({ ok: false, reason: 'deadline', usd: 0 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(fake.events.filter((e) => e.startsWith('incr:'))).toEqual([])
  })

  it('a refusal is returned (ok) and settled at its usd', async () => {
    installFetch(async () =>
      ok({
        model: MODEL,
        content: [],
        stop_reason: 'refusal',
        usage: { input_tokens: 2000, output_tokens: 10 },
      })
    )
    const r = await callSocialAgentModel(req())
    expect(r).toMatchObject({ ok: true, stopReason: 'refusal' })
    expect(totalMicro()).toBe(Math.round(((2000 * 4 + 10 * 20) / 1e6) * MICRO))
  })

  it('ClaudeApiError settles to 0', async () => {
    installFetch(async () => ok({ error: { type: 'invalid_request_error' } }, 400))
    const r = await callSocialAgentModel(req())
    expect(r).toMatchObject({ ok: false, reason: 'error', usd: 0, detail: 'http_400' })
    expect(totalMicro()).toBe(0)
    const warn = vi.mocked(logger.warn).mock.calls.find((c) => c[0] === '[social/llm]')
    expect(warn?.[1]).toMatchObject({ kind: 'agent', apiError: 'invalid_request_error' })
  })

  it('a transport error keeps the estimate on the ledger', async () => {
    installFetch(async () => {
      throw new TypeError('fetch failed')
    })
    const estimate = estimateSocialAgentUsd(req().estimate)
    const r = await callSocialAgentModel(req())
    expect(r).toMatchObject({ ok: false, reason: 'error', detail: 'transport' })
    if (r.ok) throw new Error('unreachable')
    expect(r.usd).toBeCloseTo(estimate, 9)
    expect(totalMicro()).toBe(Math.ceil(Math.round(estimate * 1e12) / 1e6))
  })

  it('an abort at the route deadline → reason deadline (continue works), estimate kept', async () => {
    const deadlineMs = Date.now() + 80_000
    installFetch(async () => {
      // 마감 시각까지 기다렸다가 끊긴 것처럼
      vi.spyOn(Date, 'now').mockReturnValue(deadlineMs)
      throw new DOMException('The operation was aborted.', 'AbortError')
    })
    const estimate = estimateSocialAgentUsd(req().estimate)
    const r = await callSocialAgentModel(req({ deadlineMs }))
    vi.restoreAllMocks()
    expect(r).toMatchObject({ ok: false, reason: 'deadline', detail: 'aborted' })
    if (r.ok) throw new Error('unreachable')
    expect(r.usd).toBeCloseTo(estimate, 9)
    expect(totalMicro()).toBeGreaterThan(0)
  })

  it('a conversation too large for the daily cap → conversation_too_large, no fetch, no ledger', async () => {
    process.env.SOCIAL_AGENT_DAILY_USD = '2'
    const fetchMock = installFetch(async () => ok({}))
    const r = await callSocialAgentModel(
      req({
        estimate: {
          requestText: 'x'.repeat(3000),
          newText: '',
          lastUsage: { inputTotal: 95_000, output: 500 },
        },
      })
    )
    expect(r).toMatchObject({ ok: false, reason: 'conversation_too_large', usd: 0 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(totalMicro()).toBe(0)
  })

  it('no usage in the response → the estimate is kept', async () => {
    installFetch(async () =>
      ok({ model: MODEL, content: [{ type: 'text', text: 'x' }], stop_reason: 'end_turn' })
    )
    const estimate = estimateSocialAgentUsd(req().estimate)
    const r = await callSocialAgentModel(req())
    if (!r.ok) throw new Error('expected ok')
    expect(r.usd).toBeCloseTo(estimate, 9)
  })

  it('never logs prompt or message text', async () => {
    installFetch(async () =>
      ok({
        model: MODEL,
        content: [{ type: 'text', text: 'REPLY-TEXT' }],
        stop_reason: 'end_turn',
        usage: { input_tokens: 1, output_tokens: 1 },
      })
    )
    await callSocialAgentModel(req())
    const logged = JSON.stringify([
      vi.mocked(logger.info).mock.calls,
      vi.mocked(logger.warn).mock.calls,
      vi.mocked(logger.error).mock.calls,
    ])
    for (const s of ['SYSTEM-SECRET', 'ADMIN-MESSAGE-TEXT', 'REPLY-TEXT']) {
      expect(logged).not.toContain(s)
    }
  })
})

describe('estimateSocialAgentUsd', () => {
  it('counts Hangul at one token per char and ASCII at three chars per token', () => {
    expect(estimateAgentTokens('')).toBe(0)
    expect(estimateAgentTokens('abc')).toBe(1)
    expect(estimateAgentTokens('abcd')).toBe(2)
    expect(estimateAgentTokens('오늘 상태')).toBe(4 + 1)
  })

  it('uses lastUsage (previous input + previous output + new text) when present', () => {
    const withLast = estimateSocialAgentUsd({
      requestText: 'x'.repeat(300_000),
      newText: '가'.repeat(100),
      lastUsage: { inputTotal: 5000, output: 700 },
    })
    const sameTokensFromText = estimateSocialAgentUsd({
      requestText: 'x'.repeat((5000 + 700 + 100) * 3),
      newText: '',
      lastUsage: null,
    })
    expect(withLast).toBeCloseTo(sameTokensFromText, 9)
    // 요청 전체 텍스트(훨씬 큼)는 lastUsage 가 있으면 쓰지 않는다.
    expect(withLast).toBeLessThan(
      estimateSocialAgentUsd({ requestText: 'x'.repeat(300_000), newText: '', lastUsage: null })
    )
  })

  it('the estimate covers the worst-case output', () => {
    const tiny = estimateSocialAgentUsd({ requestText: '', newText: '', lastUsage: null })
    expect(tiny).toBeGreaterThan(0)
  })
})

describe('agentStepFit', () => {
  const fit = (estimateUsd: number, todayUsd: number, dailyCapUsd = 2, freshEstimateUsd = 0.6) =>
    agentStepFit({ estimateUsd, freshEstimateUsd, dailyCapUsd, todayUsd })

  it('fits the remaining cap → ok', () => {
    expect(fit(0.8, 0)).toBe('ok')
    expect(fit(0.8, 1.2)).toBe('ok')
  })

  it('a step bigger than the whole cap is the conversation, not today', () => {
    expect(fit(2.09, 0)).toBe('conversation_too_large')
  })

  it('over the remaining cap: a fresh conversation would fit → too large; else daily cap', () => {
    expect(fit(1.5, 1.0)).toBe('conversation_too_large')
    expect(fit(1.5, 1.6)).toBe('agent_daily_cap')
  })

  it('a cap smaller than any fresh conversation is the daily cap', () => {
    expect(fit(2.09, 0, 0.01)).toBe('agent_daily_cap')
  })
})
