/**
 * Instagram 댓글 클라이언트 — fetch mock, 네트워크 없음.
 * 요청 URL/필드, 선택 필드 파싱(from·hidden·중첩 답글), 답글 POST 파라미터, 에러 분류.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  getIgIdentity,
  listIgComments,
  parseIgComment,
  postIgReply,
  setIgCommentHidden,
} from '@/lib/social/replies/igComments'

const fetchMock = vi.fn()
const ORIGINAL_FETCH = global.fetch

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock as unknown as typeof fetch
})
afterEach(() => {
  global.fetch = ORIGINAL_FETCH
})

describe('getIgIdentity', () => {
  it('reads user_id + username (falls back to id)', async () => {
    fetchMock.mockResolvedValueOnce(json({ user_id: '178', username: 'destinypal' }))
    expect(await getIgIdentity('tok')).toEqual({
      ok: true,
      data: { userId: '178', username: 'destinypal' },
    })
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://graph.instagram.com/v21.0/me?fields=user_id,username&access_token=tok'
    )
    fetchMock.mockResolvedValueOnce(json({ id: '9' }))
    expect(await getIgIdentity('tok')).toEqual({
      ok: true,
      data: { userId: '9', username: undefined },
    })
  })
})

describe('listIgComments', () => {
  it('requests the SPEC fields and normalises comments', async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        data: [
          {
            id: '1',
            text: 'so true',
            timestamp: '2026-12-09T10:00:00+0000',
            username: 'ann',
            from: { id: 'f1', username: 'ann' },
            hidden: false,
            replies: { data: [{ id: '2', username: 'destinypal', from: { id: 'ig1' } }] },
          },
          { id: '3', from: { username: 'bob' }, hidden: true },
          { text: 'no id' },
        ],
      })
    )
    const r = await listIgComments('555', 'tok')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data).toEqual([
      {
        id: '1',
        text: 'so true',
        username: 'ann',
        fromId: 'f1',
        timestamp: '2026-12-09T10:00:00+0000',
        hidden: false,
        replies: [{ id: '2', username: 'destinypal', fromId: 'ig1' }],
      },
      {
        id: '3',
        text: '',
        username: 'bob',
        fromId: undefined,
        timestamp: undefined,
        hidden: true,
        replies: [],
      },
    ])
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe('https://graph.instagram.com/v21.0/555/comments')
    expect(url.searchParams.get('fields')).toBe(
      'id,text,timestamp,username,from{id,username},hidden,replies{id,username,from{id}}'
    )
    expect(url.searchParams.get('access_token')).toBe('tok')
  })

  it('classifies a missing comments scope as permission', async () => {
    fetchMock.mockResolvedValueOnce(
      json({ error: { code: 10, message: 'needs instagram_business_manage_comments' } }, 400)
    )
    const r = await listIgComments('555', 'tok')
    expect(!r.ok && r.kind).toBe('permission')
  })

  it('handles a parse-only edge: string hidden flag', () => {
    expect(parseIgComment({ id: '1', hidden: 'true' })?.hidden).toBe(true)
  })
})

describe('postIgReply', () => {
  it('POSTs message + access_token to /{comment-id}/replies', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 'R9' }))
    const r = await postIgReply({ commentId: '1', token: 'tok', text: 'thank you!' })
    expect(r).toEqual({ ok: true, data: { id: 'R9' } })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://graph.instagram.com/v21.0/1/replies')
    expect(init.method).toBe('POST')
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      message: 'thank you!',
      access_token: 'tok',
    })
  })

  it('never retries (one POST = one reply)', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500))
    const r = await postIgReply({ commentId: '1', token: 'tok', text: 'hi' })
    expect(!r.ok && r.kind).toBe('transient')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('network error is transient; unsafe id never fetches', async () => {
    fetchMock.mockRejectedValueOnce(new Error('reset'))
    const r = await postIgReply({ commentId: '1', token: 'tok', text: 'hi' })
    expect(!r.ok && r.kind).toBe('transient')
    const bad = await postIgReply({ commentId: 'a/b', token: 'tok', text: 'hi' })
    expect(bad.ok).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('setIgCommentHidden', () => {
  it('POSTs hide=true|false to /{comment-id} (never DELETE)', async () => {
    fetchMock.mockResolvedValue(json({ success: true }))
    expect(await setIgCommentHidden({ commentId: 'k1', token: 'TK', hide: true })).toEqual({
      ok: true,
      data: { success: true },
    })
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://graph.instagram.com/v21.0/k1')
    expect(fetchMock.mock.calls[0][1].method).toBe('POST')
    const form = Object.fromEntries(new URLSearchParams(String(fetchMock.mock.calls[0][1].body)))
    expect(form).toEqual({ hide: 'true', access_token: 'TK' })
    await setIgCommentHidden({ commentId: 'k1', token: 'TK', hide: false })
    const form2 = Object.fromEntries(new URLSearchParams(String(fetchMock.mock.calls[1][1].body)))
    expect(form2.hide).toBe('false')
  })

  it('classifies a missing comments scope as permission; unsafe id never fetches', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: 10, type: 'OAuthException' } }, 400))
    const r = await setIgCommentHidden({ commentId: 'k1', token: 'TK', hide: true })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.kind).toBe('permission')
    fetchMock.mockClear()
    const bad = await setIgCommentHidden({ commentId: 'a/b', token: 'TK', hide: true })
    expect(bad.ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
