// src/lib/social/replies/replyStore.ts
//
// 자동 답글 상태 저장소 (Redis, 네임스페이스 `social:reply:*` + 실행 락). 서버 전용.
//
//   social:reply:claim:{platform}:{commentId}            처리 표식(30일)
//       'pending' → 'done:{replyId}' | 'failed'            — 답글 게시 경로
//       'skipped:{reason}' | 'flagged:{category}'          — 답글 안 하기로 결정한 댓글
//     클레임은 cacheSetNx(원자) — 게시 *전에* 잡고, 확인 못 하면(null) 게시하지 않는다.
//     스킵/플래그도 같은 키에 남겨 다음 실행이 같은 댓글로 Claude 를 다시 부르지 않게 한다.
//   social:reply:user:{platform}:{postId}:{sha256(author)}  글당 작성자 1회 답글(30일)
//   social:reply:text:{platform}:{commentId}            검증 통과한 답글 문구(2일) — 게시가
//     일시 실패/권한·레이트리밋으로 해제됐을 때 다음 실행이 Claude 를 다시 부르지 않고 재사용
//   social:reply:count|skipped|flagged|llm:{dayKey}        일 카운터(3일, ET 하루)
//   social:reply:cta:{platform}:{dayKey}                   CTA("link in bio") 답글 수(3일)
//   social:reply:posted:{platform}:{dayKey}:{sha256(text)}  그날 게시한 답글 문구(2일) —
//     같은 문구를 하루에 두 번 달지 않는다(반복 홍보 댓글 = Meta 스팸 신호)
//   social:reply:flagged                                   어드민 플래그 목록(최신 50, 30일)
//   social:reply:lock:flagged                              플래그 목록 쓰기 락
//   social:reply:errlog:{platform}:{dayKey}                플랫폼 중단 로그 1일 1회
//   social:lock:replies-run                                실행 락(290초)
//
// 작성자 이름은 해시로만 키에 남고, 댓글 원문은 저장하지 않는다(플래그 목록은 마스킹 발췌).

import { createHash } from 'node:crypto'
import {
  cacheDel,
  cacheGet,
  cacheGetManyResult,
  cacheIncr,
  cacheMGetNumbers,
  cacheSet,
  cacheSetNx,
} from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import type { ReplyPlatform } from './classify'

export const REPLY_CLAIM_TTL_SECONDS = 30 * 86400
export const REPLY_COUNTER_TTL_SECONDS = 3 * 86400
export const REPLY_ERRLOG_TTL_SECONDS = 2 * 86400
export const REPLY_TEXT_TTL_SECONDS = 2 * 86400
export const REPLY_RUN_LOCK_KEY = 'social:lock:replies-run'
export const REPLY_RUN_LOCK_TTL_SECONDS = 290
export const FLAGGED_LIST_KEY = 'social:reply:flagged'
export const FLAGGED_LIST_MAX = 50
const FLAGGED_LIST_TTL_SECONDS = 30 * 86400
const FLAGGED_LOCK_KEY = 'social:reply:lock:flagged'
const FLAGGED_LOCK_TTL_SECONDS = 10
const FLAGGED_LOCK_TRIES = 5
const FLAGGED_LOCK_WAIT_MS = 100

export type ReplyCounter = 'count' | 'skipped' | 'flagged' | 'llm'

export interface ReplyStats {
  dayKey: string
  replied: number
  skipped: number
  flaggedSensitive: number
  llmCalls: number
}

export interface FlaggedComment {
  platform: ReplyPlatform
  commentId: string
  postExternalId: string
  permalink?: string
  category: string
  /** ≤ 160 chars, dates/times/numbers masked */
  excerpt: string
  at: string
}

export function replyClaimKey(platform: ReplyPlatform, commentId: string): string {
  return `social:reply:claim:${platform}:${commentId}`
}

/** 작성자 식별(소문자 username, 없으면 id)의 sha256 — 키에 이름을 남기지 않는다. */
export function hashAuthor(author: string): string {
  return createHash('sha256').update(author.trim().toLowerCase()).digest('hex')
}

