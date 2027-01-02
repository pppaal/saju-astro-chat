// src/lib/social/replies/igComments.ts
//
// Instagram 댓글 클라이언트 (Instagram API with Instagram Login, graph.instagram.com).
// 서버 전용.
//   GET  /me?fields=user_id,username                  (실행당 1회 — 우리 계정 식별)
//   GET  /{ig-media-id}/comments?fields=id,text,timestamp,username,from{id,username},
//        hidden,replies{id,username,from{id}}         (최상위 댓글 + 달린 답글)
//   POST /{ig-comment-id}/replies  message=…           → 답글 id
//   POST /{ig-comment-id}  hide=true|false              (자동 숨김·어드민 숨김 해제 — 삭제 안 함)
//
// 응답 필드는 전부 선택으로 파싱한다(문서 미검증 — SPEC §1.4). 권한 스코프:
// instagram_business_manage_comments. 에러는 classifyMetaError 로 분류한다.
// 토큰은 로그·에러에 남기지 않는다.

import { igGraph } from '../igVersion'
import { classifyMetaError, isSafeMetaId, type MetaResult } from './classify'

const COMMENT_FIELDS =
  'id,text,timestamp,username,from{id,username},hidden,replies{id,username,from{id}}'
const MAX_PAGES = 3

export interface IgIdentity {
  userId?: string
  username?: string
}

export interface IgNestedReply {
  id: string
  username?: string
  fromId?: string
}

/** 정규화된 IG 최상위 댓글. */
export interface IgComment {
  id: string
  text: string
  username?: string
  fromId?: string
  timestamp?: string
  hidden: boolean
  replies: IgNestedReply[]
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

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function optString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v : undefined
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

/** 우리 IG 계정 식별(user_id, username). */
export async function getIgIdentity(token: string): Promise<MetaResult<IgIdentity>> {
  const r = await getJson(
    `${igGraph()}/me?fields=user_id,username&access_token=${encodeURIComponent(token)}`
  )
  if (!r.ok) return r
  const o = asRecord(r.data) ?? {}
  const userId = optString(o.user_id) ?? optString(o.id)
  return { ok: true, data: { userId, username: optString(o.username) } }
}

export function parseIgComment(raw: unknown): IgComment | null {
  const o = asRecord(raw)
  if (!o || !isSafeMetaId(o.id)) return null
  const from = asRecord(o.from)
  const replies: IgNestedReply[] = []
  for (const r of dataArray(o.replies)) {
    const ro = asRecord(r)
    if (!ro || !isSafeMetaId(ro.id)) continue
    replies.push({
      id: ro.id,
      username: optString(ro.username),
      fromId: optString(asRecord(ro.from)?.id),
    })
  }
  return {
    id: o.id,
    text: typeof o.text === 'string' ? o.text : '',
    username: optString(o.username) ?? optString(from?.username),
    fromId: optString(from?.id),
    timestamp: optString(o.timestamp),
    hidden: o.hidden === true || o.hidden === 'true',
    replies,
  }
}

/** 우리 미디어의 최상위 댓글. 첫 페이지 실패는 에러, 이후 페이지 실패는 그때까지 반환. */
export async function listIgComments(
  mediaId: string,
  token: string
): Promise<MetaResult<IgComment[]>> {
  if (!isSafeMetaId(mediaId)) return classifyMetaError(400, null)
  const out: IgComment[] = []
  let after: string | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const url =
      `${igGraph()}/${mediaId}/comments?fields=${encodeURIComponent(COMMENT_FIELDS)}` +
      (after ? `&after=${encodeURIComponent(after)}` : '') +
      `&access_token=${encodeURIComponent(token)}`
    const r = await getJson(url)
    if (!r.ok) {
      if (page === 0) return r
      break
    }
    for (const item of dataArray(r.data)) {
      const c = parseIgComment(item)
      if (c) out.push(c)
    }
    after = nextCursor(r.data)
    if (!after) break
  }
  return { ok: true, data: out }
}

/** 댓글에 답글 게시. 재시도 없음 — 한 번의 POST 가 곧 게시라 재시도는 중복 위험. */
export async function postIgReply(input: {
  commentId: string
  token: string
  text: string
}): Promise<MetaResult<{ id: string }>> {
  if (!isSafeMetaId(input.commentId)) return classifyMetaError(400, null)
  let res: Response
  try {
    res = await fetch(`${igGraph()}/${input.commentId}/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ message: input.text, access_token: input.token }),
    })
  } catch {
    return classifyMetaError(0, null)
  }
  const body = (await res.json().catch(() => null)) as unknown
  if (!res.ok) return classifyMetaError(res.status, body)
  const id = asRecord(body)?.id
  return { ok: true, data: { id: isSafeMetaId(id) ? id : 'unknown' } }
}

/**
 * 우리 미디어의 댓글 숨김/해제 — POST /{ig-comment-id} hide=true|false
 * (instagram_business_manage_comments). 삭제는 하지 않는다. 재시도 없음.
 */
export async function setIgCommentHidden(input: {
  commentId: string
  token: string
  hide: boolean
}): Promise<MetaResult<{ success: boolean }>> {
  if (!isSafeMetaId(input.commentId)) return classifyMetaError(400, null)
  let res: Response
  try {
    res = await fetch(`${igGraph()}/${input.commentId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        hide: input.hide ? 'true' : 'false',
        access_token: input.token,
      }),
    })
  } catch {
    return classifyMetaError(0, null)
  }
  const body = (await res.json().catch(() => null)) as unknown
  if (!res.ok) return classifyMetaError(res.status, body)
  const success = asRecord(body)?.success
  return { ok: true, data: { success: success !== false } }
}
