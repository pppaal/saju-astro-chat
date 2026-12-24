// src/lib/social/agent/cards.ts
//
// 게시 확인 카드 — 에이전트가 게시에 닿는 유일한 길. 에이전트(request_publish_now)는 카드를
// *만들기만* 하고, 실제 게시는 어드민이 카드의 [지금 게시]를 눌러 confirm 라우트가
// publishAndRecord 를 부를 때만 일어난다. 이 파일의 createPublishCard 는 게시 함수를 부르지 않는다.
//
//   social:agent:card:{cardId}        카드 JSON                 TTL 2일(대기) → 처리되면 30일(대화와 같게)
//   social:agent:card-claim:{cardId}  처리한 어드민(cacheSetNx)  TTL 2일 — 두 번 클릭·확인/취소 경합 차단
//   social:agent:cards:recent         최근 카드 목록(대기 카드 조회·건너뛴 초안의 카드 취소용) TTL 2일
//
// confirm 은 대화 문서를 건드리지 않는다(진행 중인 턴과 락 경합 없음). 대화 보기는 카드 키에서
// 상태를 읽고, 다음 턴의 facts 가 모델에게 결과를 알린다.
//
// "본 그대로" 보장: confirm 은 카드의 draftUpdatedAt 을 publishAndRecord 에 넘기고, 발행은
// 플랫폼마다 락 안에서 다시 읽은 초안이 그 스냅샷과 다르거나 건너뛴 초안이면 올리지 않는다
// (첫 플랫폼을 올리는 사이 에이전트가 초안을 고쳐도 두 번째 플랫폼은 못 본 글을 올리지 않는다).
// 반대쪽으로 edit_draft·skip_draft 는 그 초안의 발행이 진행 중이면(draftPublishInProgress) 거절한다.

import { cacheDel, cacheGetManyResult, cacheSetNx, cacheSetResult } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { getDrafts } from '@/lib/social/draftStore'
import { readPauseState, effectivePause, type PauseState } from '@/lib/social/pause'
import { configuredPlatforms, publishAndRecord, publishLockKey } from '@/lib/social/publish'
import { buildPublishInput, publishCardImage } from '@/lib/social/publish/input'
import { markerMapKey, readPublishMarkers } from '@/lib/social/publish/marker'
import { composeText, composeTextForThreads } from '@/lib/social/publish/types'
import type { SocialPostDraft } from '@/lib/social/types'
import { auditAgentAction, type AuditActor } from './audit'
import type { PublishCardStatus, PublishCardView } from './contract'
import { CONV_TTL_SECONDS } from './store'
import { shortEtAdmin, shortId } from './view'

export type CardPlatform = 'threads' | 'instagram'

export const CARD_TTL_SECONDS = 2 * 86400
/** 처리된(대기 아님) 카드 — 대화(30일)를 다시 열어도 결과가 보이게 대화와 같은 TTL. */
export const RESOLVED_CARD_TTL_SECONDS = CONV_TTL_SECONDS
export const CARD_EXPIRY_MS = 30 * 60_000
export const MAX_PENDING_CARDS_PER_CONVERSATION = 5
const RECENT_MAX = 50
const RECENT_LOCK_TTL_SECONDS = 10
const RECENT_LOCK_TRIES = 3
const RECENT_LOCK_WAIT_MS = 200

export const cardKey = (id: string) => `social:agent:card:${id}`
export const cardClaimKey = (id: string) => `social:agent:card-claim:${id}`
export const RECENT_CARDS_KEY = 'social:agent:cards:recent'
const RECENT_CARDS_LOCK_KEY = 'social:agent:lock:cards'

const CARD_ID_RE = /^k_[0-9a-f]{12}$/
export function isCardId(v: unknown): v is string {
  return typeof v === 'string' && CARD_ID_RE.test(v)
}

export interface CardResult {
  platform: CardPlatform
  ok: boolean
  url?: string
  error?: string
  skipped?: string
  /** 실패로 왔지만 올라갔을 수 있다 — 화면이 다시 누르라고 하지 않는다. */
  uncertain?: boolean
}

