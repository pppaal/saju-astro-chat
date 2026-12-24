/**
 * 게시 확인 카드 (agent/cards.ts) — 에이전트는 카드를 만들기만 하고, 게시는 사람 클릭(confirm)
 * 뒤에만 publishAndRecord 로 일어난다.
 * 만들기 검사(없음·건너뜀·캡션 없음·미설정·이미 게시·불확실), 같은 카드 재사용, 5장 상한,
 * confirm: 두 번째 클릭 409, 만료 410, 초안 변경 409, publishAndRecord 인자, 감사, 정지 경고,
 * cancel, 건너뛴 초안의 카드 취소.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resetFakeRedis, type FakeRedis } from './fakeRedis'
import type { SocialPostDraft } from '@/lib/social/types'

const h = vi.hoisted(() => ({
  ref: null as null | FakeRedis,
  drafts: [] as SocialPostDraft[],
  configured: ['threads', 'instagram'] as string[],
  markers: new Map<string, unknown>(),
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
vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: vi.fn(async () => h.drafts),
}))
vi.mock('@/lib/social/publish', () => ({
  publishLockKey: (id: string, p: string) => `social:lock:publish:${id}:${p}`,
  configuredPlatforms: vi.fn(() => h.configured),
  publishAndRecord: vi.fn(),
}))
vi.mock('@/lib/social/publish/marker', () => ({
  readPublishMarkers: vi.fn(async () => h.markers),
  markerMapKey: (id: string, p: string) => `${id}:${p}`,
}))

import { logAdminAction } from '@/lib/auth/adminAudit'
import { publishAndRecord } from '@/lib/social/publish'
import {
  CARD_EXPIRY_MS,
  MAX_PENDING_CARDS_PER_CONVERSATION,
  cancelCard,
  cancelPendingCardsForDraft,
  cardClaimKey,
  cardKey,
  cardViews,
  cardsHandledSince,
  confirmCard,
  createPublishCard,
  isCardId,
  listPendingCards,
  loadCard,
  pausedWarningFromState,
  type PublishCard,
} from '@/lib/social/agent/cards'
import { pauseKey } from '@/lib/social/pause'

const R = () => h.ref!
const NOW = new Date('2026-12-09T17:00:00Z')
const DATE = '2026-12-09'
const ACTOR = { adminEmail: 'admin@example.com', adminUserId: 'admin-1' }

function draft(id: string, over: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id,
    date: DATE,
    locale: 'en',
    category: 'compatibility',
    cardName: id,
    cardImage: '/api/social/card?h=Hook',
    isReversed: false,
    hook: `Hook ${id}`,
    variants: [
      { platform: 'threads', caption: `threads ${id}`, hashtags: ['#astrology'] },
      { platform: 'instagram', caption: `ig ${id}`, hashtags: ['#astrology', '#tarot'] },
    ],
    status: 'pending',
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
    ...over,
  }
}

async function make(over: Partial<Parameters<typeof createPublishCard>[0]> = {}) {
  return createPublishCard({
    conversationId: 'c_0123456789abcdef',
    conversationCardIds: [],
    date: DATE,
    draftId: 'd1',
    platforms: ['threads'],
    createdBy: 'admin@example.com',
    now: NOW,
    ...over,
  })
}

beforeEach(() => {
  resetFakeRedis(R())
  h.drafts = [draft('d1'), draft('d2')]
  h.configured = ['threads', 'instagram']
  h.markers = new Map()
  vi.clearAllMocks()
  vi.mocked(publishAndRecord).mockImplementation(async (d, platforms) => ({
    draft: d,
    results: (platforms ?? []).map((p) => ({
      ok: true,
      platform: p,
      externalId: `x-${p}`,
      url: `https://example.test/${p}`,
    })),
  }))
})

describe('createPublishCard (agent side) — never publishes', () => {
  it('creates a pending card with a preview and a 30-minute expiry', async () => {
    const r = await make({ platforms: ['threads', 'instagram'] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(isCardId(r.card.cardId)).toBe(true)
    expect(r.card).toMatchObject({
      status: 'pending',
      draftId: 'd1',
      platforms: ['instagram', 'threads'],
      draftUpdatedAt: '2026-12-09T10:00:00.000Z',
      expiresAt: new Date(NOW.getTime() + CARD_EXPIRY_MS).toISOString(),
    })
    expect(r.card.preview.threads).toContain('threads d1')
    expect(r.card.preview.instagram).toContain('ig d1')
    // 발행과 같은 이미지 — 기본 카드는 JPEG(fmt=jpg).
    expect(r.card.preview.imageUrl).toBe('/api/social/card?h=Hook&fmt=jpg')
    expect(R().store.has(cardKey(r.card.cardId))).toBe(true)
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('the preview shows what publishing sends: category topic, ≤ 5 IG tags, branded JPEG card', async () => {
    // 오늘 밤 타로 초안 모양 — 태그 7개(#koreanastrology 포함), 카드 아트 WebP.
    h.drafts = [
      draft('d1', {
        category: 'tarot',
        cardName: 'Three of Cups (upright)',
        cardImage: '/images/tarot/three-of-cups.webp',
        hook: 'The Three of Cups toasts everyone.',
        variants: [
          { platform: 'threads', caption: 'three of cups day.', hashtags: ['#koreanastrology'] },
          {
            platform: 'instagram',
            caption: 'Three of Cups.',
            hashtags: [
              '#tarot',
              '#dailytarot',
              '#tarotreading',
              '#tarotcards',
              '#threeofcups',
              '#tarotcommunity',
              '#koreanastrology',
            ],
          },
        ],
      }),
    ]
    const r = await make({ platforms: ['threads', 'instagram'] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.card.preview.threads).toBe('three of cups day.\n\n(topic: Tarot)')
    expect(r.card.preview.instagram).toContain(
      '#tarot #dailytarot #tarotreading #tarotcards #threeofcups'
    )
    expect(r.card.preview.instagram).not.toMatch(/#koreanastrology|#tarotcommunity/)
    const img = new URL(r.card.preview.imageUrl!, 'https://x.test')
    expect(img.pathname).toBe('/api/social/card')
    expect(img.searchParams.get('v')).toBe('tarot')
    expect(img.searchParams.get('fmt')).toBe('jpg')
    expect(r.card.preview.imageUrl!.startsWith('/')).toBe(true)
  })

  it('refuses missing, skipped, caption-less, unconfigured, published and uncertain drafts', async () => {
    expect(await make({ draftId: 'nope' })).toMatchObject({ ok: false, code: 'not_found' })
    h.drafts = [draft('d1', { status: 'rejected' })]
    expect(await make()).toMatchObject({ ok: false, code: 'draft_skipped' })
    h.drafts = [
      draft('d1', {
        variants: [{ platform: 'threads', caption: '', hashtags: [] }],
      }),
    ]
    expect(await make()).toMatchObject({ ok: false, code: 'no_caption' })
    h.drafts = [draft('d1')]
    h.configured = ['instagram']
    expect(await make()).toMatchObject({ ok: false, code: 'not_configured' })
    h.configured = ['threads', 'instagram']
    h.drafts = [
      draft('d1', {
        variants: [{ platform: 'threads', caption: 'c', hashtags: [], externalId: 't1' }],
      }),
    ]
    expect(await make()).toMatchObject({ ok: false, code: 'already_published' })
    h.drafts = [draft('d1')]
    h.markers = new Map([['d1:threads', { at: 'x' }]])
    expect(await make()).toMatchObject({ ok: false, code: 'already_published' })
    h.markers = new Map()
    h.drafts = [
      draft('d1', {
        variants: [{ platform: 'threads', caption: 'c', hashtags: [], publishUncertain: true }],
      }),
    ]
    expect(await make()).toMatchObject({ ok: false, code: 'publish_uncertain' })
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('returns the same pending card for the same draft and platforms', async () => {
    const a = await make()
    if (!a.ok) throw new Error('a')
    const b = await make({ conversationCardIds: [a.card.cardId] })
    expect(b).toMatchObject({ ok: true, existing: true })
    if (b.ok) expect(b.card.cardId).toBe(a.card.cardId)
  })

  it('at most 5 pending cards per conversation', async () => {
    const ids: string[] = []
    h.drafts = Array.from({ length: 6 }, (_, i) => draft(`d${i}`))
    for (let i = 0; i < MAX_PENDING_CARDS_PER_CONVERSATION; i++) {
      const r = await make({ draftId: `d${i}`, conversationCardIds: ids })
      if (!r.ok) throw new Error(String(i))
      ids.push(r.card.cardId)
    }
    expect(await make({ draftId: 'd5', conversationCardIds: ids })).toMatchObject({
      ok: false,
      code: 'card_limit',
    })
  })

  it('reports paused platforms (does not block)', async () => {
    R().store.set(pauseKey('threads'), {
      scope: 'threads',
      until: null,
      reason: '',
      setBy: 'a',
      via: 'button',
      setAt: '',
    })
    const r = await make({ platforms: ['threads', 'instagram'] })
    expect(r).toMatchObject({ ok: true, pausedPlatforms: ['threads'] })
  })

  it('pending cards are listed for the bootstrap', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    const pending = await listPendingCards(NOW)
    expect(pending.map((c) => c.cardId)).toEqual([r.card.cardId])
    expect(await listPendingCards(new Date(NOW.getTime() + CARD_EXPIRY_MS + 1))).toEqual([])
  })
})

describe('confirmCard (human click)', () => {
  it('publishes exactly the card draft and platforms, saves the result, audits', async () => {
    const r = await make({ platforms: ['threads', 'instagram'] })
    if (!r.ok) throw new Error('x')
    const c = await confirmCard(r.card.cardId, ACTOR, NOW)
    expect(c.ok).toBe(true)
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
    const [d, platforms] = vi.mocked(publishAndRecord).mock.calls[0]
    expect(d.id).toBe('d1')
    expect(platforms).toEqual(['instagram', 'threads'])
    if (!c.ok) return
    expect(c.card.status).toBe('published')
    expect(c.card.handledBy).toBe('admin@example.com')
    expect(c.pausedWarning).toBeNull()
    const saved = await loadCard(r.card.cardId)
    expect(saved.ok && saved.card?.status).toBe('published')
    // 처리된 카드는 대화(30일)만큼 남아 다시 열어도 무엇을 승인·게시했는지 보인다
    expect(R().ttls.get(cardKey(r.card.cardId))).toBe(30 * 86400)
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'social.publish_card.confirm',
        targetType: 'social_agent',
        targetId: r.card.cardId,
        success: true,
        metadata: expect.objectContaining({ via: 'button', draftId: 'd1' }),
      })
    )
  })

  it('a second click → 409 already_handled, no second publish', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    await confirmCard(r.card.cardId, ACTOR, NOW)
    const again = await confirmCard(r.card.cardId, ACTOR, NOW)
    expect(again).toMatchObject({ ok: false, status: 409, code: 'already_handled' })
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('two concurrent clicks publish once', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    const [a, b] = await Promise.all([
      confirmCard(r.card.cardId, ACTOR, NOW),
      confirmCard(r.card.cardId, ACTOR, NOW),
    ])
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1)
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('expired → 410 and the card is saved as expired', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    const late = new Date(NOW.getTime() + CARD_EXPIRY_MS + 1000)
    const c = await confirmCard(r.card.cardId, ACTOR, late)
    expect(c).toMatchObject({ ok: false, status: 410, code: 'expired' })
    expect(publishAndRecord).not.toHaveBeenCalled()
    const saved = await loadCard(r.card.cardId)
    expect(saved.ok && saved.card?.status).toBe('expired')
  })

  it('draft changed since the card → 409 draft_changed, card failed, audited', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    h.drafts = [draft('d1', { updatedAt: '2026-12-09T16:59:00.000Z' })]
    const c = await confirmCard(r.card.cardId, ACTOR, NOW)
    expect(c).toMatchObject({ ok: false, status: 409, code: 'draft_changed' })
    expect(publishAndRecord).not.toHaveBeenCalled()
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, errorMessage: 'draft_changed' })
    )
  })

  it('draft skipped or gone → no publish', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    h.drafts = [draft('d1', { status: 'rejected' })]
    expect(await confirmCard(r.card.cardId, ACTOR, NOW)).toMatchObject({
      status: 409,
      code: 'draft_skipped',
    })
    h.drafts = [draft('d2')]
    const r2 = await make({ draftId: 'd2' })
    if (!r2.ok) throw new Error('y')
    h.drafts = []
    expect(await confirmCard(r2.card.cardId, ACTOR, NOW)).toMatchObject({
      status: 404,
      code: 'draft_not_found',
    })
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('a paused platform is published anyway with a Korean warning', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    R().store.set(pauseKey('all'), {
      scope: 'all',
      until: null,
      reason: '',
      setBy: 'a',
      via: 'button',
      setAt: '',
    })
    const c = await confirmCard(r.card.cardId, ACTOR, NOW)
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
    expect(c.ok && c.pausedWarning).toContain('쓰레드 자동 게시 일시정지 중 (전체 정지)')
  })

  it('partial and failed results', async () => {
    vi.mocked(publishAndRecord).mockResolvedValueOnce({
      draft: null,
      results: [
        { ok: true, platform: 'instagram', externalId: 'i' },
        { ok: false, platform: 'threads', error: 'token expired '.repeat(30) },
      ],
    } as never)
    const r = await make({ platforms: ['threads', 'instagram'] })
    if (!r.ok) throw new Error('x')
    const c = await confirmCard(r.card.cardId, ACTOR, NOW)
    expect(c.ok && c.card.status).toBe('partial')
    if (c.ok) expect(c.card.results?.find((x) => x.platform === 'threads')?.error?.length).toBe(200)
  })

  it('a post that may be up already keeps that mark on the card and in the log', async () => {
    vi.mocked(publishAndRecord).mockResolvedValueOnce({
      draft: null,
      results: [
        { ok: false, platform: 'threads', error: 'no answer in time', uncertain: true },
        { ok: false, platform: 'instagram', skipped: 'maybe_posted' },
      ],
    } as never)
    const r = await make({ platforms: ['threads', 'instagram'] })
    if (!r.ok) throw new Error('x')
    const c = await confirmCard(r.card.cardId, ACTOR, NOW)
    if (!c.ok) throw new Error('confirm')
    expect(c.card.results).toEqual([
      { ok: false, platform: 'threads', error: 'no answer in time', uncertain: true },
      { ok: false, platform: 'instagram', skipped: 'maybe_posted' },
    ])
    expect(vi.mocked(logAdminAction).mock.lastCall?.[0]).toMatchObject({
      action: 'social.publish_card.confirm',
      success: false,
      metadata: { results: c.card.results },
    })
  })

  it('unknown or invalid card ids', async () => {
    expect(await confirmCard('k_000000000000', ACTOR, NOW)).toMatchObject({ status: 404 })
    expect(await confirmCard('../../x', ACTOR, NOW)).toMatchObject({ status: 404 })
  })

  it('Redis down → 503, nothing published', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    R().up = false
    expect(await confirmCard(r.card.cardId, ACTOR, NOW)).toMatchObject({ status: 503 })
    expect(publishAndRecord).not.toHaveBeenCalled()
  })
})

describe('cancelCard', () => {
  it('cancels a pending card and audits; then confirm is refused', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    const c = await cancelCard(r.card.cardId, ACTOR, NOW)
    expect(c.ok && c.card.status).toBe('cancelled')
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'social.publish_card.cancel', success: true })
    )
    expect(await confirmCard(r.card.cardId, ACTOR, NOW)).toMatchObject({ status: 409 })
    expect(publishAndRecord).not.toHaveBeenCalled()
  })
})

describe('cancelPendingCardsForDraft (skip_draft)', () => {
  it('cancels the pending cards of that draft only', async () => {
    const a = await make({ draftId: 'd1' })
    const b = await make({ draftId: 'd2' })
    if (!a.ok || !b.ok) throw new Error('x')
    const ids = await cancelPendingCardsForDraft('d1', [], 'agent', 'skipped', NOW)
    expect(ids).toEqual([a.card.cardId])
    expect(R().store.has(cardClaimKey(a.card.cardId))).toBe(true)
    const la = await loadCard(a.card.cardId)
    const lb = await loadCard(b.card.cardId)
    expect(la.ok && la.card?.status).toBe('cancelled')
    expect(lb.ok && lb.card?.status).toBe('pending')
  })
})

describe('views and helpers', () => {
  it('cardViews marks expiry and adds the paused warning only to pending cards', async () => {
    const r = await make()
    if (!r.ok) throw new Error('x')
    R().store.set(pauseKey('threads'), {
      scope: 'threads',
      until: null,
      reason: '',
      setBy: 'a',
      via: 'button',
      setAt: '',
    })
    const [v] = await cardViews([r.card], NOW)
    expect(v.status).toBe('pending')
    expect(v.pausedWarning).toContain('쓰레드')
    const [late] = await cardViews([r.card], new Date(NOW.getTime() + CARD_EXPIRY_MS))
    expect(late.status).toBe('expired')
    expect(late.pausedWarning).toBeNull()
  })

  it('pausedWarningFromState: unreadable state warns too', () => {
    expect(pausedWarningFromState({ readable: false }, ['threads'])).toContain('읽지 못했어요')
    expect(pausedWarningFromState({ readable: true, flags: {} }, ['threads'])).toBeNull()
    expect(pausedWarningFromState({ readable: false }, [])).toBeNull()
    // 게시 전(카드)과 게시 후(손 게시 응답) 문구가 다르다
    expect(pausedWarningFromState({ readable: false }, ['threads'])).toContain(
      '누르면 그대로 나가요'
    )
    expect(pausedWarningFromState({ readable: false }, ['threads'], 'after')).toContain(
      '직접 누른 게시라 그대로 올라갔어요'
    )
  })

  it('cardsHandledSince', () => {
    const base = { status: 'published', handledAt: '2026-12-09T17:10:00.000Z' } as PublishCard
    expect(cardsHandledSince([base, null], '2026-12-09T17:00:00.000Z')).toHaveLength(1)
    expect(cardsHandledSince([base], '2026-12-09T17:20:00.000Z')).toHaveLength(0)
    expect(cardsHandledSince([{ ...base, status: 'pending' }], null)).toHaveLength(0)
  })
})
