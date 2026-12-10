// src/lib/social/replies/threadsReplies.ts
//
// Threads 댓글(답글) 클라이언트 — 읽기 3종 + 답글 게시(2단계). 서버 전용.
//   GET  /me?fields=id,username                       (실행당 1회 — 우리 계정 식별)
//   GET  /{media-id}/replies?fields=…&reverse=false    (최상위 답글만 = depth 1)
//   GET  /{reply-id}/replies?fields=id,username,is_reply_owned_by_me
//        (has_replies 인 댓글에 우리가 이미 답했는지 — Redis 클레임의 보조 확인)
//   POST /{user-id}/threads  media_type=TEXT, text, reply_to_id → creation id
//   POST /{user-id}/threads_publish creation_id                → 답글 id
//   POST /{reply-id}/manage_reply  hide=true|false             (자동 숨김·어드민 숨김 해제 —
//        최상위 답글만, 그 아래 답글도 함께 숨겨진다)
//
// 응답 필드는 전부 선택으로 파싱한다(문서 미검증 — SPEC §1.3). 권한 스코프:
// threads_read_replies · threads_manage_replies. 에러는 classifyMetaError 로 분류해
// 호출자(runReplies)가 플랫폼 중단/재시도를 정한다. 토큰은 로그·에러에 남기지 않는다.

import { classifyMetaError, isSafeMetaId, type MetaFailure, type MetaResult } from './classify'

const GRAPH = 'https://graph.threads.net/v1.0'
const REPLY_FIELDS = 'id,text,username,timestamp,has_replies,is_reply_owned_by_me,hide_status'
const CHILD_FIELDS = 'id,username,is_reply_owned_by_me'
/** 글 하나당 최대 페이지 — 답글 상한(하루 ≤ 100)에 비해 넉넉. */
const MAX_PAGES = 3
/** 게시가 "준비 전"으로 실패하면 짧게 재시도(발행 어댑터와 같은 패턴). */
export const THREADS_REPLY_RETRY_DELAYS_MS: readonly number[] = [1500, 4000]

export interface ThreadsIdentity {
  id?: string
  username?: string
}

/** 정규화된 Threads 최상위 답글(= 우리 글에 달린 댓글). */
export interface ThreadsComment {
  id: string
  text: string
  username?: string
  timestamp?: string
  hasReplies?: boolean
  ownedByMe?: boolean
  hideStatus?: string
}

export interface ThreadsChildReply {
  id: string
  username?: string
  ownedByMe?: boolean
}

function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve()
}

async function getJson(url: string): Promise<MetaResult<unknown>> {
  let res: Response
  try {
    res = await fetch(url, { cache: 'no-store' })
  } catch {
    return classifyMetaError(0, null)
  }
  const body = (await res.json().catch(() => null)) as unknown
  if (!res.ok) return classifyMetaError(res.status, body)
  return { ok: true, data: body }
}

async function postForm(url: string, params: Record<string, string>): Promise<MetaResult<unknown>> {
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params),
    })
  } catch {
    return classifyMetaError(0, null)
  }
  const body = (await res.json().catch(() => null)) as unknown
  if (!res.ok) return classifyMetaError(res.status, body)
  return { ok: true, data: body }
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function optString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v : undefined
}

function optBool(v: unknown): boolean | undefined {
  if (typeof v === 'boolean') return v
  if (v === 'true') return true
  if (v === 'false') return false
  return undefined
}

function dataArray(body: unknown): unknown[] {
  const data = asRecord(body)?.data
  return Array.isArray(data) ? data : []
}

function nextCursor(body: unknown): string | null {
  const paging = asRecord(asRecord(body)?.paging)
  if (!paging || !optString(paging.next)) return null
  const after = asRecord(paging.cursors)?.after
  return typeof after === 'string' && after ? after : null
}

/** 우리 Threads 계정 식별(id, username). */
export async function getThreadsIdentity(token: string): Promise<MetaResult<ThreadsIdentity>> {
  const r = await getJson(
    `${GRAPH}/me?fields=id,username&access_token=${encodeURIComponent(token)}`
  )
  if (!r.ok) return r
  const o = asRecord(r.data) ?? {}
  return { ok: true, data: { id: optString(o.id), username: optString(o.username) } }
}

export function parseThreadsComment(raw: unknown): ThreadsComment | null {
  const o = asRecord(raw)
  if (!o || !isSafeMetaId(o.id)) return null
  return {
    id: o.id,
    text: typeof o.text === 'string' ? o.text : '',
    username: optString(o.username),
    timestamp: optString(o.timestamp),
    hasReplies: optBool(o.has_replies),
    ownedByMe: optBool(o.is_reply_owned_by_me),
    hideStatus: optString(o.hide_status),
  }
}

