/**
 * 턴 사실(facts)과 최근 동작 요약 — 리뷰 수정 핀.
 * - 방향의 자유 문구는 {role:'system'} facts 에 들어가지 않는다(누가 정했는지·집중·기한·has_text 만).
 *   문구는 get_status 결과(에이전트가 쓴 것은 untrusted_direction_text)로만 모델에 간다.
 * - 최근 동작의 초안 수정 줄은 바뀐 첫 줄을 보여 준다.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resetFakeRedis, type FakeRedis } from './fakeRedis'

const h = vi.hoisted(() => ({ ref: null as null | FakeRedis }))

vi.mock('@/lib/cache/redis-cache', async () => {
  const m = await import('./fakeRedis')
  h.ref = m.newFakeRedis()
  return m.createFakeRedisModule(h.ref)
})
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/spend', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/spend')>()),
  getSocialBudget: vi.fn(async () => ({
    mode: 'full',
    reason: 'ok',
    spentUsd: 10,
    budgetUsd: 200,
    todaySpentUsd: 1,
    agent: { todayUsd: 0, dailyCapUsd: 5, monthUsd: 0, monthlyCapUsd: 50, allowed: true },
  })),
}))

import { setDirection } from '@/lib/social/direction'
import { buildTurnFacts } from '@/lib/social/agent/facts'
import { summarizeAction } from '@/lib/social/agent/audit'

const NOW = new Date('2026-12-09T17:00:00Z')

beforeEach(() => {
  resetFakeRedis(h.ref!)
})

describe('turn facts', () => {
  it('carry who set the direction, focus and has_text — never the free text', async () => {
    const text = 'Lean into quiet longing scenes and late-night texting this week.'
    expect(
      (
        await setDirection(
          {
            text,
            focusCategories: ['compatibility'],
            until: null,
            setBy: 'agent',
            via: 'agent',
          },
          NOW
        )
      ).ok
    ).toBe(true)
    const facts = await buildTurnFacts({ now: NOW, cardIds: [], lastFactsAt: null, stepsLeft: 8 })
    expect(facts).toContain('direction: set_via=agent focus=compatibility')
    expect(facts).toContain('has_text=yes (read it with get_status)')
    expect(facts).not.toContain('late-night texting')
  })
})

describe('summarizeAction', () => {
  it('an edit names the changed parts and never shows the text, also for old rows', () => {
    const line = summarizeAction('social.agent.edit_draft', '0123456789abcdef', {
      fields: ['hook', 'threads_caption'],
      // 예전 기록에는 바꾼 글이 들어 있다.
      after: { hook: 'h', threads: { caption: 'A sharper first line.', hashtags: [] } },
    })
    expect(line).toBe('초안 수정 01234567 (첫 문장·쓰레드 글)')
  })

  it('drafting helpers read as drafts for the owner to post or send by hand', () => {
    expect(
      summarizeAction('social.agent.draft_human_comments', 'threads', {
        platform: 'threads',
        comments: 3,
      })
    ).toBe('댓글 초안 3개 (쓰레드 · 직접 올리기용)')
    expect(
      summarizeAction('social.agent.draft_creator_outreach', '@moon.reader', {
        platform: 'instagram',
      })
    ).toContain('크리에이터 DM 초안 @moon.reader')
  })

  it('a kept pause says the owner stop stayed', () => {
    expect(
      summarizeAction('social.agent.pause', 'all', { kept_existing: true, until: null })
    ).toBeTruthy()
  })

  it('an admin unhide of a bot-hidden comment names the platform', () => {
    expect(
      summarizeAction('social.comment.unhide', 'threads:c1', {
        platform: 'threads',
        commentId: 'c1',
      })
    ).toBe('봇이 숨긴 댓글 숨김 해제 (쓰레드)')
  })

  it('an action without its own sentence shows its Korean name, never the code', () => {
    expect(summarizeAction('social.draft.approve', 'd1', {})).toBe('글 승인')
    expect(summarizeAction('social.agent.something_new', 'd1', {})).toBe('기타 작업')
  })
})
