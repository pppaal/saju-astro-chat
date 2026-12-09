// src/lib/social/agent/store.ts
//
// 소셜 에이전트 대화 저장소 (Redis, redis-cache.ts 헬퍼만).
//
//   social:agent:conv:{id}      StoredConversation JSON   TTL 30일 (쓸 때마다 갱신)
//   social:agent:convs          목록 인덱스(최신순 30개)    TTL 30일
//   social:agent:lock:{id}      실행 락(cacheSetNx)         330초 (> maxDuration 300)
//   social:agent:lock:index     인덱스 쓰기 락              10초 (3회 × 200ms, 실패면 인덱스 쓰기 생략)
//   social:agent:stop:{id}      중지 플래그 '1'             330초
//
// 읽기는 전부 cacheGetManyResult(mget — 인스턴스 L1 우회). 낡은 L1 사본을 읽고 쓰면 메시지가
// 사라질 수 있다. 문서 쓰기는 락 안에서만, 그리고 저장된 rev 가 읽은 rev 와 같을 때만.
//
// messages 는 추가만 한다(append-only) — 여기서도 편집·재정렬·삭제하지 않는다.

import { randomUUID } from 'node:crypto'
import { cacheDel, cacheGetManyResult, cacheSetNx, cacheSetResult } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import type { ClaudeContentBlock, ClaudeMessageParam } from '@/lib/social/llm'
import type { AgentTurnStatus, AgentViewItem, ConversationSummary } from './contract'

export const CONV_TTL_SECONDS = 30 * 86400
export const CONV_LOCK_TTL_SECONDS = 330
export const STOP_TTL_SECONDS = 330
export const INDEX_MAX = 30
const INDEX_LOCK_TTL_SECONDS = 10
const INDEX_LOCK_TRIES = 3
const INDEX_LOCK_WAIT_MS = 200

/** 크기 상한 (§5.3). */
export const SIZE_LIMITS = {
  messagesBytes: 400_000,
  inputTokens: 150_000,
  turns: 40,
  hardDocBytes: 900_000,
} as const

export const convKey = (id: string) => `social:agent:conv:${id}`
export const convLockKey = (id: string) => `social:agent:lock:${id}`
export const stopKey = (id: string) => `social:agent:stop:${id}`
export const CONV_INDEX_KEY = 'social:agent:convs'
export const CONV_INDEX_LOCK_KEY = 'social:agent:lock:index'

const CONV_ID_RE = /^c_[0-9a-f]{16}$/

export function isConversationId(v: unknown): v is string {
  return typeof v === 'string' && CONV_ID_RE.test(v)
}

export interface ToolRunState {
  /** messages 안에서 tool_use 블록을 가진 assistant 메시지의 위치 */
  assistantIndex: number
  /** tool_use id (블록 순서) */
  ids: string[]
  state: 'not_started' | 'running' | 'not_run'
  notRunReason?: 'max_tokens' | 'refusal' | 'stopped' | 'too_many'
}

export interface TurnState {
  id: string
  startedAt: string
  calls: number
  usd: number
  status: 'running' | AgentTurnStatus
  /** 다음 모델 호출이 새 facts 메시지를 실어야 하는가 */
  factsDue: boolean
}

export interface StoredConversation {
  v: 1
  id: string
  title: string
  createdAt: string
  updatedAt: string
  createdBy: string
  promptHash: string
  rev: number
  closed: null | 'size_cap' | 'prompt_changed'
  /** APPEND-ONLY — 보낸 것과 받은 것 그대로 */
  messages: ClaudeMessageParam[]
  /** 아직 성공적으로 보내지 못한 user 역할 내용 */
  staged: ClaudeContentBlock[] | null
  toolRun: ToolRunState | null
  turn: TurnState | null
  view: AgentViewItem[]
  cardIds: string[]
  lastUsage: null | { inputTotal: number; output: number }
  lastFactsAt: string | null
  totals: { turns: number; usd: number }
  lastClientMessageId: string | null
}

export function newConversationId(): string {
  return `c_${randomUUID().replace(/-/g, '').slice(0, 16)}`
}