export function replyUserKey(platform: ReplyPlatform, postId: string, author: string): string {
  return `social:reply:user:${platform}:${postId}:${hashAuthor(author)}`
}

export function replyTextKey(platform: ReplyPlatform, commentId: string): string {
  return `social:reply:text:${platform}:${commentId}`
}

/** 게시 못 한(해제된) 답글 문구 — 다음 실행이 재사용. 댓글 원문이 아니라 우리 답글만 담는다. */
export interface PendingReplyText {
  text: string
  category: string
}

function asPendingText(v: unknown): PendingReplyText | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  return typeof o.text === 'string' && typeof o.category === 'string'
    ? { text: o.text, category: o.category }
    : null
}

/** 게시가 재시도 가능한 이유로 실패했을 때 검증된 문구를 잠시 보관(best-effort). */
export function savePendingReplyText(textKey: string, value: PendingReplyText): Promise<boolean> {
  return cacheSet(textKey, value, REPLY_TEXT_TTL_SECONDS)
}

export function replyCtaKey(platform: ReplyPlatform, dayKey: string): string {
  return `social:reply:cta:${platform}:${dayKey}`
}

/** 대소문자·문장부호·공백을 걷어 낸 답글 문구의 해시 — 같은 말 반복 판정용. */
export function replyPostedTextKey(platform: ReplyPlatform, dayKey: string, text: string): string {
  const normalized = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
  const h = createHash('sha256').update(normalized).digest('hex').slice(0, 32)
  return `social:reply:posted:${platform}:${dayKey}:${h}`
}

/** CTA 답글 카운터 +1 → 새 값. null = Redis 불가. */
export function bumpCtaCounter(platform: ReplyPlatform, dayKey: string): Promise<number | null> {
  return cacheIncr(replyCtaKey(platform, dayKey), REPLY_COUNTER_TTL_SECONDS)
}

export function replyCounterKey(which: ReplyCounter, dayKey: string): string {
  return `social:reply:${which}:${dayKey}`
}

export function replyErrLogKey(platform: ReplyPlatform, dayKey: string): string {
  return `social:reply:errlog:${platform}:${dayKey}`
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * LLM 호출 전 확인 — 이 댓글이 이미 처리됐는지, 이 작성자가 이 글에서 이미 답을 받았는지,
 * 지난 실행이 게시하지 못한 답글 문구가 남아 있는지(textKey 를 주면).
 * Redis 직접 읽기(L1 우회). 읽기 실패 = null (호출자는 fail closed: 이번 실행에선 건너뜀).
 */
export async function readHandledState(
  claimKey: string,
  userKey: string,
  textKey?: string
): Promise<{
  claimed: boolean
  userReplied: boolean
  pendingText: PendingReplyText | null
} | null> {
  const keys = textKey ? [claimKey, userKey, textKey] : [claimKey, userKey]
  const res = await cacheGetManyResult<unknown>(keys)
  if (!res.hit || !Array.isArray(res.data)) return null
  const [claim, user, text] = res.data
  return {
    claimed: claim !== null && claim !== undefined,
    userReplied: user !== null && user !== undefined,
    pendingText: textKey ? asPendingText(text) : null,
  }
}

/** 원자 표식(SET NX). true = 새로 표시, false = 이미 있음, null = Redis 불가. */
export function markOnce(key: string, value: string, ttlSeconds: number): Promise<boolean | null> {
  return cacheSetNx(key, value, ttlSeconds)
}

/** 클레임 값 덮어쓰기(이미 잡은 클레임의 결과 기록 — done/failed/skipped). */
export function setClaimValue(claimKey: string, value: string): Promise<boolean> {
  return cacheSet(claimKey, value, REPLY_CLAIM_TTL_SECONDS)
}

/** 클레임 해제 — 일시 실패 후 다음 실행이 다시 시도하도록. */
export async function releaseKeys(...keys: string[]): Promise<void> {
  for (const k of keys) {
    const ok = await cacheDel(k)
    if (!ok) logger.warn('[social/replies] key release failed', { key: k.split(':')[2] })
  }
}

/** 일 카운터 +1 (best-effort). */
export async function bumpReplyCounter(which: ReplyCounter, dayKey: string): Promise<void> {
  await cacheIncr(replyCounterKey(which, dayKey), REPLY_COUNTER_TTL_SECONDS)
}

/** 하루(ET dayKey) 답글 통계. Redis 없으면 0. */
export async function getReplyStats(dayKey: string): Promise<ReplyStats> {
  const [replied, skipped, flagged, llm] = await cacheMGetNumbers([
    replyCounterKey('count', dayKey),
    replyCounterKey('skipped', dayKey),
    replyCounterKey('flagged', dayKey),
    replyCounterKey('llm', dayKey),
  ])
  return {
    dayKey,
    replied: replied ?? 0,
    skipped: skipped ?? 0,
    flaggedSensitive: flagged ?? 0,
    llmCalls: llm ?? 0,
  }
}

/**
 * 플랫폼 중단 로그를 하루 한 번만 — true = 오늘 첫 기록(또는 Redis 불가로 알 수 없음 → 기록).
 */
export async function firstErrorToday(
  platform: ReplyPlatform,
  dayKey: string,
  reason: string
): Promise<boolean> {
  const first = await cacheSetNx(replyErrLogKey(platform, dayKey), reason, REPLY_ERRLOG_TTL_SECONDS)
  return first !== false
}

function asFlagged(v: unknown): FlaggedComment | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (o.platform !== 'threads' && o.platform !== 'instagram') return null
  if (typeof o.commentId !== 'string' || typeof o.postExternalId !== 'string') return null
  if (typeof o.category !== 'string' || typeof o.excerpt !== 'string') return null
  if (typeof o.at !== 'string') return null
  return {
    platform: o.platform,
    commentId: o.commentId,
    postExternalId: o.postExternalId,
    ...(typeof o.permalink === 'string' ? { permalink: o.permalink } : {}),
    category: o.category,
    excerpt: o.excerpt,
    at: o.at,
  }
}

