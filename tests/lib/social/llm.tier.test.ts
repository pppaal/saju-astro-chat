/**
 * 소셜 지출 확대(2026-12) — 호출 tier ('standard' | 'boost').
 * 같은 kind 의 깊은 정책으로만 바뀐다(draft → social.draft.deep, judge → social.judge.boost,
 * reply → social.reply.boost). 장부 kind 는 그대로, 예약은 tier 정책의 max_tokens 기준,
 * lean 은 standard 로 내려가고, high effort 호출은 90초 창이 필요하며, 킬 스위치가 여전히 먼저.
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

import { LLM_POLICY } from '@/lib/config/llm-policy'
import {
  HIGH_EFFORT_MIN_CALL_WINDOW_MS,
  MIN_CALL_WINDOW_MS,
  SOCIAL_FEATURE,
  SOCIAL_FEATURE_BY_TIER,
  callSocialClaude,
  estimateSocialClaudeUsd,
  minCallWindowMsFor,
  socialFeatureFor,
} from '@/lib/social/llm'
import type { SocialBudgetMode, SocialSpendKind } from '@/lib/social/spend'

const originalEnv = process.env

function budget(mode: SocialBudgetMode) {
  return {
    month: '2026-12',
    spentUsd: 0,
    budgetUsd: 200,
    mode,
    todaySpentUsd: 0,
    paceUsd: 200 / 31,
    byKind: { draft: 0, judge: 0, reply: 0, learn: 0, visual: 0, agent: 0 },
    ledger: 'redis' as const,
    reason: 'ok',
    agent: {
      todayUsd: 0,
      dailyCapUsd: 5,
      monthUsd: 0,
      monthlyCapUsd: 50,
      allowed: true,
      reason: 'ok' as const,
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  delete process.env.SOCIAL_LLM
  mocks.getSocialBudget.mockResolvedValue(budget('full'))
  mocks.reserveSocialSpend.mockImplementation(
    async (estimateUsd: number, kind: SocialSpendKind) => ({
      id: 'r1',
      kind,
      estimateUsd,
      month: '2026-12',
      day: '2026-12-16',
      ledger: 'redis',
    })
  )
  mocks.callClaude.mockResolvedValue({
    text: '{"ok":true}',
    usd: 0.07,
    model: 'm',
    stopReason: 'end_turn',
    inputTokens: 10,
    outputTokens: 10,
  })
})
afterEach(() => {
  process.env = originalEnv
})

describe('tier → policy feature', () => {
  it('only draft, judge and reply have a boost policy; standard = SOCIAL_FEATURE', () => {
    for (const kind of Object.keys(SOCIAL_FEATURE) as SocialSpendKind[]) {
      expect(socialFeatureFor(kind)).toBe(SOCIAL_FEATURE[kind])
      expect(SOCIAL_FEATURE_BY_TIER[kind].standard).toBe(SOCIAL_FEATURE[kind])
    }
    expect(socialFeatureFor('draft', 'boost')).toBe('social.draft.deep')
    expect(socialFeatureFor('judge', 'boost')).toBe('social.judge.boost')
    expect(socialFeatureFor('reply', 'boost')).toBe('social.reply.boost')
    // 안전 검사는 예/아니오 판정이라 boost 에도 깊은 정책을 쓰지 않는다.
    expect(socialFeatureFor('safety', 'boost')).toBe('social.safety')
    expect(socialFeatureFor('learn', 'boost')).toBe('social.learn')
    expect(socialFeatureFor('visual', 'boost')).toBe('social.visual')
    expect(socialFeatureFor('agent', 'boost')).toBe('social.agent')
  })

  it('boost policies: same model as the standard tier, deep/judge high 10000 · 150 s, reply medium 4000', () => {
    expect(LLM_POLICY['social.draft.deep']).toMatchObject({
      model: LLM_POLICY['social.draft'].model,
      effort: 'high',
      maxOutputTokens: 10000,
      timeoutMs: 150000,
    })
    expect(LLM_POLICY['social.judge.boost']).toMatchObject({
      model: LLM_POLICY['social.judge'].model,
      effort: 'high',
      maxOutputTokens: 10000,
      timeoutMs: 150000,
    })
    expect(LLM_POLICY['social.reply.boost']).toMatchObject({
      model: LLM_POLICY['social.reply'].model,
      effort: 'medium',
      maxOutputTokens: 4000,
    })
    expect(LLM_POLICY['social.reply'].effort).toBe('low')
    expect(LLM_POLICY['social.draft'].effort).toBe('medium')
  })

  it('the estimate uses the tier policy max tokens (deep draft reserves more than a standard draft)', () => {
    const std = estimateSocialClaudeUsd('draft', 'S', 'U')
    const deep = estimateSocialClaudeUsd('draft', 'S', 'U', 'boost')
    expect(deep).toBeGreaterThan(std)
    // 10000 out × ($20 + fallback $25)/M ≈ $0.45 + 입력 몇 토큰
    expect(deep).toBeCloseTo((10000 * 20 + 10000 * 25) / 1e6, 3)
    expect(estimateSocialClaudeUsd('reply', '', '', 'boost')).toBeCloseTo(
      estimateSocialClaudeUsd('reply', '', ''),
      12
    )
  })

  it('min call window: 90 s for high effort features, 20 s otherwise', () => {
    expect(HIGH_EFFORT_MIN_CALL_WINDOW_MS).toBe(90_000)
    expect(minCallWindowMsFor('social.draft.deep')).toBe(90_000)
    expect(minCallWindowMsFor('social.judge.boost')).toBe(90_000)
    expect(minCallWindowMsFor('social.learn')).toBe(90_000)
    expect(minCallWindowMsFor('social.draft')).toBe(MIN_CALL_WINDOW_MS)
    expect(minCallWindowMsFor('social.reply.boost')).toBe(MIN_CALL_WINDOW_MS)
  })
})

describe('callSocialClaude with a tier', () => {
  it('boost in full mode: deep feature + its caps; the ledger kind stays draft', async () => {
    const r = await callSocialClaude({
      kind: 'draft',
      tier: 'boost',
      systemPrompt: 'S',
      userPrompt: 'U',
    })
    expect(r.ok).toBe(true)
    expect(mocks.reserveSocialSpend).toHaveBeenCalledWith(
      estimateSocialClaudeUsd('draft', 'S', 'U', 'boost'),
      'draft'
    )
    expect(mocks.callClaude).toHaveBeenCalledWith(
      expect.objectContaining({ feature: 'social.draft.deep', maxTokens: 10000, timeoutMs: 150000 })
    )
    expect(mocks.settleSocialSpend).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'draft' }),
      0.07
    )
  })

  it('lean mode downgrades boost to the standard tier', async () => {
    mocks.getSocialBudget.mockResolvedValue(budget('lean'))
    await callSocialClaude({ kind: 'reply', tier: 'boost', systemPrompt: 'S', userPrompt: 'U' })
    expect(mocks.callClaude).toHaveBeenCalledWith(
      expect.objectContaining({ feature: 'social.reply', maxTokens: 4000 })
    )
  })

  it('a high-effort call never starts with < 90 s left (no reservation); standard still starts at 60 s', async () => {
    const deadlineMs = Date.now() + 60_000
    const r = await callSocialClaude({
      kind: 'judge',
      tier: 'boost',
      systemPrompt: 'S',
      userPrompt: 'U',
      deadlineMs,
    })
    expect(r).toMatchObject({ ok: false, reason: 'error', detail: 'deadline', usd: 0 })
    expect(mocks.reserveSocialSpend).not.toHaveBeenCalled()
    const std = await callSocialClaude({
      kind: 'judge',
      systemPrompt: 'S',
      userPrompt: 'U',
      deadlineMs,
    })
    expect(std.ok).toBe(true)
  })

  it('SOCIAL_LLM=off still wins first — no ledger read, no call, whatever the tier', async () => {
    process.env.SOCIAL_LLM = 'off'
    const r = await callSocialClaude({
      kind: 'draft',
      tier: 'boost',
      systemPrompt: 'S',
      userPrompt: 'U',
    })
    expect(r).toMatchObject({ ok: false, reason: 'disabled' })
    expect(mocks.getSocialBudget).not.toHaveBeenCalled()
    expect(mocks.callClaude).not.toHaveBeenCalled()
  })

  it('a kind cap / budget denial (reservation null) means no call', async () => {
    mocks.reserveSocialSpend.mockResolvedValueOnce(null)
    const r = await callSocialClaude({
      kind: 'judge',
      tier: 'boost',
      systemPrompt: 'S',
      userPrompt: 'U',
    })
    expect(r).toMatchObject({ ok: false, reason: 'budget', usd: 0 })
    expect(mocks.callClaude).not.toHaveBeenCalled()
  })

  it('logs the tier only for boost calls and never the prompt text', async () => {
    await callSocialClaude({
      kind: 'draft',
      tier: 'boost',
      systemPrompt: 'SECRET-S',
      userPrompt: 'SECRET-U',
    })
    const logged = JSON.stringify(mocks.logger.info.mock.calls)
    expect(logged).toContain('"tier":"boost"')
    expect(logged).not.toContain('SECRET')
  })
})
