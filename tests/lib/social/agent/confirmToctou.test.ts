/**
 * 확인 카드 TOCTOU (리뷰 blocker) — 어드민이 카드 미리보기를 보고 [지금 게시]를 누른 뒤,
 * 첫 플랫폼(IG) 게시가 진행되는 사이 초안이 바뀌면 두 번째 플랫폼(Threads)은 바뀐 문구를
 * 올리면 안 된다.
 *
 * 진짜 cards.ts · publishAndRecord · marker · draftStore · handlers(edit_draft, zod 재검증).
 * 가짜: Redis(인메모리), Meta 어댑터(IG 는 게이트가 열릴 때까지 대기).
 *
 * - 에이전트 edit_draft / skip_draft 는 게시 락이 잡혀 있으면 publish_in_progress 로 거절
 * - 다른 경로(어드민 화면 등)로 바뀐 경우에도 Threads 는 'draft_changed' 로 건너뛴다
 * - 건너뛰기(rejected)가 끼어들면 'draft_skipped'
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resetFakeRedis, type FakeRedis } from './fakeRedis'
import type { SocialPostDraft } from '@/lib/social/types'

const h = vi.hoisted(() => ({
  ref: null as null | FakeRedis,
  igGate: null as null | (() => void),
  igStarted: null as null | (() => void),
  posted: [] as Array<{ platform: string; caption: string }>,
}))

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
vi.mock('@/lib/social/aiImage', () => ({ ensureDailyBackgrounds: vi.fn(async () => ({})) }))
vi.mock('@/lib/social/publish/threads', () => ({
  threadsAdapter: {
    platform: 'threads',
    isConfigured: () => true,
    publish: vi.fn(async (input: { caption: string }) => {
      h.posted.push({ platform: 'threads', caption: input.caption })
      return {
        ok: true,
        platform: 'threads',
        url: 'https://www.threads.net/@x/post/T1',
        externalId: 'T1',
      }
    }),
  },
}))
vi.mock('@/lib/social/publish/instagram', () => ({
  instagramAdapter: {
    platform: 'instagram',
    isConfigured: () => true,
    publish: vi.fn(async (input: { caption: string }) => {
      h.igStarted?.()
      // 실제 IG 이미지·릴스 게시처럼 시간이 걸린다 — 게이트가 열릴 때까지 대기.
      await new Promise<void>((r) => (h.igGate = r))
      h.posted.push({ platform: 'instagram', caption: input.caption })
      return {
        ok: true,
        platform: 'instagram',
        url: 'https://www.instagram.com/p/I1/',
        externalId: 'I1',
      }
    }),
  },
}))
vi.mock('@/lib/social/publish/youtube', () => ({
  youtubeAdapter: { platform: 'youtube', isConfigured: () => false, publish: vi.fn() },
}))

import { getDrafts, saveDrafts, setDraftStatus, updateDraft } from '@/lib/social/draftStore'
import { subjectFor } from '@/lib/social/generateDrafts'
import { confirmCard, createPublishCard } from '@/lib/social/agent/cards'
import { runToolHandler } from '@/lib/social/agent/handlers'
import { AGENT_TOOL_SCHEMAS } from '@/lib/social/agent/tools'

const DATE = '2026-12-09'
const NOW = new Date('2026-12-09T17:00:00Z')
const SUBJECT = subjectFor('compatibility', DATE)
const ACTOR = { adminEmail: 'owner@example.com', adminUserId: 'admin-1' }
const CONV = 'c_0123456789abcdef'

function draft(): SocialPostDraft {
  return {
    id: 'd1',
    date: DATE,
    locale: 'en',
    category: 'compatibility',
    angle: 'A',
    cardName: 'd1',
    cardImage: '/api/social/card?v=compatibility&h=Old+hook+here.&s=1',
    isReversed: false,
    hook: 'Old hook here.',
    variants: [
      {
        platform: 'threads',
        caption: `${SUBJECT.nameEn} and the quiet pull between two people.`,
        hashtags: ['#astrology'],
      },
      {
        platform: 'instagram',
        caption: `${SUBJECT.nameEn}.\nA calm look at how two charts meet.`,
        hashtags: ['#koreanastrology', '#astrology', '#horoscope', '#zodiacsigns', '#tarot'],
      },
    ],
    status: 'pending',
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
  } as SocialPostDraft
}

async function makeCard() {
  const created = await createPublishCard({
    conversationId: CONV,
    conversationCardIds: [],
    date: DATE,
    draftId: 'd1',
    platforms: ['threads', 'instagram'],
    createdBy: ACTOR.adminEmail,
    now: NOW,
  })
  if (!created.ok) throw new Error('card')
  return created.card
}

/** [지금 게시]를 누르고 IG 게시가 시작될 때까지 기다린다. */
async function clickAndWaitForInstagram(cardId: string) {
  const igStarted = new Promise<void>((r) => (h.igStarted = r))
  const confirming = confirmCard(cardId, ACTOR, NOW)
  await igStarted
  // 객체로 감싸 돌려준다 — async 함수가 promise 를 그대로 돌려주면 호출부 await 가 게시 끝까지 기다린다.
  return { confirming }
}