export interface PublishCard {
  cardId: string
  conversationId: string
  draftId: string
  date: string
  platforms: CardPlatform[]
  draftUpdatedAt: string
  hook: string
  preview: { threads?: string; instagram?: string; imageUrl?: string }
  status: PublishCardStatus
  createdAt: string
  expiresAt: string
  createdBy: string
  results?: CardResult[]
  handledBy?: string
  handledAt?: string
  /** 취소 사유(건너뛴 초안 등) — 어드민용 */
  cancelReason?: string
}

interface RecentEntry {
  cardId: string
  draftId: string
  conversationId: string
  createdAt: string
}

// ---------------------------------------------------------------------------
// 정지 경고 (막지 않는다)

/**
 * 요청한 플랫폼 중 정지된 게 있으면 한국어 경고. 상태를 못 읽어도 경고.
 * when 'before' = 누르기 전 카드 경고, 'after' = 이미 손으로 게시한 뒤의 안내(수동 발행 라우트).
 */
export function pausedWarningFromState(
  state: PauseState,
  platforms: readonly CardPlatform[],
  when: 'before' | 'after' = 'before'
): string | null {
  if (platforms.length === 0) return null
  const tail =
    when === 'before' ? '이 게시는 누르면 그대로 나가요.' : '직접 누른 게시라 그대로 올라갔어요.'
  if (!state.readable) {
    return `일시정지 상태를 읽지 못했어요 — 자동 게시는 멈춘 것으로 처리 중이에요. ${tail}`
  }
  const parts: string[] = []
  for (const p of platforms) {
    const e = effectivePause(state, p)
    if (!e.paused) continue
    const name = p === 'threads' ? '쓰레드' : '인스타그램'
    const by = e.by === 'all' ? ' (전체 정지)' : ''
    const until = e.until ? ` · ${shortEtAdmin(e.until)}까지` : ' · 해제할 때까지'
    parts.push(`${name} 자동 게시 일시정지 중${by}${until}`)
  }
  if (parts.length === 0) return null
  return `${parts.join(' / ')}. ${tail}`
}

export async function pausedWarningFor(
  platforms: readonly CardPlatform[],
  now: Date = new Date(),
  when: 'before' | 'after' = 'before'
): Promise<string | null> {
  if (platforms.length === 0) return null
  try {
    return pausedWarningFromState(await readPauseState(now), platforms, when)
  } catch {
    return pausedWarningFromState({ readable: false }, platforms, when)
  }
}

// ---------------------------------------------------------------------------
// 읽기

function asCard(raw: unknown): PublishCard | null {
  let v: unknown = raw
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return null
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const c = v as Partial<PublishCard>
  if (!isCardId(c.cardId) || typeof c.draftId !== 'string' || !Array.isArray(c.platforms))
    return null
  return c as PublishCard
}

export type CardsLoad = { ok: true; cards: Array<PublishCard | null> } | { ok: false }

/** 여러 카드 (mget — L1 우회). 순서 유지, 없으면 null. */
export async function loadCards(ids: readonly string[]): Promise<CardsLoad> {
  const valid = ids.filter(isCardId)
  if (valid.length === 0) return { ok: true, cards: ids.map(() => null) }
  const res = await cacheGetManyResult<unknown>(valid.map(cardKey))
  if (!res.hit || !Array.isArray(res.data)) return { ok: false }
  const byId = new Map<string, PublishCard | null>()
  valid.forEach((id, i) => byId.set(id, asCard(res.data?.[i])))
  return { ok: true, cards: ids.map((id) => byId.get(id) ?? null) }
}

export async function loadCard(
  id: string
): Promise<{ ok: true; card: PublishCard | null } | { ok: false }> {
  const r = await loadCards([id])
  return r.ok ? { ok: true, card: r.cards[0] } : { ok: false }
}