async function readFlaggedFresh(): Promise<FlaggedComment[]> {
  const res = await cacheGetManyResult<unknown>([FLAGGED_LIST_KEY])
  const raw = res.hit ? res.data?.[0] : await cacheGet<unknown>(FLAGGED_LIST_KEY)
  if (!Array.isArray(raw)) return []
  return raw.map(asFlagged).filter((x): x is FlaggedComment => x !== null)
}

function newestFirst(list: FlaggedComment[]): FlaggedComment[] {
  return [...list].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

/** 플래그 목록에 추가(같은 댓글은 한 번만, 최신 50 건 유지). 락을 못 잡으면 건너뛴다. */
export async function addFlaggedComment(entry: FlaggedComment): Promise<boolean> {
  let lock: boolean | null = false
  for (let i = 0; i < FLAGGED_LOCK_TRIES; i++) {
    lock = await cacheSetNx(FLAGGED_LOCK_KEY, String(Date.now()), FLAGGED_LOCK_TTL_SECONDS)
    if (lock !== false) break
    if (i < FLAGGED_LOCK_TRIES - 1) await sleep(FLAGGED_LOCK_WAIT_MS)
  }
  if (lock === false) {
    logger.warn('[social/replies] flagged list busy — entry not recorded', {
      platform: entry.platform,
      commentId: entry.commentId,
    })
    return false
  }
  try {
    const current = await readFlaggedFresh()
    const others = current.filter(
      (f) => !(f.platform === entry.platform && f.commentId === entry.commentId)
    )
    const next = newestFirst([entry, ...others]).slice(0, FLAGGED_LIST_MAX)
    return await cacheSet(FLAGGED_LIST_KEY, next, FLAGGED_LIST_TTL_SECONDS)
  } finally {
    if (lock === true) await cacheDel(FLAGGED_LOCK_KEY)
  }
}

/** 플래그된 댓글(최신순, 최대 50). */
export async function listFlaggedComments(
  limit: number = FLAGGED_LIST_MAX
): Promise<FlaggedComment[]> {
  const n = Number.isFinite(limit)
    ? Math.max(1, Math.min(FLAGGED_LIST_MAX, Math.floor(limit)))
    : FLAGGED_LIST_MAX
  return newestFirst(await readFlaggedFresh()).slice(0, n)
}