function toolCtx(cardId: string) {
  return {
    actor: ACTOR,
    conversationId: CONV,
    turnId: 't_1',
    toolUseId: 'toolu_1',
    cardIds: [cardId],
    deadlineMs: Date.now() + 250_000,
    now: () => NOW,
  }
}

beforeEach(async () => {
  resetFakeRedis(h.ref!)
  h.posted = []
  h.igGate = null
  h.igStarted = null
  await saveDrafts(DATE, [draft()])
})

describe('confirm card: the approved text is what gets posted', () => {
  it('an agent edit during the Instagram publish is refused; Threads posts the approved preview', async () => {
    const card = await makeCard()
    expect(card.platforms).toEqual(['instagram', 'threads'])
    const { confirming } = await clickAndWaitForInstagram(card.cardId)

    const input = AGENT_TOOL_SCHEMAS.edit_draft.parse({
      date: null,
      draft_id: 'd1',
      hook: null,
      threads_caption: `${SUBJECT.nameEn} and a sharper line nobody reviewed on the card.`,
      threads_hashtags: null,
      instagram_caption: null,
      instagram_hashtags: null,
      reason: 'polish',
    })
    const edit = await runToolHandler('edit_draft', input as never, toolCtx(card.cardId))
    expect(edit).toMatchObject({ ok: false, code: 'publish_in_progress' })

    const skip = await runToolHandler(
      'skip_draft',
      AGENT_TOOL_SCHEMAS.skip_draft.parse({ date: null, draft_id: 'd1', reason: 'r' }) as never,
      toolCtx(card.cardId)
    )
    expect(skip).toMatchObject({ ok: false, code: 'publish_in_progress' })

    h.igGate?.()
    const r = await confirming
    expect(r.ok && r.card.status).toBe('published')
    const threadsPosted = h.posted.find((p) => p.platform === 'threads')?.caption ?? ''
    expect(threadsPosted).toContain('the quiet pull between two people')
    expect(threadsPosted).not.toContain('nobody reviewed')
  })

  it('a change from another path during the Instagram publish → Threads is skipped (draft_changed)', async () => {
    const card = await makeCard()
    const { confirming } = await clickAndWaitForInstagram(card.cardId)
    // 예: 어드민 화면에서 같은 초안을 고침 — 에이전트 락 검사를 거치지 않는 경로
    const current = (await getDrafts(DATE))[0]
    await updateDraft(DATE, 'd1', {
      variants: current.variants.map((v) =>
        v.platform === 'threads'
          ? { ...v, caption: `${SUBJECT.nameEn} and an unreviewed line.` }
          : v
      ),
    })
    h.igGate?.()
    const r = await confirming
    expect(h.posted.map((p) => p.platform)).toEqual(['instagram'])
    if (!r.ok) throw new Error('confirm')
    expect(r.card.status).toBe('partial')
    expect(r.card.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ platform: 'threads', ok: false, skipped: 'draft_changed' }),
      ])
    )
  })

  it('a skip that lands during the Instagram publish stops the Threads post (draft_skipped)', async () => {
    const card = await makeCard()
    const { confirming } = await clickAndWaitForInstagram(card.cardId)
    await setDraftStatus(DATE, 'd1', 'rejected')
    h.igGate?.()
    const r = await confirming
    expect(h.posted.map((p) => p.platform)).toEqual(['instagram'])
    if (!r.ok) throw new Error('confirm')
    expect(r.card.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ platform: 'threads', ok: false, skipped: 'draft_skipped' }),
      ])
    )
  })
})