/** 보기 상태 — 대기 중인데 기한이 지났으면 expired 로 보인다. */
export function effectiveCardStatus(card: PublishCard, now: Date = new Date()): PublishCardStatus {
  if (card.status === 'pending' && Date.parse(card.expiresAt) <= now.getTime()) return 'expired'
  return card.status
}

export function toCardView(
  card: PublishCard,
  pause: PauseState | null,
  now: Date = new Date()
): PublishCardView {
  const status = effectiveCardStatus(card, now)
  return {
    cardId: card.cardId,
    conversationId: card.conversationId,
    draftId: card.draftId,
    date: card.date,
    platforms: [...card.platforms],
    hook: card.hook,
    preview: { ...card.preview },
    status,
    createdAt: card.createdAt,
    expiresAt: card.expiresAt,
    createdBy: card.createdBy,
    pausedWarning:
      status === 'pending' && pause ? pausedWarningFromState(pause, card.platforms) : null,
    ...(card.results ? { results: card.results.map((r) => ({ ...r })) } : {}),
    ...(card.handledBy ? { handledBy: card.handledBy } : {}),
    ...(card.handledAt ? { handledAt: card.handledAt } : {}),
  }
}

/** 여러 카드 보기 — 정지 상태는 한 번만 읽는다. */
export async function cardViews(
  cards: readonly PublishCard[],
  now: Date = new Date()
): Promise<PublishCardView[]> {
  if (cards.length === 0) return []
  const needPause = cards.some((c) => effectiveCardStatus(c, now) === 'pending')
  let pause: PauseState | null = null
  if (needPause) {
    try {
      pause = await readPauseState(now)
    } catch {
      pause = { readable: false }
    }
  }
  return cards.map((c) => toCardView(c, pause, now))
}

async function readRecent(): Promise<RecentEntry[] | null> {
  const res = await cacheGetManyResult<unknown>([RECENT_CARDS_KEY])
  if (!res.hit || !Array.isArray(res.data)) return null
  let v: unknown = res.data[0]
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      v = null
    }
  }
  if (!Array.isArray(v)) return []
  return v.filter(
    (e): e is RecentEntry =>
      !!e &&
      typeof e === 'object' &&
      isCardId((e as RecentEntry).cardId) &&
      typeof (e as RecentEntry).draftId === 'string'
  )
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function addRecent(entry: RecentEntry): Promise<void> {
  let held = false
  for (let i = 0; i < RECENT_LOCK_TRIES; i++) {
    const got = await cacheSetNx(RECENT_CARDS_LOCK_KEY, entry.cardId, RECENT_LOCK_TTL_SECONDS)
    if (got === true) {
      held = true
      break
    }
    if (got === null) return
    if (i < RECENT_LOCK_TRIES - 1) await sleep(RECENT_LOCK_WAIT_MS)
  }
  if (!held) {
    logger.warn('[social/agent/cards] recent-cards index busy — entry skipped', {
      cardId: entry.cardId,
    })
    return
  }
  try {
    const cur = await readRecent()
    if (cur === null) return
    const next = [entry, ...cur.filter((e) => e.cardId !== entry.cardId)].slice(0, RECENT_MAX)
    await cacheSetResult(RECENT_CARDS_KEY, next, CARD_TTL_SECONDS)
  } finally {
    await cacheDel(RECENT_CARDS_LOCK_KEY)
  }
}

/** 모든 대화의 대기 카드 (부트스트랩). */
export async function listPendingCards(now: Date = new Date()): Promise<PublishCard[]> {
  const recent = await readRecent()
  if (!recent || recent.length === 0) return []
  const loaded = await loadCards(recent.map((e) => e.cardId))
  if (!loaded.ok) return []
  return loaded.cards.filter(
    (c): c is PublishCard => !!c && effectiveCardStatus(c, now) === 'pending'
  )
}

// ---------------------------------------------------------------------------
// 만들기 (request_publish_now) — 게시 함수는 부르지 않는다.

function variantOf(d: SocialPostDraft, p: CardPlatform) {
  return d.variants.find((v) => v.platform === p)
}

