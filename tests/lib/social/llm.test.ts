/**
 * callSocialClaude / callSocialClaudeJson — 소셜 Claude 호출의 유일한 문.
 * claude.ts(callClaude) 와 spend.ts(예산 장부)는 mock. 네트워크 없음.
 *
 * - lean 은 judge/visual/learn 을 막고, off 는 전부 막는다 (fetch 0회).
 * - 정산: refusal → 그 usd, API 4xx/5xx → 0, timeout/네트워크 → 추정치 유지.
 * - JSON 검증 실패 → invalid_json (비용은 기록됨).
 * - 로그에 프롬프트 텍스트가 남지 않는다.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  callClaude: vi.fn(),
  isClaudeAvailable: vi.fn(() => true),
  getSocialBudget: vi.fn(),
  reserveSocialSpend: vi.fn(),
  settleSocialSpend: vi.fn(async () => undefined),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('@/lib/llm/claude', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/llm/claude')>()
  return { ...actual, callClaude: mocks.callClaude, isClaudeAvailable: mocks.isClaudeAvailable }
})

vi.mock('@/lib/social/spend', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/social/spend')>()
  return {
    ...actual,
    getSocialBudget: mocks.getSocialBudget,
    reserveSocialSpend: mocks.reserveSocialSpend,
    settleSocialSpend: mocks.settleSocialSpend,
  }
})

vi.mock('@/lib/logger', () => ({ logger: mocks.logger }))

import { ClaudeApiError, ClaudeRefusalError } from '@/lib/llm/claude'
import {
  anthropicErrorSummary,
  callSocialClaude,
  callSocialClaudeJson,
  estimateSocialClaudeUsd,
  imageTokens,
  MIN_CALL_WINDOW_MS,
  SOCIAL_FEATURE,
} from '@/lib/social/llm'
import type { SocialBudgetMode, SocialSpendKind } from '@/lib/social/spend'

const SYSTEM = 'SYSTEM-PROMPT-SECRET-RULES'
const USER = 'USER-PROMPT-WITH-COMMENT-TEXT'
const ORIGINAL_FETCH = global.fetch
const originalEnv = process.env

function budget(mode: SocialBudgetMode, reason = 'ok') {
  return {
    month: '2026-12',
    spentUsd: 0,
    budgetUsd: 200,
    mode,
    todaySpentUsd: 0,
    paceUsd: 200 / 31,
    byKind: { draft: 0, judge: 0, reply: 0, learn: 0, visual: 0, agent: 0 },
    ledger: 'redis' as const,
    reason,
    agent: {
      todayUsd: 0,
      dailyCapUsd: mode === 'off' ? 0 : mode === 'lean' ? 2 : 5,
      monthUsd: 0,
      monthlyCapUsd: 50,
      allowed: mode !== 'off',
      reason: mode === 'off' ? ('mode_off' as const) : ('ok' as const),
    },
  }
}

const RESERVATION = {
  id: 'res-1',
  kind: 'draft' as SocialSpendKind,
  estimateUsd: 0.1,
  month: '2026-12',
  day: '2026-12-09',
  ledger: 'redis' as const,
}

function okResult(text: string, usd = 0.0421, extra: Record<string, unknown> = {}) {
  return {
    text,
    usd,
    model: 'claude-opus-5-5',
    stopReason: 'end_turn',
    inputTokens: 100,
    outputTokens: 50,
    ...extra,
  }
}

let fetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
  process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  delete process.env.SOCIAL_LLM
  mocks.isClaudeAvailable.mockReturnValue(true)
  mocks.getSocialBudget.mockResolvedValue(budget('full'))
  mocks.reserveSocialSpend.mockImplementation(
    async (estimateUsd: number, kind: SocialSpendKind) => ({
      ...RESERVATION,
      kind,
      estimateUsd,
    })
  )
  fetchSpy = vi.fn()
  global.fetch = fetchSpy as unknown as typeof fetch
})

afterEach(() => {
  process.env = originalEnv
  global.fetch = ORIGINAL_FETCH
})

describe('pictures', () => {
  const images = [1, 2].map((n) => ({
    mediaType: 'image/jpeg' as const,
    data: `PICTURE-${n}`,
    width: 810,
    height: 1012,
  }))

  it('a picture counts one token per 28 x 28 pixels, every started one', () => {
    expect(imageTokens({ width: 810, height: 1012 })).toBe(1073)
    expect(imageTokens({ width: 1080, height: 1350 })).toBe(1911)
    const plain = estimateSocialClaudeUsd('look', SYSTEM, USER)
    const seen = estimateSocialClaudeUsd('look', SYSTEM, USER, 'standard', images)
    const longer = estimateSocialClaudeUsd('look', SYSTEM, USER + 'x'.repeat(2 * 1073 * 3))
    expect(seen).toBeGreaterThan(plain)
    expect(seen).toBeCloseTo(longer, 4)
  })

  it('they are reserved, sent without their size, and never logged', async () => {
    mocks.getSocialBudget.mockResolvedValue(budget('full'))
    mocks.reserveSocialSpend.mockResolvedValue({ ...RESERVATION, kind: 'look' })
    mocks.callClaude.mockResolvedValue({
      text: '{}',
      usd: 0.1,
      model: 'm',
      inputTokens: 1,
      outputTokens: 1,
      stopReason: 'end_turn',
    })
    await callSocialClaude({ kind: 'look', systemPrompt: SYSTEM, userPrompt: USER, images })
    expect(mocks.reserveSocialSpend).toHaveBeenCalledWith(
      estimateSocialClaudeUsd('look', SYSTEM, USER, 'standard', images),
      'look'
    )
    expect(mocks.callClaude.mock.calls[0][0].images).toEqual(
      images.map(({ mediaType, data }) => ({ mediaType, data }))
    )
    const said = JSON.stringify(Object.values(mocks.logger).map((f) => f.mock.calls))
    expect(said).not.toContain('PICTURE')
  })

  it('without pictures the call has no such field', async () => {
    mocks.getSocialBudget.mockResolvedValue(budget('full'))
    mocks.reserveSocialSpend.mockResolvedValue(RESERVATION)
    mocks.callClaude.mockResolvedValue({ text: 'x', usd: 0, model: 'm', outputTokens: 1 })
    await callSocialClaude({ kind: 'draft', systemPrompt: SYSTEM, userPrompt: USER })
    expect('images' in mocks.callClaude.mock.calls[0][0]).toBe(false)
  })
})

describe('SOCIAL_FEATURE / estimate', () => {
  it('maps every kind to its policy feature', () => {
    expect(SOCIAL_FEATURE).toEqual({
      draft: 'social.draft',
      judge: 'social.judge',
      safety: 'social.safety',
      reply: 'social.reply',
      learn: 'social.learn',
      visual: 'social.visual',
      look: 'social.look',
      agent: 'social.agent',
    })
  })

  it('estimate = worst case: ceil(chars/3) tokens at the 1h cache-write rate + full max_tokens, plus one server-fallback attempt at the highest rate', () => {
    // 이 모델: 1h 캐시 쓰기 $8 · 출력 $20 / 최고 단가(fallback): 1h 캐시 쓰기 $10 · 출력 $25
    const sys = 'x'.repeat(3000)
    const user = 'y'.repeat(1001) // 4001 chars → 1334 tokens
    expect(estimateSocialClaudeUsd('draft', sys, user)).toBeCloseTo(
      (1334 * 8 + 6000 * 20 + (1334 * 10 + 6000 * 25)) / 1e6,
      12
    )
    expect(estimateSocialClaudeUsd('reply', '', '')).toBeCloseTo((4000 * 20 + 4000 * 25) / 1e6, 12)
    expect(estimateSocialClaudeUsd('learn', 'abc', '')).toBeCloseTo(
      (1 * 8 + 16000 * 20 + (1 * 10 + 16000 * 25)) / 1e6,
      12
    )
  })
})

describe('callSocialClaude — happy path', () => {
  it('reserves the estimate, calls with the policy caps, settles with the actual usd', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('{"hook":"x"}', 0.0421))
    const r = await callSocialClaude({ kind: 'draft', systemPrompt: SYSTEM, userPrompt: USER })

    expect(r).toEqual({
      ok: true,
      text: '{"hook":"x"}',
      usd: 0.0421,
      model: 'claude-opus-5-5',
      mode: 'full',
    })
    const estimate = estimateSocialClaudeUsd('draft', SYSTEM, USER)
    expect(mocks.reserveSocialSpend).toHaveBeenCalledWith(estimate, 'draft')
    expect(mocks.callClaude).toHaveBeenCalledTimes(1)
    expect(mocks.callClaude).toHaveBeenCalledWith({
      feature: 'social.draft',
      systemPrompt: SYSTEM,
      userPrompt: USER,
      maxTokens: 6000,
      timeoutMs: 120000,
      label: 'social-draft',
      // 과금됐을지 모르는 timeout 뒤엔 재시도하지 않는다 (장부는 시도 1건만 예약).
      retryOnTransportError: false,
    })
    expect(mocks.settleSocialSpend).toHaveBeenCalledTimes(1)
    expect(mocks.settleSocialSpend).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'res-1', kind: 'draft' }),
      0.0421
    )
  })

  it('custom label is passed through', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('ok'))
    await callSocialClaude({
      kind: 'reply',
      systemPrompt: 'S',
      userPrompt: 'U',
      label: 'social-reply-ig',
    })
    expect(mocks.callClaude.mock.calls[0][0]).toMatchObject({
      feature: 'social.reply',
      maxTokens: 4000,
      timeoutMs: 60000,
      label: 'social-reply-ig',
    })
  })

  it('a success response with no usage keeps the estimate (fail high)', async () => {
    mocks.callClaude.mockResolvedValueOnce({
      text: 'ok',
      usd: 0,
      model: 'claude-opus-5-5',
      stopReason: 'end_turn',
    })
    const r = await callSocialClaude({ kind: 'draft', systemPrompt: SYSTEM, userPrompt: USER })
    const estimate = estimateSocialClaudeUsd('draft', SYSTEM, USER)
    expect(r).toMatchObject({ ok: true, usd: estimate })
    expect(mocks.settleSocialSpend.mock.calls[0][1]).toBe(estimate)
  })
})

describe('callSocialClaude — deadline', () => {
  it('less than MIN_CALL_WINDOW_MS left → no reservation, no call', async () => {
    const r = await callSocialClaude({
      kind: 'draft',
      systemPrompt: 'S',
      userPrompt: 'U',
      deadlineMs: Date.now() + MIN_CALL_WINDOW_MS - 1000,
    })
    expect(r).toMatchObject({ ok: false, reason: 'error', usd: 0, detail: 'deadline' })
    expect(mocks.reserveSocialSpend).not.toHaveBeenCalled()
    expect(mocks.callClaude).not.toHaveBeenCalled()
  })

  it('with a deadline the call carries an abort signal; an abort keeps the estimate', async () => {
    const cancelled = Object.assign(new Error('Request was cancelled'), {
      name: 'FetchWithRetryError',
    })
    mocks.callClaude.mockRejectedValueOnce(cancelled)
    const r = await callSocialClaude({
      kind: 'judge',
      systemPrompt: 'S',
      userPrompt: 'U',
      deadlineMs: Date.now() + 90_000,
    })
    const opts = mocks.callClaude.mock.calls[0][0]
    expect(opts.abortSignal).toBeInstanceOf(AbortSignal)
    expect(opts.retryOnTransportError).toBe(false)
    expect(r).toMatchObject({ ok: false, reason: 'error', detail: 'transport' })
    expect(mocks.settleSocialSpend.mock.calls[0][1]).toBe(
      estimateSocialClaudeUsd('judge', 'S', 'U')
    )
  })
})

describe('callSocialClaude — gates (no Claude call, no fetch)', () => {
  it.each(['judge', 'visual', 'learn'] as const)('lean blocks %s', async (kind) => {
    mocks.getSocialBudget.mockResolvedValue(budget('lean', 'month_85pct'))
    const r = await callSocialClaude({ kind, systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toEqual({
      ok: false,
      reason: 'disabled',
      usd: 0,
      mode: 'lean',
      detail: 'month_85pct',
    })
    expect(mocks.reserveSocialSpend).not.toHaveBeenCalled()
    expect(mocks.callClaude).not.toHaveBeenCalled()
  })

  it.each(['draft', 'reply', 'look'] as const)('lean still allows %s', async (kind) => {
    mocks.getSocialBudget.mockResolvedValue(budget('lean', 'month_85pct'))
    mocks.callClaude.mockResolvedValueOnce(okResult('ok'))
    const r = await callSocialClaude({ kind, systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toMatchObject({ ok: true, mode: 'lean' })
  })

  it('bookAs: the rules of one kind, the money of another', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('ok'))
    const ask = { kind: 'draft', bookAs: 'look', systemPrompt: 'S', userPrompt: 'U' } as const
    expect(await callSocialClaude(ask)).toMatchObject({ ok: true })
    expect(mocks.reserveSocialSpend).toHaveBeenCalledWith(
      estimateSocialClaudeUsd('draft', 'S', 'U'),
      'look'
    )
    expect(mocks.callClaude.mock.calls[0][0]).toMatchObject({ feature: 'social.draft' })
    mocks.callClaude.mockClear()
    mocks.getSocialBudget.mockResolvedValue(budget('lean', 'month_85pct'))
    expect(await callSocialClaude({ ...ask, bookAs: 'judge' })).toMatchObject({
      reason: 'disabled',
    })
    expect(mocks.callClaude).not.toHaveBeenCalled()
  })

  it('off (budget mode) blocks every kind with zero fetch calls', async () => {
    mocks.getSocialBudget.mockResolvedValue(budget('off', 'month_100pct'))
    for (const kind of ['draft', 'judge', 'reply', 'learn', 'visual'] as const) {
      const r = await callSocialClaude({ kind, systemPrompt: 'S', userPrompt: 'U' })
      expect(r).toMatchObject({ ok: false, reason: 'disabled', usd: 0, mode: 'off' })
    }
    expect(mocks.callClaude).not.toHaveBeenCalled()
    expect(mocks.reserveSocialSpend).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('SOCIAL_LLM=off short-circuits before any ledger read or fetch', async () => {
    process.env.SOCIAL_LLM = 'off'
    const r = await callSocialClaude({ kind: 'draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toEqual({ ok: false, reason: 'disabled', usd: 0, mode: 'off', detail: 'kill_switch' })
    expect(mocks.getSocialBudget).not.toHaveBeenCalled()
    expect(mocks.callClaude).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('no API key → unavailable', async () => {
    mocks.isClaudeAvailable.mockReturnValue(false)
    const r = await callSocialClaude({ kind: 'draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toEqual({ ok: false, reason: 'unavailable', usd: 0, mode: 'off' })
    expect(mocks.getSocialBudget).not.toHaveBeenCalled()
    expect(mocks.callClaude).not.toHaveBeenCalled()
  })

  it('reservation denied → budget, no call', async () => {
    mocks.reserveSocialSpend.mockResolvedValueOnce(null)
    const r = await callSocialClaude({ kind: 'judge', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toEqual({ ok: false, reason: 'budget', usd: 0, mode: 'full' })
    expect(mocks.callClaude).not.toHaveBeenCalled()
    expect(mocks.settleSocialSpend).not.toHaveBeenCalled()
  })
})

describe('callSocialClaude — failures and settlement', () => {
  it('refusal records its usd and reports the category', async () => {
    mocks.callClaude.mockRejectedValueOnce(
      new ClaudeRefusalError({ usd: 0.0123, model: 'claude-opus-5-5', category: 'cyber' })
    )
    const r = await callSocialClaude({ kind: 'reply', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toEqual({ ok: false, reason: 'refusal', usd: 0.0123, mode: 'full', detail: 'cyber' })
    expect(mocks.settleSocialSpend.mock.calls[0][1]).toBe(0.0123)
    expect(mocks.callClaude).toHaveBeenCalledTimes(1) // never retries on its own
  })

  it.each([400, 401, 429, 500, 529])('ClaudeApiError %i → settled at 0', async (status) => {
    mocks.callClaude.mockRejectedValueOnce(
      new ClaudeApiError(status, `Claude API error: ${status} x`)
    )
    const r = await callSocialClaude({ kind: 'draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toEqual({
      ok: false,
      reason: 'error',
      usd: 0,
      mode: 'full',
      detail: `http_${status}`,
    })
    expect(mocks.settleSocialSpend.mock.calls[0][1]).toBe(0)
    expect(mocks.callClaude).toHaveBeenCalledTimes(1)
  })

  it('ClaudeApiError logs the Anthropic error type and message (why it was rejected)', async () => {
    const body =
      '{"type":"error","error":{"type":"invalid_request_error","message":"Unexpected value(s) `server-side-fallback-2026-07-01` for the `anthropic-beta` header."},"request_id":"req_1"}'
    mocks.callClaude.mockRejectedValueOnce(new ClaudeApiError(400, `Claude API error: 400 ${body}`))
    await callSocialClaude({ kind: 'draft', systemPrompt: 'S', userPrompt: 'U' })
    const warn = mocks.logger.warn.mock.calls.find((c) => c[0] === '[social/llm]')
    expect(warn?.[1]).toMatchObject({
      reason: 'error',
      detail: 'http_400',
      apiError:
        'invalid_request_error: Unexpected value(s) `server-side-fallback-2026-07-01` for the `anthropic-beta` header.',
    })
  })

  it('timeout / network error keeps the full estimate (fail closed)', async () => {
    const timeout = Object.assign(new Error('Failed after 2 attempts: aborted'), {
      name: 'FetchWithRetryError',
      isTimeout: true,
    })
    mocks.callClaude.mockRejectedValueOnce(timeout)
    const r = await callSocialClaude({ kind: 'learn', systemPrompt: SYSTEM, userPrompt: USER })
    const estimate = estimateSocialClaudeUsd('learn', SYSTEM, USER)
    expect(r).toEqual({
      ok: false,
      reason: 'error',
      usd: estimate,
      mode: 'full',
      detail: 'transport',
    })
    expect(mocks.settleSocialSpend.mock.calls[0][1]).toBe(estimate)
    expect(mocks.callClaude).toHaveBeenCalledTimes(1)
  })

  it('response parse failure (billed, body unreadable) also keeps the estimate', async () => {
    mocks.callClaude.mockRejectedValueOnce(new Error('Claude response parse failed'))
    const r = await callSocialClaude({ kind: 'draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toMatchObject({ ok: false, reason: 'error', detail: 'transport' })
    expect(mocks.settleSocialSpend.mock.calls[0][1]).toBe(
      estimateSocialClaudeUsd('draft', 'S', 'U')
    )
  })

  it('stop_reason max_tokens → truncated, actual usd recorded', async () => {
    mocks.callClaude.mockResolvedValueOnce(
      okResult('{"partial', 0.12, { stopReason: 'max_tokens' })
    )
    const r = await callSocialClaude({ kind: 'visual', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toEqual({ ok: false, reason: 'truncated', usd: 0.12, mode: 'full' })
    expect(mocks.settleSocialSpend.mock.calls[0][1]).toBe(0.12)
  })

  it('empty text → error with the usd recorded', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('   ', 0.02))
    const r = await callSocialClaude({ kind: 'draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toMatchObject({ ok: false, reason: 'error', usd: 0.02, detail: 'empty_response' })
  })

  it('a settle failure does not turn a good call into a failure', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('ok', 0.01))
    mocks.settleSocialSpend.mockRejectedValueOnce(new Error('redis down'))
    const r = await callSocialClaude({ kind: 'draft', systemPrompt: 'S', userPrompt: 'U' })
    expect(r).toMatchObject({ ok: true, usd: 0.01 })
  })

  it('never logs prompt text', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('{"a":1}'))
    await callSocialClaude({ kind: 'draft', systemPrompt: SYSTEM, userPrompt: USER })
    mocks.callClaude.mockRejectedValueOnce(new Error('boom'))
    await callSocialClaude({ kind: 'reply', systemPrompt: SYSTEM, userPrompt: USER })
    await callSocialClaudeJson(
      { kind: 'draft', systemPrompt: SYSTEM, userPrompt: USER },
      () => null
    )
    const logged = JSON.stringify([
      ...mocks.logger.info.mock.calls,
      ...mocks.logger.warn.mock.calls,
      ...mocks.logger.error.mock.calls,
    ])
    expect(logged).toContain('[social/llm]')
    expect(logged).not.toContain(SYSTEM)
    expect(logged).not.toContain(USER)
  })
})

describe('callSocialClaudeJson', () => {
  const parse = (raw: unknown) => {
    const o = raw as { hook?: unknown }
    return typeof o?.hook === 'string' ? { hook: o.hook } : null
  }

  it('extracts the first JSON object and returns validated data', async () => {
    mocks.callClaude.mockResolvedValueOnce(
      okResult('Here:\n{"hook":"Fire meets water"}\nthanks', 0.05)
    )
    const r = await callSocialClaudeJson(
      { kind: 'draft', systemPrompt: 'S', userPrompt: 'U' },
      parse
    )
    expect(r).toEqual({
      ok: true,
      data: { hook: 'Fire meets water' },
      usd: 0.05,
      model: 'claude-opus-5-5',
      mode: 'full',
    })
  })

  it('validator rejection → invalid_json with the usd recorded', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('{"nope":true}', 0.05))
    const r = await callSocialClaudeJson(
      { kind: 'judge', systemPrompt: 'S', userPrompt: 'U' },
      parse
    )
    expect(r).toEqual({
      ok: false,
      reason: 'invalid_json',
      usd: 0.05,
      mode: 'full',
      detail: 'validator_rejected',
    })
    expect(mocks.settleSocialSpend.mock.calls[0][1]).toBe(0.05)
  })

  it('no JSON object at all → invalid_json', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('just prose', 0.03))
    const r = await callSocialClaudeJson(
      { kind: 'draft', systemPrompt: 'S', userPrompt: 'U' },
      parse
    )
    expect(r).toMatchObject({
      ok: false,
      reason: 'invalid_json',
      usd: 0.03,
      detail: 'no_json_object',
    })
  })

  it('a throwing validator is treated as invalid_json', async () => {
    mocks.callClaude.mockResolvedValueOnce(okResult('{"hook":"x"}', 0.04))
    const r = await callSocialClaudeJson(
      { kind: 'draft', systemPrompt: 'S', userPrompt: 'U' },
      () => {
        throw new Error('bad')
      }
    )
    expect(r).toMatchObject({ ok: false, reason: 'invalid_json', usd: 0.04 })
  })

  it('passes through gate failures unchanged (no parse attempted)', async () => {
    mocks.getSocialBudget.mockResolvedValue(budget('off', 'kill_switch'))
    const parseSpy = vi.fn(parse)
    const r = await callSocialClaudeJson(
      { kind: 'draft', systemPrompt: 'S', userPrompt: 'U' },
      parseSpy
    )
    expect(r).toMatchObject({ ok: false, reason: 'disabled', usd: 0, mode: 'off' })
    expect(parseSpy).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('refusal passes through with its usd', async () => {
    mocks.callClaude.mockRejectedValueOnce(
      new ClaudeRefusalError({ usd: 0.009, model: 'claude-opus-5-5', category: null })
    )
    const r = await callSocialClaudeJson(
      { kind: 'reply', systemPrompt: 'S', userPrompt: 'U' },
      parse
    )
    expect(r).toEqual({ ok: false, reason: 'refusal', usd: 0.009, mode: 'full' })
  })
})

describe('anthropicErrorSummary', () => {
  it('reads type + message, even from a body cut mid-string', () => {
    expect(
      anthropicErrorSummary(
        'Claude API error: 404 {"type":"error","error":{"type":"not_found_error","message":"model: claude-opus-5-5"}}'
      )
    ).toBe('not_found_error: model: claude-opus-5-5')
    expect(
      anthropicErrorSummary(
        'Claude API error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"max_tokens: must be at most 64000 for this mod'
      )
    ).toBe('invalid_request_error: max_tokens: must be at most 64000 for this mod')
  })

  it('caps at 200 chars and returns undefined when there is nothing to read', () => {
    const long = `Claude API error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"${'a'.repeat(390)}"}}`
    expect(anthropicErrorSummary(long)?.length).toBe(200)
    expect(anthropicErrorSummary('Claude API error: 500 ')).toBeUndefined()
    expect(anthropicErrorSummary('Claude API error: 502 <html>bad gateway</html>')).toBeUndefined()
    expect(anthropicErrorSummary(undefined)).toBeUndefined()
  })

  it('reads the type-only form callClaudeMessages throws (agent path)', () => {
    expect(anthropicErrorSummary('Claude API error: 400 invalid_request_error')).toBe(
      'invalid_request_error'
    )
    expect(anthropicErrorSummary('Claude API error: 529 overloaded_error')).toBe('overloaded_error')
  })
})
