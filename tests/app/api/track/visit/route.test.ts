/**
 * Tests for Anonymous Visit Beacon — POST /api/track/visit
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    remaining: 239,
    reset: Date.now() + 60000,
    limit: 240,
    headers: new Headers(),
  }),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '203.0.113.7') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/db/prisma', () => ({ prisma: { pageView: { create: vi.fn() } } }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { POST } from '@/app/api/track/visit/route'
import { getServerSession } from '@/lib/auth/session'
import { prisma } from '@/lib/db/prisma'

const UA_DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36'
const UA_BOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

function req(body: Record<string, unknown>, ua = UA_DESKTOP): NextRequest {
  return new NextRequest('http://localhost:3000/api/track/visit', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': ua, host: 'localhost' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/track/visit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getServerSession).mockResolvedValue(null)
  })

  it('records an anonymous pageview', async () => {
    const res = await POST(req({ path: '/tarot', referrer: 'https://google.com/search' }))
    expect(res.status).toBe(200)
    expect(prisma.pageView.create).toHaveBeenCalledTimes(1)
    const arg = vi.mocked(prisma.pageView.create).mock.calls[0][0].data
    expect(arg).toMatchObject({
      path: '/tarot',
      isLoggedIn: false,
      userId: null,
      device: 'desktop',
      referrerHost: 'google.com',
    })
    expect(typeof arg.visitorId).toBe('string')
    expect((arg.visitorId as string).length).toBe(32)
  })

  it('marks logged-in visits and attaches userId', async () => {
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'user-9', email: 'a@b.com' },
      expires: '2099-01-01',
    } as never)
    await POST(req({ path: '/mypage' }))
    const arg = vi.mocked(prisma.pageView.create).mock.calls[0][0].data
    expect(arg).toMatchObject({ path: '/mypage', isLoggedIn: true, userId: 'user-9' })
  })

  it('skips admin paths without writing', async () => {
    const res = await POST(req({ path: '/admin/visitors' }))
    expect(res.status).toBe(200)
    expect(prisma.pageView.create).not.toHaveBeenCalled()
  })

  it('skips API and asset paths', async () => {
    await POST(req({ path: '/api/foo' }))
    await POST(req({ path: '/logo.png' }))
    expect(prisma.pageView.create).not.toHaveBeenCalled()
  })

  it('skips bots', async () => {
    const res = await POST(req({ path: '/tarot' }, UA_BOT))
    expect(res.status).toBe(200)
    expect(prisma.pageView.create).not.toHaveBeenCalled()
  })

  it('drops the query string from the path', async () => {
    await POST(req({ path: '/tarot?utm_source=x#frag' }))
    expect(vi.mocked(prisma.pageView.create).mock.calls[0][0].data.path).toBe('/tarot')
  })

  it('counts every table of the zodiac as one page, so nobody can read who sat there', async () => {
    await POST(req({ path: '/korean-zodiac/table/ox-rabbit-snake' }))
    expect(vi.mocked(prisma.pageView.create).mock.calls[0][0].data.path).toBe(
      '/korean-zodiac/table'
    )
  })

  it('ignores same-origin referrer', async () => {
    await POST(req({ path: '/tarot', referrer: 'http://localhost/home' }))
    expect(vi.mocked(prisma.pageView.create).mock.calls[0][0].data.referrerHost).toBeNull()
  })

  it('stores sanitised UTM fields and the in-app flag (no raw UA)', async () => {
    const UA_THREADS =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Barcelona 339.0.0.19.106'
    await POST(
      req(
        {
          path: '/free',
          referrer: '',
          utm_source: 'Threads',
          utm_medium: 'bio link',
          utm_campaign: 'x'.repeat(200) + '<>',
        },
        UA_THREADS
      )
    )
    const call = vi.mocked(prisma.pageView.create).mock.calls[0][0] as {
      data: Record<string, unknown>
      select?: unknown
    }
    expect(call.data).toMatchObject({
      path: '/free',
      utmSource: 'threads',
      utmMedium: 'bio_link',
      inApp: 'threads',
      referrerHost: null,
    })
    expect(call.data.utmCampaign).toBe('x'.repeat(64))
    // 원본 UA 는 어떤 필드에도 저장하지 않는다.
    expect(JSON.stringify(call.data)).not.toContain('Barcelona')
    // RETURNING 을 id 로 좁힌다(마이그레이션 전 DB 에서도 재시도 INSERT 가 되게).
    expect(call.select).toEqual({ id: true })
  })

  it('does not store an email address passed as a UTM tag', async () => {
    await POST(
      req({
        path: '/free',
        utm_source: 'newsletter',
        utm_medium: 'email',
        utm_campaign: 'jane.doe@gmail.com',
      })
    )
    const data = vi.mocked(prisma.pageView.create).mock.calls[0][0].data as Record<string, unknown>
    expect(data).toMatchObject({ utmSource: 'newsletter', utmMedium: 'email', utmCampaign: null })
    expect(JSON.stringify(data)).not.toContain('gmail')
  })

  it('records inApp none and null UTMs for a normal browser without tags', async () => {
    await POST(req({ path: '/tarot' }))
    const data = vi.mocked(prisma.pageView.create).mock.calls[0][0].data as Record<string, unknown>
    expect(data).toMatchObject({
      inApp: 'none',
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
    })
  })

  it('flags Instagram and Facebook in-app browsers', async () => {
    await POST(
      req(
        { path: '/free' },
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Instagram 312.0.0.34.111'
      )
    )
    await POST(req({ path: '/free' }, 'Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/450.0.0]'))
    const calls = vi.mocked(prisma.pageView.create).mock.calls
    expect((calls[0][0].data as Record<string, unknown>).inApp).toBe('instagram')
    expect((calls[1][0].data as Record<string, unknown>).inApp).toBe('facebook')
  })

  it('does not drop the pageview when a utm value has the wrong type', async () => {
    const res = await POST(req({ path: '/free', utm_source: { evil: true }, utm_medium: 5 }))
    expect(res.status).toBe(200)
    const data = vi.mocked(prisma.pageView.create).mock.calls[0][0].data as Record<string, unknown>
    expect(data).toMatchObject({ path: '/free', utmSource: null, utmMedium: null })
  })

  it('retries without source fields when the columns are missing (migration not applied)', async () => {
    vi.mocked(prisma.pageView.create)
      .mockRejectedValueOnce(
        Object.assign(new Error('The column `utmSource` does not exist'), { code: 'P2022' })
      )
      .mockResolvedValueOnce({ id: 'pv1' } as never)
    const res = await POST(req({ path: '/free', utm_source: 'threads' }))
    expect(res.status).toBe(200)
    expect((await res.json()).data).toMatchObject({ ok: true })
    const calls = vi.mocked(prisma.pageView.create).mock.calls
    expect(calls).toHaveLength(2)
    const retry = calls[1][0].data as Record<string, unknown>
    expect(retry.path).toBe('/free')
    expect('utmSource' in retry).toBe(false)
    expect('inApp' in retry).toBe(false)
  })

  it('other DB errors are swallowed as skipped without a retry', async () => {
    vi.mocked(prisma.pageView.create).mockRejectedValueOnce(
      Object.assign(new Error('relation "PageView" does not exist'), { code: 'P2021' })
    )
    const res = await POST(req({ path: '/free' }))
    expect(res.status).toBe(200)
    expect((await res.json()).data).toMatchObject({ skipped: true })
    expect(prisma.pageView.create).toHaveBeenCalledTimes(1)
  })
})