function previewFor(
  d: SocialPostDraft,
  platforms: readonly CardPlatform[]
): PublishCard['preview'] {
  const preview: PublishCard['preview'] = {}
  for (const p of platforms) {
    const v = variantOf(d, p)
    if (!v) continue
    // 발행과 같은 조립(publish/input.buildPublishInput) — 어드민이 승인하는 글·태그·토픽이 곧
    // 나가는 것. Threads 는 태그를 본문에 넣지 않고 카테고리 고정 토픽으로, IG 는 ≤ 5개 태그.
    const input = buildPublishInput(d, v, p)
    if (p === 'threads') {
      const { text } = composeTextForThreads({ caption: input.caption, hashtags: [] })
      const topic = input.topicTag ? `\n\n(topic: ${input.topicTag})` : ''
      preview.threads = `${text}${topic}`
    } else {
      preview.instagram = composeText({ caption: input.caption, hashtags: input.hashtags })
    }
  }
  // 단일 이미지 게시에 실리는 카드(JPEG·타로는 브랜디드 카드). 같은 출처 상대 경로 그대로.
  const image = publishCardImage(d)
  if (image) preview.imageUrl = image
  return preview
}

export type CreateCardResult =
  | { ok: true; card: PublishCard; existing: boolean; pausedPlatforms: CardPlatform[] }
  | { ok: false; code: string; message: string; details?: Record<string, unknown> }

export async function createPublishCard(input: {
  conversationId: string
  conversationCardIds: readonly string[]
  date: string
  draftId: string
  platforms: CardPlatform[]
  createdBy: string
  now?: Date
}): Promise<CreateCardResult> {
  const now = input.now ?? new Date()
  const platforms = [...new Set(input.platforms)].sort() as CardPlatform[]
  const draft = (await getDrafts(input.date)).find((d) => d.id === input.draftId)
  if (!draft)
    return { ok: false, code: 'not_found', message: 'No draft with this id on this date.' }
  if (draft.status === 'rejected') {
    return { ok: false, code: 'draft_skipped', message: 'The draft is skipped. Restore it first.' }
  }
  const configured = new Set(configuredPlatforms())
  const markers = await readPublishMarkers([draft], platforms)
  for (const p of platforms) {
    const v = variantOf(draft, p)
    if (!v || !v.caption) {
      return {
        ok: false,
        code: 'no_caption',
        message: `The draft has no ${p} text.`,
        details: { platform: p },
      }
    }
    if (!configured.has(p)) {
      return {
        ok: false,
        code: 'not_configured',
        message: `${p} publishing is not configured.`,
        details: { platform: p },
      }
    }
    if (v.publishedUrl || v.externalId || v.publishedAt || markers.has(markerMapKey(draft.id, p))) {
      return {
        ok: false,
        code: 'already_published',
        message: `Already published on ${p}.`,
        details: { platform: p },
      }
    }
    if (v.publishUncertain) {
      return {
        ok: false,
        code: 'publish_uncertain',
        message: `The previous ${p} attempt has an unknown result. An admin must check the account first.`,
        details: { platform: p },
      }
    }
  }

  // 이 대화의 대기 카드 — 같은 초안·플랫폼이면 그대로 돌려준다, 5장 넘으면 거절.
  const existing = await loadCards(input.conversationCardIds)
  if (!existing.ok)
    return { ok: false, code: 'redis_unavailable', message: 'Card storage is unavailable.' }
  const pending = existing.cards.filter(
    (c): c is PublishCard => !!c && effectiveCardStatus(c, now) === 'pending'
  )
  const same = pending.find(
    (c) =>
      c.draftId === draft.id &&
      c.date === input.date &&
      c.platforms.join(',') === platforms.join(',')
  )
  const pausedPlatforms = await pausedPlatformsFor(platforms, now)
  if (same && same.draftUpdatedAt === draft.updatedAt) {
    return { ok: true, card: same, existing: true, pausedPlatforms }
  }
  if (pending.length >= MAX_PENDING_CARDS_PER_CONVERSATION) {
    return {
      ok: false,
      code: 'card_limit',
      message: `At most ${MAX_PENDING_CARDS_PER_CONVERSATION} pending cards per conversation. Ask the admin to handle or cancel one.`,
    }
  }

  const card: PublishCard = {
    cardId: shortId('k_', 12),
    conversationId: input.conversationId,
    draftId: draft.id,
    date: input.date,
    platforms,
    draftUpdatedAt: draft.updatedAt,
    hook: draft.hook,
    preview: previewFor(draft, platforms),
    status: 'pending',
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + CARD_EXPIRY_MS).toISOString(),
    createdBy: input.createdBy,
  }
  const w = await cacheSetResult(cardKey(card.cardId), card, CARD_TTL_SECONDS)
  if (!w.ok)
    return { ok: false, code: 'redis_unavailable', message: 'The card could not be saved.' }
  await addRecent({
    cardId: card.cardId,
    draftId: card.draftId,
    conversationId: card.conversationId,
    createdAt: card.createdAt,
  })
  return { ok: true, card, existing: false, pausedPlatforms }
}