export function newConversation(input: {
  createdBy: string
  promptHash: string
  now?: Date
  id?: string
}): StoredConversation {
  const at = (input.now ?? new Date()).toISOString()
  return {
    v: 1,
    id: input.id ?? newConversationId(),
    title: '',
    createdAt: at,
    updatedAt: at,
    createdBy: input.createdBy,
    promptHash: input.promptHash,
    rev: 0,
    closed: null,
    messages: [],
    staged: null,
    toolRun: null,
    turn: null,
    view: [],
    cardIds: [],
    lastUsage: null,
    lastFactsAt: null,
    totals: { turns: 0, usd: 0 },
    lastClientMessageId: null,
  }
}

function asConversation(raw: unknown): StoredConversation | null {
  let v: unknown = raw
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return null
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Partial<StoredConversation>
  if (
    o.v !== 1 ||
    typeof o.id !== 'string' ||
    typeof o.rev !== 'number' ||
    !Array.isArray(o.messages) ||
    !Array.isArray(o.view) ||
    !Array.isArray(o.cardIds) ||
    !o.totals
  ) {
    return null
  }
  return o as StoredConversation
}

export type LoadResult =
  | { ok: true; conv: StoredConversation | null }
  | { ok: false; reason: 'redis_unavailable' }

/** 문서 읽기 (mget — L1 우회). 깨진 문서는 없는 것으로. */
export async function loadConversation(id: string): Promise<LoadResult> {
  if (!isConversationId(id)) return { ok: true, conv: null }
  const res = await cacheGetManyResult<unknown>([convKey(id)])
  if (!res.hit || !Array.isArray(res.data)) return { ok: false, reason: 'redis_unavailable' }
  const raw = res.data[0]
  if (raw === null || raw === undefined) return { ok: true, conv: null }
  const conv = asConversation(raw)
  if (!conv) logger.warn('[social/agent/store] conversation document unreadable', { id })
  return { ok: true, conv }
}

export type SaveResult = 'ok' | 'rev_mismatch' | 'write_failed'

/**
 * 문서 쓰기 — 실행 락을 쥔 쪽만 부른다. 저장된 rev 가 conv.rev 와 다르면 아무것도 쓰지 않는다
 * (방어막 — 락이 있으니 일어나면 안 된다). 성공하면 conv.rev += 1, updatedAt 갱신.
 * 새 문서(rev 0)는 저장된 값이 없어야 한다.
 */
export async function saveConversation(
  conv: StoredConversation,
  now: Date = new Date()
): Promise<SaveResult> {
  const cur = await cacheGetManyResult<unknown>([convKey(conv.id)])
  if (!cur.hit || !Array.isArray(cur.data)) return 'write_failed'
  const stored =
    cur.data[0] === null || cur.data[0] === undefined ? null : asConversation(cur.data[0])
  const storedRev = stored ? stored.rev : cur.data[0] == null ? 0 : -1
  if (storedRev !== conv.rev) {
    logger.error('[social/agent/store] revision mismatch — write skipped', {
      id: conv.id,
      expected: conv.rev,
      stored: storedRev,
    })
    return 'rev_mismatch'
  }
  const next: StoredConversation = { ...conv, rev: conv.rev + 1, updatedAt: now.toISOString() }
  const res = await cacheSetResult(convKey(conv.id), next, CONV_TTL_SECONDS)
  if (!res.ok) {
    logger.error('[social/agent/store] conversation write failed', { id: conv.id })
    return 'write_failed'
  }
  conv.rev = next.rev
  conv.updatedAt = next.updatedAt
  return 'ok'
}

// ---------------------------------------------------------------------------
// 실행 락·중지 플래그

/** true 획득 · false 누가 쥐고 있음 · null Redis 불명. */
export async function acquireConversationLock(id: string, runId: string): Promise<boolean | null> {
  return cacheSetNx(convLockKey(id), runId, CONV_LOCK_TTL_SECONDS)
}

export async function releaseConversationLock(id: string): Promise<void> {
  await cacheDel(convLockKey(id))
}

