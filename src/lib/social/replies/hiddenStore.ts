// src/lib/social/replies/hiddenStore.ts
//
// 자동 숨김 상태 저장소 (Redis). 서버 전용.
//
//   social:reply:hide:{platform}:{commentId}   숨김 락(30일) — 댓글당 한 번만 시도.
//       'pending' → 'hidden' | 'failed'(영구 실패) | 'unhidden'(어드민이 해제 — 봇은 다시 숨기지 않음)
//       | 'shadow'(그림자 모드 — 판정만 기록, 숨기지 않음)
//       잡지 못하면(null) 숨기지 않는다(fail closed). 일시 실패는 키를 지워 다음 실행이 다시 시도.
//   social:reply:hidecount:{dayKey}            ET 하루 숨김(그림자 모드면 판정) 수(3일) — 시도 전에
//                                               +1 하고 상한(SOCIAL_AUTO_HIDE_DAILY_LIMIT)을 넘으면 멈춘다.
//   social:reply:hiddenrec:{platform}:{id}      댓글당 기록(30일, 락과 같은 수명) — 목록에서 밀려나도
//                                               어드민이 숨김을 해제할 수 있게.
//   social:reply:hidden                         어드민 "봇이 숨긴 댓글" 목록(최신 200, 30일) — 하루
//                                               상한(기본 50, 최대 100)보다 넉넉히: 기본값이면 나흘치.
//   social:reply:lock:hidden                    목록 쓰기 락
//
// 목록에는 마스킹 발췌(flagExcerpt — 날짜·숫자 가림)만 — 원문·작성자 이름은 저장하지 않는다.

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

export const HIDE_LOCK_TTL_SECONDS = 30 * 86400
export const HIDE_COUNTER_TTL_SECONDS = 3 * 86400
export const HIDDEN_LIST_KEY = 'social:reply:hidden'
export const HIDDEN_LIST_MAX = 200
const HIDDEN_LIST_TTL_SECONDS = 30 * 86400
const HIDDEN_LOCK_KEY = 'social:reply:lock:hidden'
const LIST_LOCK_TTL_SECONDS = 10
const LIST_LOCK_TRIES = 5
const LIST_LOCK_WAIT_MS = 100

export type HideLockValue = 'pending' | 'hidden' | 'failed' | 'unhidden' | 'shadow'
const HIDE_LOCK_VALUES: readonly HideLockValue[] = [
  'pending',
  'hidden',
  'failed',
  'unhidden',
  'shadow',
]

export interface HiddenComment {
  platform: ReplyPlatform
  commentId: string
  postExternalId: string
  /** 댓글이 달린 우리 글 링크(있으면) */
  permalink?: string
  /** autoHide.ts 규칙 이름 */
  rule: string
  /** ≤ 160 chars, dates/times/numbers masked */
  excerpt: string
  /** 숨긴 시각 ISO */
  at: string
  /** 어드민이 숨김을 해제한 시각·이메일 */
  unhiddenAt?: string
  unhiddenBy?: string
  /** 그림자 모드 기록 — 규칙에 걸렸지만 실제로 숨기지 않았다(해제할 것이 없음). */
  shadow?: boolean
}

export function hideLockKey(platform: ReplyPlatform, commentId: string): string {
  return `social:reply:hide:${platform}:${commentId}`
}

export function hideCountKey(dayKey: string): string {
  return `social:reply:hidecount:${dayKey}`
}

export function hiddenRecordKey(platform: ReplyPlatform, commentId: string): string {
  return `social:reply:hiddenrec:${platform}:${commentId}`
}

/** 숨김 락(SET NX). true = 새로 잡음, false = 이미 있음, null = Redis 불가. */
export function claimHide(platform: ReplyPlatform, commentId: string): Promise<boolean | null> {
  return cacheSetNx(hideLockKey(platform, commentId), 'pending', HIDE_LOCK_TTL_SECONDS)
}

export function setHideLockValue(
  platform: ReplyPlatform,
  commentId: string,
  value: HideLockValue
): Promise<boolean> {
  return cacheSet(hideLockKey(platform, commentId), value, HIDE_LOCK_TTL_SECONDS)
}

/** 숨김 락 값 — 없거나 읽지 못하면 null. */
export async function readHideLock(
  platform: ReplyPlatform,
  commentId: string
): Promise<HideLockValue | null> {
  const v = await cacheGet<unknown>(hideLockKey(platform, commentId))
  return typeof v === 'string' && (HIDE_LOCK_VALUES as readonly string[]).includes(v)
    ? (v as HideLockValue)
    : null
}

export async function releaseHide(platform: ReplyPlatform, commentId: string): Promise<void> {
  const ok = await cacheDel(hideLockKey(platform, commentId))
  if (!ok) logger.warn('[social/replies] hide lock release failed', { platform, commentId })
}

/** 오늘 숨김 시도 +1 → 새 값. null = Redis 불가(호출자는 숨기지 않는다). */
export function bumpHideCounter(dayKey: string): Promise<number | null> {
  return cacheIncr(hideCountKey(dayKey), HIDE_COUNTER_TTL_SECONDS)
}

/** 오늘 숨김 시도 수(Redis 없으면 0). */
export async function readHideCount(dayKey: string): Promise<number> {
  const [n] = await cacheMGetNumbers([hideCountKey(dayKey)])
  return n ?? 0
}

