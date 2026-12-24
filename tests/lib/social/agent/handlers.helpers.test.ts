/**
 * 초안 도우미·광고 후보·성과 지표 도구 (agent/handlers.ts) — 인메모리 Redis 위 진짜 draftStore.
 *
 * - draft_human_comments / draft_creator_outreach: 글만 돌려준다(게시·전송 함수 없음), 감사 로그에
 *   남고(남의 글은 가린 발췌만), 실패도 코드와 함께 감사된다. handle 은 모델에 가지 않는다.
 * - boost_pick: 읽기 — 감사 없음, 광고 안 텍스트만("Nothing was boosted").
 * - get_insights: reach·saves·shares_per_1k·likes_per_1k, 비율 없는 행은 순위에서 뺀다.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resetFakeRedis, type FakeRedis } from './fakeRedis'
import type { SocialPostDraft, SocialVariant } from '@/lib/social/types'

const h = vi.hoisted(() => ({ ref: null as null | FakeRedis }))

vi.mock('@/lib/cache/redis-cache', async () => {
  const m = await import('./fakeRedis')
  h.ref = m.newFakeRedis()
  return m.createFakeRedisModule(h.ref)
})
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/auth/adminAudit', () => ({
  logAdminAction: vi.fn(async () => undefined),
  getAdminActionHistory: vi.fn(async () => []),
}))
vi.mock('@/lib/social/replies', () => ({ listFlaggedComments: vi.fn(async () => []) }))
vi.mock('@/lib/social/generateDrafts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/generateDrafts')>()),
  generateExtraDrafts: vi.fn(),
}))
vi.mock('@/lib/social/aiImage', () => ({ ensureDailyBackgrounds: vi.fn(async () => ({})) }))
vi.mock('@/lib/social/status', () => ({ buildSocialStatus: vi.fn() }))
vi.mock('@/lib/social/publish', () => ({
  publishLockKey: (id: string, p: string) => `social:lock:publish:${id}:${p}`,
  autoPublishLocales: vi.fn(() => ['en']),
  configuredPlatforms: vi.fn(() => ['threads', 'instagram']),
  publishAndRecord: vi.fn(),
}))
vi.mock('@/lib/social/agent/ownerDrafts', () => ({
  draftHumanComments: vi.fn(),
  draftCreatorOutreach: vi.fn(),
}))
vi.mock('@/lib/social/boost', () => ({ findBoostPick: vi.fn() }))

import { logAdminAction } from '@/lib/auth/adminAudit'
import { publishAndRecord } from '@/lib/social/publish'
import { saveDrafts } from '@/lib/social/draftStore'
import { draftCreatorOutreach, draftHumanComments } from '@/lib/social/agent/ownerDrafts'
import { findBoostPick } from '@/lib/social/boost'
import { AGENT_MIN_STEP_WINDOW_MS } from '@/lib/social/llm'
import { runToolHandler, type AgentToolContext } from '@/lib/social/agent/handlers'
import type { AgentToolName } from '@/lib/social/agent/contract'
import { AGENT_TOOL_SCHEMAS } from '@/lib/social/agent/tools'

const R = () => h.ref!
const NOW = new Date('2026-12-09T17:00:00Z') // ET 12:00 → social day 2026-12-09
const DATE = '2026-12-09'
const DEADLINE = Date.now() + 250_000

let seq = 0
function ctx(over: Partial<AgentToolContext> = {}): AgentToolContext {
  seq += 1
  return {
    actor: { adminEmail: 'admin@example.com', adminUserId: 'admin-1' },
    conversationId: 'c_0123456789abcdef',
    turnId: 't_1',
    toolUseId: `toolu_${seq}`,
    cardIds: [],
    deadlineMs: DEADLINE,
    now: () => NOW,
    ...over,
  }
}

async function run<N extends AgentToolName>(name: N, input: unknown, c = ctx()) {
  const parsed = AGENT_TOOL_SCHEMAS[name].parse(input)
  return runToolHandler(name, parsed as never, c)
}

beforeEach(() => {
  resetFakeRedis(R())
  vi.clearAllMocks()
})

const PASTED =
  'Pulled the Tower three mornings in a row (born 1990-05-05, ask me anything) and it changed how I see work.'

describe('draft_human_comments', () => {
  it('returns options for the owner to post by hand; the audit keeps counts, no words', async () => {
    vi.mocked(draftHumanComments).mockResolvedValue({
      ok: true,
      comments: ['One.', 'Two.', 'Three.'],
      rejected: ['promo'],
      usd: 0.0213,
    })
    const r = await run('draft_human_comments', { platform: 'threads', post_text: PASTED })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data).toMatchObject({
      platform: 'threads',
      comment_options: ['One.', 'Two.', 'Three.'],
      dropped_by_checks: 1,
      usd: 0.0213,
    })
    expect(String(r.data.note)).toMatch(/Nothing was posted/)
    expect(Array.isArray(r.data.owner_notes_ko)).toBe(true)
    expect(draftHumanComments).toHaveBeenCalledWith(
      { platform: 'threads', postText: PASTED },
      { now: NOW, deadlineMs: DEADLINE - AGENT_MIN_STEP_WINDOW_MS }
    )
    expect(publishAndRecord).not.toHaveBeenCalled()

    const [row] = vi.mocked(logAdminAction).mock.calls.map((c) => c[0])
    expect(row).toMatchObject({
      action: 'social.agent.draft_human_comments',
      targetId: 'threads',
      success: true,
      metadata: expect.objectContaining({
        via: 'agent',
        platform: 'threads',
        comments: 3,
        rejected: ['promo'],
        usd: 0.0213,
      }),
    })
    // 붙여 넣은 남의 글도, 만든 댓글도 기록에 없다.
    expect(JSON.stringify(row)).not.toMatch(/Tower|1990|One\./)
  })

  it('a refused draft (crisis signals) is audited with its code and returns no options', async () => {
    vi.mocked(draftHumanComments).mockResolvedValue({
      ok: false,
      code: 'sensitive_post',
      message: 'No comment was drafted.',
      usd: 0,
    })
    const r = await run('draft_human_comments', { platform: 'instagram', post_text: PASTED })
    expect(r).toMatchObject({ ok: false, code: 'sensitive_post' })
    expect(r.summaryKo).toContain('위기')
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'social.agent.draft_human_comments',
        success: false,
        errorMessage: 'sensitive_post',
      })
    )
  })
})

describe('draft_creator_outreach', () => {
  it('returns a DM with the disclosure line; the handle stays out of the drafting call', async () => {
    vi.mocked(draftCreatorOutreach).mockResolvedValue({
      ok: true,
      body: 'Hi there.',
      disclosure: 'Please label it #ad.',
      dm: 'Hi there.\n\nPlease label it #ad.',
      usd: 0.01,
    })
    const r = await run('draft_creator_outreach', {
      handle: 'moon.reader',
      platform: 'instagram',
      niche: 'tarot for beginners',
      free_credits: 30,
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data).toMatchObject({
      handle: '@moon.reader',
      dm_text: 'Hi there.\n\nPlease label it #ad.',
      disclosure_line: 'Please label it #ad.',
    })
    expect(String(r.data.note)).toMatch(/Nothing was sent and no credits were granted/)
    const [input] = vi.mocked(draftCreatorOutreach).mock.calls[0]
    expect(input).toEqual({ platform: 'instagram', niche: 'tarot for beginners', freeCredits: 30 })
    expect(JSON.stringify(input)).not.toContain('moon.reader')
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'social.agent.draft_creator_outreach',
        targetId: '@moon.reader',
        success: true,
        metadata: expect.objectContaining({ freeCredits: 30, niche: 'tarot for beginners' }),
      })
    )
    expect(JSON.stringify(vi.mocked(logAdminAction).mock.calls)).not.toContain('Hi there')
  })

  it('a cap refusal is returned and audited', async () => {
    vi.mocked(draftCreatorOutreach).mockResolvedValue({
      ok: false,
      code: 'helper_cap',
      message: 'limit',
      usd: 0,
    })
    const r = await run('draft_creator_outreach', {
      handle: '@a_b',
      platform: 'threads',
      niche: 'astrology memes',
      free_credits: null,
    })
    expect(r).toMatchObject({ ok: false, code: 'helper_cap' })
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, errorMessage: 'helper_cap', targetId: '@a_b' })
    )
  })
})

describe('boost_pick', () => {
  it('returns a recommendation only and is not audited (read tool)', async () => {
    const post = {
      draftId: 'd9',
      postId: 'ig-9',
      date: DATE,
      category: 'tarot',
      mediaKind: 'carousel',
      hook: 'Hope is a practice',
      hoursLive: 30,
      reach: 640,
      likes: 40,
      shares: 8,
      saves: 5,
      sharesPer1k: 12.5,
      likesPer1k: 62.5,
      sharesPer1kLow: 5.8,
    }
    vi.mocked(findBoostPick).mockResolvedValue({
      ok: true,
      pick: post,
      runnerUp: null,
      considered: 3,
      summaryKo: ['광고 후보'],
      plan: {
        dailyBudgetUsd: { min: 5, max: 10 },
        days: { min: 3, max: 5 },
        maxTotalUsd: 50,
        audience: { country: 'US', ageMin: 20, ageMax: 34, interests: ['Astrology', 'Tarot'] },
        goal: 'Link clicks',
        link: 'https://destinypal.com/free?utm_source=ig_paid',
        stopRules: ['stop'],
        notes: ['note'],
        stopRulesKo: ['멈춰요'],
        notesKo: ['알림'],
      },
    })
    const r = await run('boost_pick', { days: 7 })
    expect(findBoostPick).toHaveBeenCalledWith(NOW, 7)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data).toMatchObject({
      picked: true,
      posts_compared: 3,
      pick: { draft_id: 'd9', shares_per_1k: 12.5, shares_per_1k_lower_bound: 5.8, reach: 640 },
      runner_up: null,
      suggested_test: {
        daily_budget_usd: '5-10',
        days: '3-5',
        audience: 'US, ages 20-34, interests: Astrology, Tarot',
        link: 'https://destinypal.com/free?utm_source=ig_paid',
      },
    })
    expect(String(r.data.note)).toMatch(/Nothing was boosted/)
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('no qualifying post ⇒ picked:false with the reason', async () => {
    vi.mocked(findBoostPick).mockResolvedValue({
      ok: false,
      reason: 'too_few_shares',
      considered: 0,
      minReach: 500,
      minShares: 3,
      summaryKo: ['도달 500 이상 글 중 공유가 3회 이상인 글이 없어'],
    })
    const r = await run('boost_pick', { days: 14 })
    expect(r).toMatchObject({
      ok: true,
      data: { picked: false, reason: 'too_few_shares', min_reach: 500, min_shares: 3 },
    })
  })
})

describe('get_insights with reach-based rates', () => {
  function ig(id: string, reach: number | undefined, reposts: number, likes = 20): SocialVariant {
    return {
      platform: 'instagram',
      caption: `caption ${id}`,
      hashtags: [],
      externalId: id,
      mediaKind: 'image',
      publishedAt: '2026-12-08T15:00:00Z',
      metrics: {
        views: 1000,
        likes,
        replies: 1,
        reposts,
        quotes: 0,
        ...(reach !== undefined ? { reach, saves: 3, profileLinkTaps: 1 } : {}),
        fetchedAt: '2026-12-09T15:00:00Z',
      },
    }
  }
  function d(id: string, v: SocialVariant): SocialPostDraft {
    return {
      id,
      date: DATE,
      locale: 'en',
      category: 'tarot',
      cardName: id,
      cardImage: '/c.png',
      isReversed: false,
      hook: `hook ${id}`,
      variants: [v],
      status: 'published',
      createdAt: 'x',
      updatedAt: 'x',
    }
  }

  it('ranks by shares_per_1k and leaves out posts without a rate', async () => {
    await saveDrafts(DATE, [
      d('a', ig('ig-a', 500, 2)), // 4
      d('b', ig('ig-b', 400, 6)), // 15
      d('c', ig('ig-c', 50, 9)), // 도달 미달 → 비율 없음
      d('e', ig('ig-e', undefined, 9)), // 도달 미수집 → 비율 없음
    ])
    const r = await run('get_insights', {
      days: 7,
      platform: 'instagram',
      metric: 'shares_per_1k',
      limit: 5,
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data).toMatchObject({
      posts_with_metrics: 4,
      posts_ranked: 2,
      min_reach_for_rates: 100,
    })
    const best = r.data.best as Array<Record<string, unknown>>
    expect(best.map((b) => b.draft_id)).toEqual(['b', 'a'])
    expect(best[0]).toMatchObject({ reach: 400, saves: 3, profile_link_taps: 1, shares_per_1k: 15 })
    expect(r.summaryKo).toMatch(/^최근 7일 글 4개 · 1위 .+ \(1천 명당 공유 15\)$/)
    expect(logAdminAction).not.toHaveBeenCalled()
  })

  it('saves ranks only rows that have saves', async () => {
    await saveDrafts(DATE, [d('a', ig('ig-a', 500, 2)), d('e', ig('ig-e', undefined, 9))])
    const r = await run('get_insights', { days: 7, platform: 'all', metric: 'saves', limit: 5 })
    if (!r.ok) throw new Error('expected ok')
    expect(r.data).toMatchObject({ posts_with_metrics: 2, posts_ranked: 1 })
    expect(r.data).not.toHaveProperty('min_reach_for_rates')
  })
})
