/**
 * 게시 확인 카드 라우트 — POST /api/admin/social/agent/cards/[cardId]/confirm · /cancel.
 * 에이전트에서 게시로 가는 유일한 길: 사람이 [지금 게시]를 눌러야만 publishAndRecord 가 불린다.
 * 진짜 미들웨어 + 진짜 cards/draftStore/pause 를 인메모리 Redis 위에서, 게시·감사 DB 는 mock.
 *
 * SPEC §10.1 item 16: 두 번째 클릭 → 409, 만료 → 410, draft_changed → 409,
 * publishAndRecord 는 카드의 초안·플랫폼으로, 감사 기록, 취소, 어드민 아님 → 403, CSRF.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import type { FakeRedis } from '../../../../lib/social/agent/fakeRedis'

const h = vi.hoisted(() => ({ ref: null as null | { up: boolean } }))

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 29,
    reset: Date.now() + 60000,
    limit: 30,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '127.0.0.1') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/cache/redis-cache', async () => {
  const m = await import('../../../../lib/social/agent/fakeRedis')
  const f = m.newFakeRedis()
  h.ref = f
  return m.createFakeRedisModule(f)
})
vi.mock('@/lib/auth/adminAudit', () => ({
  logAdminAction: vi.fn(async () => undefined),
  getAdminActionHistory: vi.fn(async () => []),
}))
vi.mock('@/lib/social/publish', () => ({
  publishLockKey: (id: string, p: string) => `social:lock:publish:${id}:${p}`,
  autoPublishLocales: vi.fn(() => ['en']),
  configuredPlatforms: vi.fn(() => ['threads', 'instagram']),
  publishAndRecord: vi.fn(),
}))

import { POST as confirmPOST } from '@/app/api/admin/social/agent/cards/[cardId]/confirm/route'
import { POST as cancelPOST } from '@/app/api/admin/social/agent/cards/[cardId]/cancel/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { csrfGuard } from '@/lib/security/csrf'
import { logAdminAction } from '@/lib/auth/adminAudit'
import { publishAndRecord } from '@/lib/social/publish'
import { saveDrafts, getDrafts } from '@/lib/social/draftStore'
import { setPause } from '@/lib/social/pause'
import { cardKey, createPublishCard, type PublishCard } from '@/lib/social/agent/cards'
import type { SocialPostDraft } from '@/lib/social/types'

const R = () => h.ref as unknown as FakeRedis
const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const DATE = '2026-12-09'
const CONV = 'c_0123456789abcdef'

function draft(id: string, over: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id,
    date: DATE,
    locale: 'en',
    category: 'compatibility',
    angle: 'A',
    cardName: id,
    cardImage: '/api/social/card?h=Hook',
    isReversed: false,
    hook: 'A hook that fits.',
    variants: [
      { platform: 'threads', caption: 'Threads caption.', hashtags: ['#astrology'] },
      {
        platform: 'instagram',
        caption: 'Instagram caption.',
        hashtags: ['#koreanastrology', '#astrology', '#horoscope', '#zodiacsigns', '#tarot'],
      },
    ],
    status: 'pending',
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
    ...over,
  }
}

function req(cardId: string, action: 'confirm' | 'cancel'): NextRequest {
  return new NextRequest(
    new URL(`http://localhost:3000/api/admin/social/agent/cards/${cardId}/${action}`),
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }
  )
}
const confirm = (cardId: string) =>
  confirmPOST(req(cardId, 'confirm'), { params: Promise.resolve({ cardId }) })
const cancel = (cardId: string) =>
  cancelPOST(req(cardId, 'cancel'), { params: Promise.resolve({ cardId }) })

async function makeCard(
  platforms: Array<'threads' | 'instagram'> = ['threads'],
  now = new Date()
): Promise<PublishCard> {
  const r = await createPublishCard({
    conversationId: CONV,
    conversationCardIds: [],
    date: DATE,
    draftId: 'd1',
    platforms,
    createdBy: 'admin@example.com',
    now,
  })
  if (!r.ok) throw new Error(r.code)
  return r.card
}

const auditRows = () => vi.mocked(logAdminAction).mock.calls.map((c) => c[0])

beforeEach(async () => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
  vi.clearAllMocks()
  vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
  vi.mocked(csrfGuard).mockReturnValue(null)
  vi.mocked(publishAndRecord).mockImplementation(
    async (_d, platforms) =>
      ({
        results: platforms.map((p) => ({
          platform: p,
          ok: true,
          url: `https://example.com/${p}/1`,
        })),
      }) as never
  )
  expect(await saveDrafts(DATE, [draft('d1')])).toBe(true)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('POST /cards/[cardId]/confirm', () => {
  it('publishes the card draft on its platforms, marks it published and writes the audit row', async () => {
    const card = await makeCard(['instagram', 'threads'])
    expect(publishAndRecord).not.toHaveBeenCalled() // 카드를 만드는 것만으로는 게시하지 않는다
    const res = await confirm(card.cardId)
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.card).toMatchObject({ cardId: card.cardId, status: 'published' })
    expect(data.pausedWarning).toBeNull()
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
    const [d, platforms] = vi.mocked(publishAndRecord).mock.calls[0]
    expect(d.id).toBe('d1')
    expect(d.updatedAt).toBe(card.draftUpdatedAt)
    expect(platforms).toEqual(['instagram', 'threads'])
    const row = auditRows().find((r) => r.action === 'social.publish_card.confirm')
    expect(row).toMatchObject({
      adminEmail: 'admin@example.com',
      adminUserId: 'admin-1',
      targetType: 'social_agent',
      targetId: card.cardId,
      success: true,
    })
    expect(row?.metadata).toMatchObject({
      via: 'button',
      draftId: 'd1',
      platforms: ['instagram', 'threads'],
    })
    expect((R().store.get(cardKey(card.cardId)) as PublishCard).status).toBe('published')
  })

  it('a second click → 409 already_handled, published once', async () => {
    const card = await makeCard()
    expect((await confirm(card.cardId)).status).toBe(200)
    const again = await confirm(card.cardId)
    expect(again.status).toBe(409)
    expect((await again.json()).error.code).toBe('already_handled')
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('a second click while the first is still publishing → 409, published once', async () => {
    // 첫 클릭을 게시 중에 붙잡아 두고 두 번째 클릭을 보낸다 (동시 클릭의 실제 경합 구간).
    // 두 요청을 같은 틱에 시작하지 않는 이유: 미들웨어의 동적 import('@/lib/auth/admin') 가
    // 같은 틱 동시 요청에서 vitest mock 을 우회하는 경우가 있다(테스트 하네스 문제, 제품 무관).
    const card = await makeCard()
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    vi.mocked(publishAndRecord).mockImplementationOnce(async (_d, platforms) => {
      await gate
      return { results: platforms.map((p) => ({ platform: p, ok: true })) } as never
    })
    const first = confirm(card.cardId)
    await vi.waitFor(() => expect(publishAndRecord).toHaveBeenCalledTimes(1))
    const second = await confirm(card.cardId)
    expect(second.status).toBe(409)
    expect((await second.json()).error.code).toBe('already_handled')
    release()
    expect((await first).status).toBe(200)
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('an expired card (30 min) → 410 expired, nothing published', async () => {
    const card = await makeCard(['threads'], new Date(Date.now() - 31 * 60_000))
    const res = await confirm(card.cardId)
    expect(res.status).toBe(410)
    const body = await res.json()
    expect(body.error.code).toBe('expired')
    expect(body.error.details.card.status).toBe('expired')
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('the draft changed after the card → 409 draft_changed, nothing published, failure audited', async () => {
    const card = await makeCard()
    await saveDrafts(DATE, [
      draft('d1', { hook: 'Edited hook.', updatedAt: '2026-12-09T11:00:00.000Z' }),
    ])
    const res = await confirm(card.cardId)
    expect(res.status).toBe(409)
    expect((await res.json()).error.code).toBe('draft_changed')
    expect(publishAndRecord).not.toHaveBeenCalled()
    expect(auditRows().find((r) => r.action === 'social.publish_card.confirm')).toMatchObject({
      success: false,
      errorMessage: 'draft_changed',
    })
  })

  it('a skipped draft → 409 draft_skipped; a missing draft → 404 draft_not_found', async () => {
    const card = await makeCard()
    await saveDrafts(DATE, [draft('d1', { status: 'rejected' })])
    const res = await confirm(card.cardId)
    expect(res.status).toBe(409)
    expect((await res.json()).error.code).toBe('draft_skipped')
    await saveDrafts(DATE, [draft('d1')])
    const card2 = await makeCard()
    await saveDrafts(DATE, [])
    const gone = await confirm(card2.cardId)
    expect(gone.status).toBe(404)
    expect((await gone.json()).error.code).toBe('draft_not_found')
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('pause does not block a human click — publishes with a pausedWarning', async () => {
    const card = await makeCard()
    expect(
      (await setPause({ scope: 'threads', until: null, reason: '', setBy: 'a', via: 'button' })).ok
    ).toBe(true)
    const res = await confirm(card.cardId)
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(typeof data.pausedWarning).toBe('string')
    expect(data.pausedWarning.length).toBeGreaterThan(0)
    expect(publishAndRecord).toHaveBeenCalledTimes(1)
  })

  it('unknown / malformed card id → 404; Redis down → 503', async () => {
    expect((await confirm('k_000000000000')).status).toBe(404)
    expect((await confirm('../x')).status).toBe(404)
    const card = await makeCard()
    R().up = false
    const res = await confirm(card.cardId)
    expect(res.status).toBe(503)
    expect(publishAndRecord).not.toHaveBeenCalled()
  })

  it('non-admin → 403, CSRF failure → 403; neither publishes nor claims the card', async () => {
    const card = await makeCard()
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    expect((await confirm(card.cardId)).status).toBe(403)
    vi.mocked(isAdminUser).mockResolvedValue(true as never)
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VITEST', 'false')
    vi.mocked(csrfGuard).mockReturnValue(
      new Response(JSON.stringify({ error: 'csrf_validation_failed' }), { status: 403 }) as never
    )
    const res = await confirm(card.cardId)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'csrf_validation_failed' })
    expect(publishAndRecord).not.toHaveBeenCalled()
    expect((R().store.get(cardKey(card.cardId)) as PublishCard).status).toBe('pending')
    vi.unstubAllEnvs()
    vi.mocked(csrfGuard).mockReturnValue(null)
    expect((await confirm(card.cardId)).status).toBe(200) // 클레임이 남지 않았다
  })
})

describe('POST /cards/[cardId]/cancel', () => {
  it('cancels without publishing, audits, and a later confirm → 409', async () => {
    const card = await makeCard()
    const res = await cancel(card.cardId)
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.card.status).toBe('cancelled')
    expect(data.pausedWarning).toBeNull()
    expect(auditRows().find((r) => r.action === 'social.publish_card.cancel')).toMatchObject({
      targetId: card.cardId,
      success: true,
    })
    const after = await confirm(card.cardId)
    expect(after.status).toBe(409)
    expect(publishAndRecord).not.toHaveBeenCalled()
    expect((await getDrafts(DATE))[0].status).toBe('pending') // 초안은 그대로
  })

  it('cancel after confirm → 409; non-admin → 403', async () => {
    const card = await makeCard()
    await confirm(card.cardId)
    expect((await cancel(card.cardId)).status).toBe(409)
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    const card2 = await makeCard(['instagram'])
    expect((await cancel(card2.cardId)).status).toBe(403)
  })
})
