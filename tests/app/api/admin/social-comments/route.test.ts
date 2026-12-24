/**
 * /api/admin/social/comments — 봇이 숨긴 댓글 목록 + 숨김 해제 버튼 (LLM 없음).
 * 진짜 미들웨어 + 진짜 hiddenStore 를 인메모리 Redis 위에서. Meta 호출은 fetch spy.
 *
 * 핀: 목록·오늘 숨김 수·켜짐 여부·모드(기본 shadow) · 해제 = POST hide=false (DELETE 없음) ·
 * 해제 후 락 'unhidden'(봇이 다시 숨기지 않음) · 목록에서 밀려난 댓글도 댓글당 기록 또는 락
 * 'hidden' 으로 해제 가능 · 그림자 모드 기록은 409 · 봇이 숨기지 않은 댓글은 404 · 두 번째 해제 409 ·
 * 권한 오류 502 + 감사 · 관리자 아님/CSRF 실패 403 · 잘못된 id 400.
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
vi.mock('@/lib/social/threadsToken', () => ({ getThreadsAccessToken: vi.fn(async () => 'TT') }))
vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'IT') }))

import { GET, POST } from '@/app/api/admin/social/comments/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { csrfGuard } from '@/lib/security/csrf'
import { logAdminAction } from '@/lib/auth/adminAudit'
import { getIgAccessToken } from '@/lib/social/igToken'
import {
  HIDDEN_LIST_KEY,
  hiddenRecordKey,
  hideCountKey,
  hideLockKey,
  type HiddenComment,
} from '@/lib/social/replies/hiddenStore'
import { socialDayKey } from '@/lib/social/dayKey'

const R = () => h.ref as unknown as FakeRedis
const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const URL_BASE = 'http://localhost:3000/api/admin/social/comments'
const originalEnv = process.env
let fetchSpy: ReturnType<typeof vi.spyOn>

function req(method: string, body?: unknown): NextRequest {
  return new NextRequest(new URL(URL_BASE), {
    method,
    headers: { 'content-type': 'application/json', 'user-agent': 'vitest-admin' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
}
const auditRows = () => vi.mocked(logAdminAction).mock.calls.map((c) => c[0])
function ok(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const ENTRY_T: HiddenComment = {
  platform: 'threads',
  commentId: 'c_scam',
  postExternalId: 'T1',
  permalink: 'https://www.threads.net/t/T1',
  rule: 'handle_solicit',
  excerpt: 'DM @reader_xx for a reading',
  at: '2026-12-09T15:00:00.000Z',
}
const ENTRY_I: HiddenComment = {
  platform: 'instagram',
  commentId: 'k_scam',
  postExternalId: 'I1',
  rule: 'messenger',
  excerpt: 'Message him on Telegram',
  at: '2026-12-09T14:00:00.000Z',
}

beforeEach(() => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
  vi.clearAllMocks()
  process.env = { ...originalEnv, SOCIAL_AUTO_REPLY: 'on' }
  delete process.env.SOCIAL_AUTO_HIDE
  delete process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT
  vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
  vi.mocked(csrfGuard).mockReturnValue(null)
  f.store.set(HIDDEN_LIST_KEY, [ENTRY_I, ENTRY_T])
  f.store.set(hideLockKey('threads', 'c_scam'), 'hidden')
  f.store.set(hideLockKey('instagram', 'k_scam'), 'hidden')
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({ success: true }))
})

afterEach(() => {
  fetchSpy.mockRestore()
  process.env = originalEnv
  vi.unstubAllEnvs()
})

describe('GET /api/admin/social/comments', () => {
  it('lists bot-hidden comments newest first with today’s count; no Meta call', async () => {
    R().store.set(hideCountKey(socialDayKey()), 3)
    const res = await GET(req('GET'))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.hidden.map((x: HiddenComment) => x.commentId)).toEqual(['c_scam', 'k_scam'])
    expect(data.autoHide).toMatchObject({
      enabled: true,
      mode: 'shadow',
      dailyLimit: 50,
      today: 3,
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reports mode on when SOCIAL_AUTO_HIDE=on', async () => {
    process.env.SOCIAL_AUTO_HIDE = 'on'
    const { data } = await (await GET(req('GET'))).json()
    expect(data.autoHide).toMatchObject({ enabled: true, mode: 'on' })
  })

  it('reports auto-hide as off when SOCIAL_AUTO_HIDE=off or SOCIAL_AUTO_REPLY is not on', async () => {
    process.env.SOCIAL_AUTO_HIDE = 'off'
    expect((await (await GET(req('GET'))).json()).data.autoHide.enabled).toBe(false)
    delete process.env.SOCIAL_AUTO_HIDE
    delete process.env.SOCIAL_AUTO_REPLY
    expect((await (await GET(req('GET'))).json()).data.autoHide.enabled).toBe(false)
  })

  it('Redis down → empty list, not an error', async () => {
    R().up = false
    const res = await GET(req('GET'))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.hidden).toEqual([])
    expect(data.autoHide.today).toBe(0)
  })
})

describe('POST /api/admin/social/comments (unhide)', () => {
  it('Threads: POST hide=false to manage_reply, lock → unhidden, entry marked, audited', async () => {
    const res = await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))
    expect(res.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(String(url)).toBe('https://graph.threads.net/v1.0/c_scam/manage_reply')
    expect(init.method).toBe('POST')
    const form = Object.fromEntries(new URLSearchParams(String(init.body)))
    expect(form).toEqual({ hide: 'false', access_token: 'TT' })

    expect(R().store.get(hideLockKey('threads', 'c_scam'))).toBe('unhidden')
    const { data } = await res.json()
    const entry = data.hidden.find((x: HiddenComment) => x.commentId === 'c_scam')
    expect(entry).toMatchObject({ unhiddenBy: 'admin@example.com' })
    expect(typeof entry.unhiddenAt).toBe('string')
    expect(auditRows()).toEqual([
      expect.objectContaining({
        adminEmail: 'admin@example.com',
        action: 'social.comment.unhide',
        targetType: 'social_agent',
        targetId: 'threads:c_scam',
        success: true,
        metadata: expect.objectContaining({
          via: 'button',
          platform: 'threads',
          commentId: 'c_scam',
          rule: 'handle_solicit',
        }),
      }),
    ])
  })

  it('Instagram: POST hide=false to /{comment-id}', async () => {
    const res = await POST(req('POST', { platform: 'instagram', commentId: 'k_scam' }))
    expect(res.status).toBe(200)
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(String(url)).toBe('https://graph.instagram.com/v21.0/k_scam')
    expect(new URLSearchParams(String(init.body)).get('hide')).toBe('false')
    expect(R().store.get(hideLockKey('instagram', 'k_scam'))).toBe('unhidden')
  })

  it('a second unhide is 409; nothing sent', async () => {
    await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))
    fetchSpy.mockClear()
    const res = await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))
    expect(res.status).toBe(409)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a hide pushed off the list is still unhidden via its per-comment record', async () => {
    R().store.set(HIDDEN_LIST_KEY, [ENTRY_I])
    R().store.set(hiddenRecordKey('threads', 'c_scam'), ENTRY_T)
    const res = await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))
    expect(res.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(R().store.get(hideLockKey('threads', 'c_scam'))).toBe('unhidden')
    expect(R().store.get(hiddenRecordKey('threads', 'c_scam'))).toMatchObject({
      unhiddenBy: 'admin@example.com',
    })
    // 두 번째는 409(기록에 해제가 남았다).
    fetchSpy.mockClear()
    expect((await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))).status).toBe(409)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('no list entry and no record, but the bot hide lock says hidden ⇒ unhide still works', async () => {
    R().store.set(HIDDEN_LIST_KEY, [])
    const res = await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))
    expect(res.status).toBe(200)
    expect(R().store.get(hideLockKey('threads', 'c_scam'))).toBe('unhidden')
    expect(auditRows()).toEqual([
      expect.objectContaining({ action: 'social.comment.unhide', success: true }),
    ])
    // 이제 락이 'unhidden' — 다시 누르면 409.
    fetchSpy.mockClear()
    expect((await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))).status).toBe(409)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a shadow-mode record (never actually hidden) is 409 — nothing sent', async () => {
    R().store.set(HIDDEN_LIST_KEY, [{ ...ENTRY_T, shadow: true }])
    R().store.set(hideLockKey('threads', 'c_scam'), 'shadow')
    const res = await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))
    expect(res.status).toBe(409)
    expect(JSON.stringify(await res.json())).toContain('not_hidden')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a comment the bot did not hide is 404 — not a way to touch arbitrary comments', async () => {
    const res = await POST(req('POST', { platform: 'threads', commentId: 'someone_else' }))
    expect(res.status).toBe(404)
    // 락이 'failed'·'shadow'·'pending' 인 댓글도 봇이 숨긴 댓글이 아니다.
    for (const v of ['failed', 'shadow', 'pending']) {
      R().store.set(hideLockKey('threads', 'other_id'), v)
      expect((await POST(req('POST', { platform: 'threads', commentId: 'other_id' }))).status).toBe(
        404
      )
    }
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(auditRows()).toEqual([])
  })

  it('bad payload / unsafe id → 400, nothing sent', async () => {
    for (const body of [
      { platform: 'threads', commentId: '../me' },
      { platform: 'x', commentId: 'c_scam' },
      'not json',
    ]) {
      const res = await POST(req('POST', body))
      expect(res.status).toBe(400)
    }
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('permission error → 502 meta_permission, says to connect again, audited as failed, lock kept', async () => {
    fetchSpy.mockResolvedValue(ok({ error: { code: 10, type: 'OAuthException' } }, 400))
    const res = await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))
    expect(res.status).toBe(502)
    const { error } = await res.json()
    expect(error.code).toBe('meta_permission')
    expect(error.message).toBe('댓글을 다룰 권한이 없어요. 새로 연결한 뒤에 다시 눌러 주세요.')
    expect(R().store.get(hideLockKey('threads', 'c_scam'))).toBe('hidden')
    // 까닭은 나눈 이름으로, 플랫폼의 숫자 답은 고칠 때 보게 따로 남는다.
    expect(auditRows()).toEqual([
      expect.objectContaining({
        action: 'social.comment.unhide',
        success: false,
        errorMessage: 'meta_permission',
        metadata: expect.objectContaining({ detail: 'http_400 code_10' }),
      }),
    ])
  })

  it('no platform token → 503 in plain Korean, nothing sent', async () => {
    vi.mocked(getIgAccessToken).mockResolvedValueOnce(null as never)
    const res = await POST(req('POST', { platform: 'instagram', commentId: 'k_scam' }))
    expect(res.status).toBe(503)
    expect((await res.json()).error.message).toBe('인스타그램이 사이트에 연결돼 있지 않아요.')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('non-admin → 403 on GET and POST; nothing sent or audited', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    expect((await GET(req('GET'))).status).toBe(403)
    expect((await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))).status).toBe(403)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(auditRows()).toEqual([])
  })

  it('CSRF failure → 403 before anything happens', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VITEST', 'false')
    vi.mocked(csrfGuard).mockReturnValue(
      new Response(JSON.stringify({ error: 'csrf_validation_failed' }), { status: 403 }) as never
    )
    const res = await POST(req('POST', { platform: 'threads', commentId: 'c_scam' }))
    expect(res.status).toBe(403)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(R().store.get(hideLockKey('threads', 'c_scam'))).toBe('hidden')
  })
})
