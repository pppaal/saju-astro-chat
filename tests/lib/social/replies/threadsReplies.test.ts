/**
 * Threads 댓글 클라이언트 — fetch mock, 네트워크 없음.
 * 요청 URL/파라미터, 선택 필드 파싱, 페이지 이동, 2단계 답글 게시(reply_to_id),
 * 재시도 정책, 에러 분류를 핀한다.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  getThreadsIdentity,
  listThreadsChildReplies,
  listThreadsComments,
  parseThreadsComment,
  postThreadsReply,
  setThreadsReplyHidden,
} from '@/lib/social/replies/threadsReplies'

const fetchMock = vi.fn()
const ORIGINAL_FETCH = global.fetch

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function formOf(init: RequestInit | undefined): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(String(init?.body ?? '')))
}

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock as unknown as typeof fetch
})
afterEach(() => {
  global.fetch = ORIGINAL_FETCH
})

describe('getThreadsIdentity', () => {
  it('reads id + username from /me', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 'u1', username: 'destinypal' }))
    const r = await getThreadsIdentity('tok/en')
    expect(r).toEqual({ ok: true, data: { id: 'u1', username: 'destinypal' } })
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toBe('https://graph.threads.net/v1.0/me?fields=id,username&access_token=tok%2Fen')
  })

  it('classifies a missing-scope error', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 10, type: 'OAuthException' } }, 400))
    const r = await getThreadsIdentity('t')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.kind).toBe('permission')
  })
})

describe('listThreadsComments', () => {
  it('requests depth-1 replies with the SPEC field list and parses optional fields', async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        data: [
          {
            id: '111',
            text: 'love this',
            username: 'ann',
            timestamp: '2026-12-09T10:00:00+0000',
            has_replies: false,
            is_reply_owned_by_me: false,
            hide_status: 'NOT_HUSHED',
          },
          { id: '222' },
          { id: '../evil', text: 'x' },
          'garbage',
        ],
      })
    )
    const r = await listThreadsComments('999', 'tok')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data).toEqual([
      {
        id: '111',
        text: 'love this',
        username: 'ann',
        timestamp: '2026-12-09T10:00:00+0000',
        hasReplies: false,
        ownedByMe: false,
        hideStatus: 'NOT_HUSHED',
      },
      {
        id: '222',
        text: '',
        username: undefined,
        timestamp: undefined,
        hasReplies: undefined,
        ownedByMe: undefined,
        hideStatus: undefined,
      },
    ])
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe('https://graph.threads.net/v1.0/999/replies')
    expect(url.searchParams.get('fields')).toBe(
      'id,text,username,timestamp,has_replies,is_reply_owned_by_me,hide_status'
    )
    expect(url.searchParams.get('reverse')).toBe('false')
    expect(url.searchParams.get('access_token')).toBe('tok')
  })

  it('follows the after cursor (bounded) and keeps earlier pages on a later failure', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ data: [{ id: '1' }], paging: { cursors: { after: 'C1' }, next: 'https://x' } })
      )
      .mockResolvedValueOnce(json({ error: { code: 1 } }, 500))
    const r = await listThreadsComments('999', 'tok')
    expect(r.ok && r.data.map((c) => c.id)).toEqual(['1'])
    expect(new URL(String(fetchMock.mock.calls[1][0])).searchParams.get('after')).toBe('C1')
  })

  it('stops after 3 pages', async () => {
    fetchMock.mockImplementation(async () =>
      json({ data: [{ id: '1' }], paging: { cursors: { after: 'C' }, next: 'https://x' } })
    )
    await listThreadsComments('999', 'tok')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('first-page failure is returned classified; network error is transient', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 4 } }, 400))
    const a = await listThreadsComments('999', 'tok')
    expect(!a.ok && a.kind).toBe('rate_limit')
    fetchMock.mockRejectedValueOnce(new Error('ECONNRESET'))
    const b = await listThreadsComments('999', 'tok')
    expect(!b.ok && b.kind).toBe('transient')
  })

  it('refuses unsafe media ids without fetching', async () => {
    const r = await listThreadsComments('../me', 'tok')
    expect(r.ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('listThreadsChildReplies', () => {
  it('lists children with ownership', async () => {
    fetchMock.mockResolvedValueOnce(
      json({ data: [{ id: '5', username: 'destinypal', is_reply_owned_by_me: true }] })
    )
    const r = await listThreadsChildReplies('111', 'tok')
    expect(r).toEqual({ ok: true, data: [{ id: '5', username: 'destinypal', ownedByMe: true }] })
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.pathname).toBe('/v1.0/111/replies')
    expect(url.searchParams.get('fields')).toBe('id,username,is_reply_owned_by_me')
  })
})

describe('parseThreadsComment', () => {
  it('accepts string booleans', () => {
    expect(parseThreadsComment({ id: '1', has_replies: 'true' })?.hasReplies).toBe(true)
  })
})

describe('postThreadsReply', () => {
  it('creates a TEXT container with reply_to_id, then publishes it', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 'C1' })).mockResolvedValueOnce(json({ id: 'R1' }))
    const r = await postThreadsReply({
      userId: 'u1',
      token: 'tok',
      replyToId: '111',
      text: 'hi there',
    })
    expect(r).toEqual({ ok: true, data: { id: 'R1' } })
    const [u1, i1] = fetchMock.mock.calls[0]
    expect(u1).toBe('https://graph.threads.net/v1.0/u1/threads')
    expect(i1.method).toBe('POST')
    expect(formOf(i1)).toEqual({
      media_type: 'TEXT',
      text: 'hi there',
      reply_to_id: '111',
      access_token: 'tok',
    })
    const [u2, i2] = fetchMock.mock.calls[1]
    expect(u2).toBe('https://graph.threads.net/v1.0/u1/threads_publish')
    expect(formOf(i2)).toEqual({ creation_id: 'C1', access_token: 'tok' })
  })

  it('retries the publish step only on transient errors', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ id: 'C1' }))
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({ id: 'R2' }))
    const r = await postThreadsReply({
      userId: 'u1',
      token: 'tok',
      replyToId: '111',
      text: 'hi there',
      retryDelaysMs: [0, 0],
    })
    expect(r).toEqual({ ok: true, data: { id: 'R2' } })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('does not retry a rate limit / permanent error', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 'C1' })).mockResolvedValueOnce(json({}, 429))
    const r = await postThreadsReply({
      userId: 'u1',
      token: 'tok',
      replyToId: '111',
      text: 'hi',
      retryDelaysMs: [0, 0],
    })
    expect(!r.ok && r.kind).toBe('rate_limit')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('container failure returns its classification and never publishes', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 200 } }, 400))
    const r = await postThreadsReply({ userId: 'u1', token: 'tok', replyToId: '111', text: 'hi' })
    expect(!r.ok && r.kind).toBe('permission')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('exhausted transient retries stay transient', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 'C1' })).mockResolvedValue(json({}, 500))
    const r = await postThreadsReply({
      userId: 'u1',
      token: 'tok',
      replyToId: '111',
      text: 'hi',
      retryDelaysMs: [0, 0],
    })
    expect(!r.ok && r.kind).toBe('transient')
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })
})

describe('setThreadsReplyHidden', () => {
  it('POSTs hide=true|false to /{reply-id}/manage_reply (never DELETE)', async () => {
    fetchMock.mockResolvedValue(json({ success: true }))
    expect(await setThreadsReplyHidden({ replyId: 'r1', token: 'TK', hide: true })).toEqual({
      ok: true,
      data: { success: true },
    })
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://graph.threads.net/v1.0/r1/manage_reply'
    )
    expect(fetchMock.mock.calls[0][1].method).toBe('POST')
    expect(formOf(fetchMock.mock.calls[0][1])).toEqual({ hide: 'true', access_token: 'TK' })
    await setThreadsReplyHidden({ replyId: 'r1', token: 'TK', hide: false })
    expect(formOf(fetchMock.mock.calls[1][1])).toEqual({ hide: 'false', access_token: 'TK' })
  })

  it('classifies a missing threads_manage_replies scope as permission; no retry', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 10, type: 'OAuthException' } }, 400))
    const r = await setThreadsReplyHidden({ replyId: 'r1', token: 'TK', hide: true })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.kind).toBe('permission')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('unsafe id never fetches; network error is transient', async () => {
    const bad = await setThreadsReplyHidden({ replyId: '../x', token: 'TK', hide: true })
    expect(bad.ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockRejectedValueOnce(new Error('net'))
    const r = await setThreadsReplyHidden({ replyId: 'r1', token: 'TK', hide: true })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.kind).toBe('transient')
  })
})