/** 락이 있는가 (running 판정용). 읽지 못하면 null. */
export async function isConversationLocked(id: string): Promise<boolean | null> {
  const res = await cacheGetManyResult<unknown>([convLockKey(id), stopKey(id)])
  if (!res.hit || !Array.isArray(res.data)) return null
  return res.data[0] !== null && res.data[0] !== undefined
}

export async function setStopFlag(id: string): Promise<boolean> {
  const res = await cacheSetResult(stopKey(id), '1', STOP_TTL_SECONDS)
  return res.ok
}

/** 중지 플래그. 읽지 못하면 false — 그때는 장부도 닫혀 모델 호출이 나가지 않는다. */
export async function readStopFlag(id: string): Promise<boolean> {
  const res = await cacheGetManyResult<unknown>([stopKey(id)])
  if (!res.hit || !Array.isArray(res.data)) return false
  return res.data[0] !== null && res.data[0] !== undefined
}

export async function clearStopFlag(id: string): Promise<void> {
  await cacheDel(stopKey(id))
}

// ---------------------------------------------------------------------------
// 목록 인덱스

function asSummaryList(raw: unknown): ConversationSummary[] {
  let v: unknown = raw
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return []
    }
  }
  if (!Array.isArray(v)) return []
  return v.filter(
    (x): x is ConversationSummary =>
      !!x && typeof x === 'object' && isConversationId((x as ConversationSummary).id)
  )
}

export function toConversationSummary(conv: StoredConversation): ConversationSummary {
  return {
    id: conv.id,
    title: conv.title,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
    closed: conv.closed,
    turns: conv.totals.turns,
    totalUsd: Math.round(conv.totals.usd * 10000) / 10000,
  }
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const res = await cacheGetManyResult<unknown>([CONV_INDEX_KEY])
  if (!res.hit || !Array.isArray(res.data)) return []
  return asSummaryList(res.data[0]).slice(0, INDEX_MAX)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 인덱스 갱신 — 인덱스 락을 못 잡으면 건너뛴다(다음 쓰기 때 스스로 맞춰진다). */
export async function upsertConversationIndex(conv: StoredConversation): Promise<boolean> {
  let held = false
  for (let i = 0; i < INDEX_LOCK_TRIES; i++) {
    const got = await cacheSetNx(CONV_INDEX_LOCK_KEY, conv.id, INDEX_LOCK_TTL_SECONDS)
    if (got === true) {
      held = true
      break
    }
    if (got === null) return false
    if (i < INDEX_LOCK_TRIES - 1) await sleep(INDEX_LOCK_WAIT_MS)
  }
  if (!held) return false
  try {
    const res = await cacheGetManyResult<unknown>([CONV_INDEX_KEY])
    if (!res.hit || !Array.isArray(res.data)) return false
    const list = asSummaryList(res.data[0]).filter((s) => s.id !== conv.id)
    const next = [toConversationSummary(conv), ...list]
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
      .slice(0, INDEX_MAX)
    const w = await cacheSetResult(CONV_INDEX_KEY, next, CONV_TTL_SECONDS)
    return w.ok
  } finally {
    await cacheDel(CONV_INDEX_LOCK_KEY)
  }
}

// ---------------------------------------------------------------------------
// 크기 상한

function byteLength(v: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(v), 'utf8')
  } catch {
    return Number.POSITIVE_INFINITY
  }
}

/** 턴 시작 전 검사 — 넘으면 닫는다. */
export function exceedsSoftCap(conv: StoredConversation): boolean {
  if (conv.totals.turns >= SIZE_LIMITS.turns) return true
  if ((conv.lastUsage?.inputTotal ?? 0) > SIZE_LIMITS.inputTokens) return true
  return byteLength(conv.messages) > SIZE_LIMITS.messagesBytes
}

/** 모델 호출 전 검사 — 문서 전체가 900KB 를 넘으면 턴을 끝내고 닫는다. */
export function exceedsHardCap(conv: StoredConversation): boolean {
  return byteLength(conv) > SIZE_LIMITS.hardDocBytes
}