async function pausedPlatformsFor(
  platforms: readonly CardPlatform[],
  now: Date
): Promise<CardPlatform[]> {
  let state: PauseState
  try {
    state = await readPauseState(now)
  } catch {
    state = { readable: false }
  }
  return platforms.filter((p) => effectivePause(state, p).paused)
}

// ---------------------------------------------------------------------------
// 확인·취소 (사람 클릭)

export type CardActionResult =
  | { ok: true; card: PublishCard; pausedWarning: string | null }
  | { ok: false; status: 404 | 409 | 410 | 503; code: string; message: string; card?: PublishCard }

async function saveCard(card: PublishCard): Promise<boolean> {
  const ttl = card.status === 'pending' ? CARD_TTL_SECONDS : RESOLVED_CARD_TTL_SECONDS
  const w = await cacheSetResult(cardKey(card.cardId), card, ttl)
  if (!w.ok) logger.error('[social/agent/cards] card write failed', { cardId: card.cardId })
  return w.ok
}

async function claimCard(cardId: string, adminEmail: string): Promise<CardActionResult | null> {
  const claim = await cacheSetNx(cardClaimKey(cardId), adminEmail || 'unknown', CARD_TTL_SECONDS)
  if (claim === false) {
    return { ok: false, status: 409, code: 'already_handled', message: '이미 처리된 카드예요.' }
  }
  if (claim === null) {
    return { ok: false, status: 503, code: 'redis_unavailable', message: '저장소에 닿지 못했어요.' }
  }
  return null
}

/** 카드를 클레임하고 읽는다 — 대기 중이고 기한 안이어야 한다. */
async function claimPending(
  cardId: string,
  actor: AuditActor,
  now: Date
): Promise<{ ok: true; card: PublishCard } | Extract<CardActionResult, { ok: false }>> {
  if (!isCardId(cardId)) {
    return { ok: false, status: 404, code: 'not_found', message: '카드를 찾지 못했어요.' }
  }
  const denied = await claimCard(cardId, actor.adminEmail)
  if (denied && !denied.ok) return denied
  const loaded = await loadCard(cardId)
  if (!loaded.ok) {
    await cacheDel(cardClaimKey(cardId))
    return { ok: false, status: 503, code: 'redis_unavailable', message: '저장소에 닿지 못했어요.' }
  }
  const card = loaded.card
  if (!card) return { ok: false, status: 404, code: 'not_found', message: '카드를 찾지 못했어요.' }
  if (card.status !== 'pending') {
    return {
      ok: false,
      status: 409,
      code: 'already_handled',
      message: '이미 처리된 카드예요.',
      card,
    }
  }
  if (Date.parse(card.expiresAt) <= now.getTime()) {
    const expired: PublishCard = { ...card, status: 'expired', handledAt: now.toISOString() }
    await saveCard(expired)
    return {
      ok: false,
      status: 410,
      code: 'expired',
      message: '30분이 지나 만료된 카드예요.',
      card: expired,
    }
  }
  return { ok: true, card }
}

