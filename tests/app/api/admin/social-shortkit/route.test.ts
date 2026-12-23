/**
 * /api/admin/social/shortkit (목록) · /api/admin/social/shortkit/render (즉석 렌더).
 * 진짜 미들웨어(어드민 가드·레이트리밋 설정) + 인메모리 Redis. ffmpeg 는 돌지 않는다
 * (renderShortVideo 모킹) — 가드·검증·동시 1개 락·응답 형태만 본다. CSRF 는 미들웨어가
 * 테스트 환경에서 건너뛰므로(context.ts) 여기서 보지 않는다.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import type { FakeRedis } from '../../../../lib/social/agent/fakeRedis'
import type { SocialPostDraft } from '@/lib/social/types'

const h = vi.hoisted(() => ({
  ref: null as null | { up: boolean },
  getDrafts: vi.fn(),
  render: vi.fn(),
  put: vi.fn(),
}))

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 5,
    reset: Date.now() + 60000,
    limit: 6,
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
vi.mock('@/lib/social/draftStore', () => ({ getDrafts: h.getDrafts, updateDraft: vi.fn() }))
vi.mock('@vercel/blob', () => ({ put: h.put }))
vi.mock('@/lib/social/shortVideoKit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/social/shortVideoKit')>()
  return { ...actual, renderShortVideo: h.render }
})

import { GET } from '@/app/api/admin/social/shortkit/route'
import { POST } from '@/app/api/admin/social/shortkit/render/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { csrfGuard } from '@/lib/security/csrf'
import { rateLimit } from '@/lib/rateLimit'

const R = () => h.ref as unknown as FakeRedis
const LOCK_KEY = 'social:lock:shortkit-render'
const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const originalEnv = process.env

function draft(id: string, o: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id,
    date: '2026-12-10',
    locale: 'en',
    category: 'saju',
    cardName: 'Water-Rat day',
    cardImage: '/api/social/card?v=saju&t=x&h=y&lang=en',
    isReversed: false,
    hook: 'A Water-Rat day rewards quiet planning',
    variants: [
      {
        platform: 'instagram',
        caption:
          'Water days in saju favor listening over pushing. Rat is the first of the twelve branches. It marks the start of a new cycle.',
        hashtags: ['#saju'],
      },
    ],
    status: 'approved',
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
    ...o,
  }
}

function getReq(query = ''): NextRequest {
  return new NextRequest(new URL(`http://localhost:3000/api/admin/social/shortkit${query}`), {
    method: 'GET',
    headers: { 'user-agent': 'vitest-admin' },
  })
}

function postReq(body: unknown): NextRequest {
  return new NextRequest(new URL('http://localhost:3000/api/admin/social/shortkit/render'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'vitest-admin' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

const okBody = { date: '2026-12-10', draftId: 'draft-1' }

beforeEach(() => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
  vi.clearAllMocks()
  process.env = { ...originalEnv }
  delete process.env.BLOB_READ_WRITE_TOKEN
  vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
  vi.mocked(csrfGuard).mockReturnValue(null)
  h.getDrafts.mockResolvedValue([draft('draft-1'), draft('draft-2', { status: 'rejected' })])
  h.render.mockResolvedValue({ mp4: Buffer.from('fake-mp4-bytes'), kind: 'kinetic' })
  h.put.mockImplementation(async (path: string) => ({
    url: `https://abc.public.blob.vercel-storage.com/${path}`,
  }))
})

afterEach(() => {
  process.env = originalEnv
})

describe('GET /api/admin/social/shortkit — admin guard', () => {
  it('401 without a session, 403 for a non-admin; no draft read', async () => {
    vi.mocked(getServerSession).mockResolvedValue(null)
    expect((await GET(getReq())).status).toBe(401)
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    expect((await GET(getReq())).status).toBe(403)
    expect(h.getDrafts).not.toHaveBeenCalled()
  })

  it('returns items, the last 7 ET days and the exact bio links', async () => {
    process.env.NEXT_PUBLIC_BASE_URL = 'https://destinypal.com'
    const res = await GET(getReq('?date=2026-12-10'))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(h.getDrafts).toHaveBeenCalledWith('2026-12-10')
    expect(data.date).toBe('2026-12-10')
    expect(data.days).toHaveLength(7)
    expect(data.bioLinks).toEqual({
      tiktok: 'https://destinypal.com/free?utm_source=tiktok&utm_medium=bio',
      youtube: 'https://destinypal.com/free?utm_source=youtube&utm_medium=bio',
    })
    // 반려 초안은 빠진다.
    expect(data.items.map((i: { draftId: string }) => i.draftId)).toEqual(['draft-1'])
    expect(data.items[0].copy.tiktokCaption.endsWith('free reading: destinypal.com/free')).toBe(
      true
    )
  })

  it('a malformed date falls back to today (ET)', async () => {
    const { data } = await (await GET(getReq('?date=../../etc'))).json()
    expect(data.date).toBe(data.today)
  })
})

describe('POST /api/admin/social/shortkit/render — guard + validation', () => {
  it('401 without a session, 403 for a non-admin — never renders', async () => {
    vi.mocked(getServerSession).mockResolvedValue(null)
    expect((await POST(postReq(okBody))).status).toBe(401)
    vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    expect((await POST(postReq(okBody))).status).toBe(403)
    expect(h.render).not.toHaveBeenCalled()
  })

  it('uses a tight admin rate limit (6 per minute)', async () => {
    await POST(postReq(okBody))
    const opts = vi.mocked(rateLimit).mock.calls.map((c) => c[1] as { limit: number })
    expect(opts.some((o) => o.limit === 6)).toBe(true)
  })

  it.each([
    [{}],
    [{ date: '2026-12-10' }],
    [{ date: 'yesterday', draftId: 'draft-1' }],
    [{ date: '2026-12-10', draftId: '../etc/passwd' }],
    ['not json'],
  ])('rejects a bad body %j with 422', async (body) => {
    const res = await POST(postReq(body))
    expect(res.status).toBe(422)
    expect(h.render).not.toHaveBeenCalled()
  })

  it('404 for an unknown or rejected draft', async () => {
    expect((await POST(postReq({ ...okBody, draftId: 'nope' }))).status).toBe(404)
    expect((await POST(postReq({ ...okBody, draftId: 'draft-2' }))).status).toBe(404)
    expect(h.render).not.toHaveBeenCalled()
  })
})

describe('POST /api/admin/social/shortkit/render — render', () => {
  it('returns the MP4 bytes as an attachment and releases the lock', async () => {
    const res = await POST(postReq(okBody))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('video/mp4')
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="destinypal-2026-12-10-saju-a-draft-1\.mp4"$/
    )
    expect(res.headers.get('x-render-kind')).toBe('kinetic')
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe('fake-mp4-bytes')
    expect(h.render).toHaveBeenCalledTimes(1)
    expect(R().log).toContain(`setnx:${LOCK_KEY}`)
    expect(R().store.has(LOCK_KEY)).toBe(false)
    expect(h.put).not.toHaveBeenCalled()
  })

  it('503 render_in_progress while another instance holds the lock', async () => {
    R().store.set(LOCK_KEY, 'other')
    const res = await POST(postReq(okBody))
    expect(res.status).toBe(503)
    expect(JSON.stringify(await res.json())).toContain('render_in_progress')
    expect(h.render).not.toHaveBeenCalled()
    expect(R().store.get(LOCK_KEY)).toBe('other')
  })

  it('only one render at a time inside an instance (even with Redis down)', async () => {
    R().up = false
    let finish: (v: unknown) => void = () => {}
    h.render.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    const first = POST(postReq(okBody))
    await vi.waitFor(() => expect(h.render).toHaveBeenCalledTimes(1))
    const second = await POST(postReq(okBody))
    expect(second.status).toBe(503)
    finish({ mp4: Buffer.from('a'), kind: 'kenburns' })
    expect((await first).status).toBe(200)
    // 끝나면 다시 렌더할 수 있다.
    expect((await POST(postReq(okBody))).status).toBe(200)
  })

  it('stores a per-request token and releases with compare-and-delete (never a blind delete)', async () => {
    let held: unknown = null
    h.render.mockImplementationOnce(async () => {
      held = R().store.get(LOCK_KEY)
      return { mp4: Buffer.from('a'), kind: 'kinetic' }
    })
    expect((await POST(postReq(okBody))).status).toBe(200)
    expect(typeof held).toBe('string')
    expect(held).toMatch(/^[0-9a-f-]{36}$/)
    expect(R().log).toContain(`delifvalue:${LOCK_KEY}`)
    expect(R().log).not.toContain(`del:${LOCK_KEY}`)
    expect(R().store.has(LOCK_KEY)).toBe(false)
  })

  it('a render that outlives the lock TTL does not delete the lock a newer render took', async () => {
    h.render.mockImplementationOnce(async () => {
      // TTL 이 지나 키가 사라지고 다른 렌더가 다시 잡은 상황.
      R().store.set(LOCK_KEY, 'newer-render-token')
      return { mp4: Buffer.from('a'), kind: 'kinetic' }
    })
    expect((await POST(postReq(okBody))).status).toBe(200)
    expect(R().store.get(LOCK_KEY)).toBe('newer-render-token')
  })

  it('500 render_failed when both renderers fail; lock released', async () => {
    h.render.mockResolvedValueOnce(null)
    const res = await POST(postReq(okBody))
    expect(res.status).toBe(500)
    expect(R().store.has(LOCK_KEY)).toBe(false)
  })

  it('a file over the inline limit goes through Blob when configured (JSON downloadUrl)', async () => {
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    h.render.mockResolvedValueOnce({ mp4: Buffer.alloc(4_100_000), kind: 'kinetic' })
    const res = await POST(postReq(okBody))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(h.put.mock.calls[0][0]).toBe('social/shortkit/2026-12-10-draft-1-kinetic.mp4')
    expect(data.downloadUrl).toBe(
      'https://abc.public.blob.vercel-storage.com/social/shortkit/2026-12-10-draft-1-kinetic.mp4?download=1'
    )
  })
})