/** 우리 글의 최상위 답글(시간순). 첫 페이지 실패는 에러, 이후 페이지 실패는 그때까지 반환. */
export async function listThreadsComments(
  mediaId: string,
  token: string
): Promise<MetaResult<ThreadsComment[]>> {
  if (!isSafeMetaId(mediaId)) return classifyMetaError(400, null)
  const out: ThreadsComment[] = []
  let after: string | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const url =
      `${GRAPH}/${mediaId}/replies?fields=${REPLY_FIELDS}&reverse=false` +
      (after ? `&after=${encodeURIComponent(after)}` : '') +
      `&access_token=${encodeURIComponent(token)}`
    const r = await getJson(url)
    if (!r.ok) {
      if (page === 0) return r
      break
    }
    for (const item of dataArray(r.data)) {
      const c = parseThreadsComment(item)
      if (c) out.push(c)
    }
    after = nextCursor(r.data)
    if (!after) break
  }
  return { ok: true, data: out }
}

/** 댓글에 달린 답글(우리 답글이 이미 있는지 확인용). */
export async function listThreadsChildReplies(
  replyId: string,
  token: string
): Promise<MetaResult<ThreadsChildReply[]>> {
  if (!isSafeMetaId(replyId)) return classifyMetaError(400, null)
  const r = await getJson(
    `${GRAPH}/${replyId}/replies?fields=${CHILD_FIELDS}&access_token=${encodeURIComponent(token)}`
  )
  if (!r.ok) return r
  const out: ThreadsChildReply[] = []
  for (const item of dataArray(r.data)) {
    const o = asRecord(item)
    if (!o || !isSafeMetaId(o.id)) continue
    out.push({
      id: o.id,
      username: optString(o.username),
      ownedByMe: optBool(o.is_reply_owned_by_me),
    })
  }
  return { ok: true, data: out }
}

/**
 * 댓글에 답글 게시 — 컨테이너(TEXT + reply_to_id) → threads_publish.
 * 게시 단계는 일시 실패(5xx/429·"준비 전" 4xx)일 때만 짧게 재시도한다.
 * 실패 분류는 마지막 시도 기준.
 */
export async function postThreadsReply(input: {
  userId: string
  token: string
  replyToId: string
  text: string
  retryDelaysMs?: readonly number[]
}): Promise<MetaResult<{ id: string }>> {
  if (!isSafeMetaId(input.replyToId) || !isSafeMetaId(input.userId)) {
    return classifyMetaError(400, null)
  }
  const create = await postForm(`${GRAPH}/${input.userId}/threads`, {
    media_type: 'TEXT',
    text: input.text,
    reply_to_id: input.replyToId,
    access_token: input.token,
  })
  if (!create.ok) return create
  const creationId = asRecord(create.data)?.id
  if (!isSafeMetaId(creationId)) {
    return { ok: false, kind: 'transient', status: 200, detail: 'no_creation_id' }
  }

  const delays = input.retryDelaysMs ?? THREADS_REPLY_RETRY_DELAYS_MS
  let last: MetaFailure = { ok: false, kind: 'transient', status: 0, detail: 'not_attempted' }
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    if (attempt > 0) await sleep(delays[attempt - 1])
    const pub = await postForm(`${GRAPH}/${input.userId}/threads_publish`, {
      creation_id: creationId,
      access_token: input.token,
    })
    if (pub.ok) {
      const id = asRecord(pub.data)?.id
      // 게시는 됐는데 id 가 없으면 성공으로 본다(재시도하면 중복 답글).
      return { ok: true, data: { id: isSafeMetaId(id) ? id : 'unknown' } }
    }
    last = pub
    // 권한·토큰·레이트리밋·영구 실패는 재시도해도 소용없다.
    if (pub.kind !== 'transient') break
  }
  return last
}

/**
 * 우리 글에 달린 답글 숨김/해제 — POST /{reply-id}/manage_reply hide=true|false
 * (threads_manage_replies). 삭제는 하지 않는다. 재시도 없음(호출자가 다음 실행에서).
 */
export async function setThreadsReplyHidden(input: {
  replyId: string
  token: string
  hide: boolean
}): Promise<MetaResult<{ success: boolean }>> {
  if (!isSafeMetaId(input.replyId)) return classifyMetaError(400, null)
  const r = await postForm(`${GRAPH}/${input.replyId}/manage_reply`, {
    hide: input.hide ? 'true' : 'false',
    access_token: input.token,
  })
  if (!r.ok) return r
  const success = asRecord(r.data)?.success
  return { ok: true, data: { success: success !== false } }
}