/**
 * [지금 게시] — 사람 클릭 뒤에만 부른다(라우트). 보이던 그대로가 나가도록 초안이 바뀌었으면 거절.
 * 게시는 어드민 발행 라우트·크론과 같은 publishAndRecord (락·마커로 중복 게시 차단).
 */
export async function confirmCard(
  cardId: string,
  actor: AuditActor,
  now: Date = new Date()
): Promise<CardActionResult> {
  const claimed = await claimPending(cardId, actor, now)
  if (!claimed.ok) return claimed
  const card = claimed.card

  const fail = async (
    status: 404 | 409,
    code: string,
    message: string
  ): Promise<CardActionResult> => {
    const failed: PublishCard = {
      ...card,
      status: 'failed',
      results: card.platforms.map((platform) => ({ platform, ok: false, error: code })),
      handledBy: actor.adminEmail,
      handledAt: now.toISOString(),
    }
    await saveCard(failed)
    await auditAgentAction({
      ctx: actor,
      action: 'social.publish_card.confirm',
      targetId: card.cardId,
      via: 'button',
      success: false,
      metadata: {
        conversationId: card.conversationId,
        draftId: card.draftId,
        date: card.date,
        platforms: card.platforms,
        results: failed.results,
      },
      errorMessage: code,
    })
    return { ok: false, status, code, message, card: failed }
  }

  const draft = (await getDrafts(card.date)).find((d) => d.id === card.draftId)
  if (!draft) return fail(404, 'draft_not_found', '초안을 찾지 못했어요.')
  if (draft.status === 'rejected')
    return fail(409, 'draft_skipped', '건너뛴 초안이라 게시하지 않았어요.')
  if (draft.updatedAt !== card.draftUpdatedAt) {
    return fail(409, 'draft_changed', '그사이 초안이 바뀌었어요. AI 비서에게 다시 말해 주세요.')
  }

  // 응답은 게시가 끝난 뒤 보이므로 과거형 문구.
  const pausedWarning = await pausedWarningFor(card.platforms, now, 'after')
  // 카드 스냅샷을 넘긴다 — 플랫폼마다 락 안의 최신 초안이 이 스냅샷이어야 올린다.
  const { results } = await publishAndRecord(draft, card.platforms, {
    expectUpdatedAt: card.draftUpdatedAt,
  })
  const cardResults: CardResult[] = results
    .filter(
      (r): r is typeof r & { platform: CardPlatform } =>
        r.platform === 'threads' || r.platform === 'instagram'
    )
    .map((r) => ({
      platform: r.platform,
      ok: r.ok,
      ...(r.url ? { url: r.url } : {}),
      ...(r.error ? { error: r.error.slice(0, 200) } : {}),
      ...(r.skipped ? { skipped: r.skipped } : {}),
      ...(r.uncertain ? { uncertain: true } : {}),
    }))
  const okCount = cardResults.filter((r) => r.ok).length
  const status: PublishCardStatus =
    okCount === card.platforms.length && okCount > 0
      ? 'published'
      : okCount > 0
        ? 'partial'
        : 'failed'
  const done: PublishCard = {
    ...card,
    status,
    results: cardResults,
    handledBy: actor.adminEmail,
    handledAt: new Date().toISOString(),
  }
  await saveCard(done)
  await auditAgentAction({
    ctx: actor,
    action: 'social.publish_card.confirm',
    targetId: card.cardId,
    via: 'button',
    success: okCount > 0,
    metadata: {
      conversationId: card.conversationId,
      draftId: card.draftId,
      date: card.date,
      platforms: card.platforms,
      results: cardResults,
    },
  })
  logger.info('[social/agent/cards] card confirmed', {
    cardId: card.cardId,
    status,
    results: cardResults.map((r) => ({ p: r.platform, ok: r.ok, skipped: r.skipped })),
  })
  return { ok: true, card: done, pausedWarning }
}