function asHidden(v: unknown): HiddenComment | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (o.platform !== 'threads' && o.platform !== 'instagram') return null
  if (typeof o.commentId !== 'string' || typeof o.postExternalId !== 'string') return null
  if (typeof o.rule !== 'string' || typeof o.excerpt !== 'string' || typeof o.at !== 'string') {
    return null
  }
  return {
    platform: o.platform,
    commentId: o.commentId,
    postExternalId: o.postExternalId,
    ...(typeof o.permalink === 'string' ? { permalink: o.permalink } : {}),
    rule: o.rule,
    excerpt: o.excerpt,
    at: o.at,
    ...(typeof o.unhiddenAt === 'string' ? { unhiddenAt: o.unhiddenAt } : {}),
    ...(typeof o.unhiddenBy === 'string' ? { unhiddenBy: o.unhiddenBy } : {}),
    ...(o.shadow === true ? { shadow: true } : {}),
  }
}

async function readListFresh(): Promise<HiddenComment[]> {
  const res = await cacheGetManyResult<unknown>([HIDDEN_LIST_KEY])
  const raw = res.hit ? res.data?.[0] : await cacheGet<unknown>(HIDDEN_LIST_KEY)
  if (!Array.isArray(raw)) return []
  return raw.map(asHidden).filter((x): x is HiddenComment => x !== null)
}

function newestFirst(list: HiddenComment[]): HiddenComment[] {
  return [...list].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 목록 쓰기 락 안에서 fn(현재 목록) → 새 목록 저장. 락을 못 잡으면 false. */
async function updateList(
  fn: (current: HiddenComment[]) => HiddenComment[] | null
): Promise<boolean> {
  let lock: boolean | null = false
  for (let i = 0; i < LIST_LOCK_TRIES; i++) {
    lock = await cacheSetNx(HIDDEN_LOCK_KEY, String(Date.now()), LIST_LOCK_TTL_SECONDS)
    if (lock !== false) break
    if (i < LIST_LOCK_TRIES - 1) await sleep(LIST_LOCK_WAIT_MS)
  }
  if (lock === false) return false
  try {
    const next = fn(await readListFresh())
    if (!next) return false
    return await cacheSet(
      HIDDEN_LIST_KEY,
      newestFirst(next).slice(0, HIDDEN_LIST_MAX),
      HIDDEN_LIST_TTL_SECONDS
    )
  } finally {
    if (lock === true) await cacheDel(HIDDEN_LOCK_KEY)
  }
}

/** 댓글당 기록 저장(락 없이, 30일). 목록 쓰기가 실패해도 해제 경로가 남게 먼저 쓴다. */
export function saveHiddenRecord(entry: HiddenComment): Promise<boolean> {
  return cacheSet(hiddenRecordKey(entry.platform, entry.commentId), entry, HIDE_LOCK_TTL_SECONDS)
}

async function readHiddenRecord(
  platform: ReplyPlatform,
  commentId: string
): Promise<HiddenComment | null> {
  const rec = asHidden(await cacheGet<unknown>(hiddenRecordKey(platform, commentId)))
  return rec && rec.platform === platform && rec.commentId === commentId ? rec : null
}

/**
 * 숨긴(그림자 모드면 숨겼을) 댓글 기록 — 댓글당 기록 + 목록(같은 댓글은 한 번만, 최신 200).
 * 반환값은 목록 쓰기 성공 여부(실패해도 댓글당 기록은 남는다 — 호출자가 다시 시도할 수 있다).
 */
export async function addHiddenComment(entry: HiddenComment): Promise<boolean> {
  const recorded = await saveHiddenRecord(entry)
  const ok = await updateList((current) => [
    entry,
    ...current.filter((h) => !(h.platform === entry.platform && h.commentId === entry.commentId)),
  ])
  if (!ok) {
    logger.warn('[social/replies] hidden list busy — entry not listed yet', {
      platform: entry.platform,
      commentId: entry.commentId,
      recorded,
    })
  }
  return ok
}

/** 봇이 숨긴 댓글(최신순, 최대 200). */
export async function listHiddenComments(
  limit: number = HIDDEN_LIST_MAX
): Promise<HiddenComment[]> {
  const n = Number.isFinite(limit)
    ? Math.max(1, Math.min(HIDDEN_LIST_MAX, Math.floor(limit)))
    : HIDDEN_LIST_MAX
  return newestFirst(await readListFresh()).slice(0, n)
}

/** 목록에서 찾고, 목록에서 밀려났으면 댓글당 기록(30일)에서 찾는다. */
export async function getHiddenComment(
  platform: ReplyPlatform,
  commentId: string
): Promise<HiddenComment | null> {
  const listed = (await readListFresh()).find(
    (h) => h.platform === platform && h.commentId === commentId
  )
  return listed ?? (await readHiddenRecord(platform, commentId))
}

/**
 * 어드민 숨김 해제 기록 — 댓글당 기록과 목록 항목(있으면)에 해제 시각·사람을 남긴다.
 * 둘 다 없으면 false.
 */
export async function markCommentUnhidden(
  platform: ReplyPlatform,
  commentId: string,
  by: string,
  at: string
): Promise<boolean> {
  const rec = await readHiddenRecord(platform, commentId)
  const recOk = rec ? await saveHiddenRecord({ ...rec, unhiddenAt: at, unhiddenBy: by }) : false
  const listOk = await updateList((current) => {
    const i = current.findIndex((h) => h.platform === platform && h.commentId === commentId)
    if (i < 0) return null
    const next = [...current]
    next[i] = { ...next[i], unhiddenAt: at, unhiddenBy: by }
    return next
  })
  return recOk || listOk
}