/** [취소] — 사람 클릭. */
export async function cancelCard(
  cardId: string,
  actor: AuditActor,
  now: Date = new Date()
): Promise<CardActionResult> {
  const claimed = await claimPending(cardId, actor, now)
  if (!claimed.ok) return claimed
  const cancelled: PublishCard = {
    ...claimed.card,
    status: 'cancelled',
    handledBy: actor.adminEmail,
    handledAt: now.toISOString(),
  }
  if (!(await saveCard(cancelled))) {
    await cacheDel(cardClaimKey(cardId))
    return { ok: false, status: 503, code: 'redis_unavailable', message: '저장하지 못했어요.' }
  }
  await auditAgentAction({
    ctx: actor,
    action: 'social.publish_card.cancel',
    targetId: cardId,
    via: 'button',
    success: true,
    metadata: {
      conversationId: cancelled.conversationId,
      draftId: cancelled.draftId,
      date: cancelled.date,
      platforms: cancelled.platforms,
    },
  })
  return { ok: true, card: cancelled, pausedWarning: null }
}

/**
 * 이 초안의 발행이 지금 진행 중인가 — 발행 락(초안×플랫폼)이 있거나, 클레임됐는데 아직 대기
 * 상태인 확인 카드(누른 직후 ~ 결과 저장 전)가 있으면 true. 읽지 못하면 null(호출자가 거절).
 */
export async function draftPublishInProgress(draftId: string): Promise<boolean | null> {
  const locks = await cacheGetManyResult<unknown>([
    publishLockKey(draftId, 'threads'),
    publishLockKey(draftId, 'instagram'),
  ])
  if (!locks.hit || !Array.isArray(locks.data)) return null
  if (locks.data.some((v) => v !== null && v !== undefined)) return true
  const recent = await readRecent()
  if (recent === null) return null
  const ids = recent.filter((e) => e.draftId === draftId).map((e) => e.cardId)
  if (ids.length === 0) return false
  const [loaded, claims] = await Promise.all([
    loadCards(ids),
    cacheGetManyResult<unknown>(ids.map(cardClaimKey)),
  ])
  if (!loaded.ok || !claims.hit || !Array.isArray(claims.data)) return null
  return loaded.cards.some((c, i) => {
    const claimed = claims.data?.[i] !== null && claims.data?.[i] !== undefined
    return !!c && c.status === 'pending' && claimed
  })
}

/** skip_draft — 그 초안의 대기 카드를 취소한다(이 대화 + 최근 목록). 취소한 카드 id. */
export async function cancelPendingCardsForDraft(
  draftId: string,
  extraCardIds: readonly string[],
  by: string,
  reason: string,
  now: Date = new Date()
): Promise<string[]> {
  const recent = (await readRecent()) ?? []
  const ids = [
    ...new Set([
      ...extraCardIds,
      ...recent.filter((e) => e.draftId === draftId).map((e) => e.cardId),
    ]),
  ]
  if (ids.length === 0) return []
  const loaded = await loadCards(ids)
  if (!loaded.ok) return []
  const out: string[] = []
  for (const c of loaded.cards) {
    if (!c || c.draftId !== draftId || effectiveCardStatus(c, now) !== 'pending') continue
    const claim = await cacheSetNx(cardClaimKey(c.cardId), by || 'agent', CARD_TTL_SECONDS)
    if (claim !== true) continue
    const cancelled: PublishCard = {
      ...c,
      status: 'cancelled',
      handledBy: by,
      handledAt: now.toISOString(),
      cancelReason: reason,
    }
    if (await saveCard(cancelled)) out.push(c.cardId)
  }
  return out
}

/** facts 용 — lastFactsAt 이후에 처리된 이 대화의 카드. */
export function cardsHandledSince(
  cards: ReadonlyArray<PublishCard | null>,
  sinceIso: string | null
): PublishCard[] {
  const since = sinceIso ? Date.parse(sinceIso) : 0
  return cards.filter(
    (c): c is PublishCard =>
      !!c && c.status !== 'pending' && !!c.handledAt && Date.parse(c.handledAt) > since
  )
}
