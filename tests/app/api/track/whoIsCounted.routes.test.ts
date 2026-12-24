/**
 * 누가 방문·단계 수에 들어가는가 — 세 비콘 라우트를 실제 미들웨어와 실제 관리자 확인으로 부른다.
 * 보통 방문자와 회원은 예전처럼 세고, 관리자 · 뺀 기기 · 테스트 브라우저 · 로봇은 세지 않는다.
 *
 * 서버 환경에서 돌린다 — 브라우저 흉내 환경은 요청에서 쿠키 헤더를 지운다.
 * @vitest-environment node
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({
    allowed: true,
    remaining: 100,
    reset: 0,
    limit: 100,
    headers: new Headers(),
  })),
}))
vi.mock('@/lib/request-ip', () => ({ getClientIp: vi.fn(() => '203.0.113.7') }))
vi.mock('@/lib/telemetry', () => ({ captureServerError: vi.fn() }))
vi.mock('@/lib/auth/publicToken', () => ({ requirePublicToken: vi.fn(() => ({ valid: true })) }))
vi.mock('@/lib/security/csrf', () => ({ csrfGuard: vi.fn(() => null) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const h = vi.hoisted(() => ({
  counter: vi.fn(),
  visit: vi.fn(async (_args: unknown) => ({ id: 'v' })),
  step: vi.fn(async (_args: unknown) => ({ id: 's' })),
  user: vi.fn(async (_args: unknown): Promise<unknown> => null),
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: h.counter, recordTiming: vi.fn() }))
vi.mock('@/lib/metrics', () => ({ recordCounter: h.counter, recordTiming: vi.fn() }))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    pageView: { create: h.visit },
    funnelEvent: { create: h.step },
    user: { findUnique: h.user },
  },
}))

import { POST as postVisit } from '@/app/api/track/visit/route'
import { POST as postEvent } from '@/app/api/track/event/route'
import { POST as postFunnel } from '@/app/api/track/funnel/route'
import { getServerSession } from '@/lib/auth/session'
import { TEST_BROWSER_HEADER } from '@/lib/analytics/countMark'

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

const ROUTES = [
  { url: '/api/track/visit', post: postVisit, body: { path: '/tarot' }, stored: h.visit },
  {
    url: '/api/track/visit',
    post: postVisit,
    body: { path: '/integrated-report/result' },
    stored: h.visit,
  },
  { url: '/api/track/event', post: postEvent, body: { type: 'checkout_started' }, stored: h.step },
  { url: '/api/track/funnel', post: postFunnel, body: { event: 'calendar.shown' }, stored: h.step },
] as const

/** 단계 카운터만 — 미들웨어가 스스로 재는 숫자는 뺀다. */
const stepCounts = () => h.counter.mock.calls.filter((c) => String(c[0]).startsWith('funnel.'))

function signIn(id: string, email: string, role: string) {
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id, email },
    expires: '2099-01-01',
  } as never)
  h.user.mockResolvedValue({ role, email })
}

describe.each(ROUTES)('$url', ({ url, post, body, stored }) => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('ADMIN_EMAILS', 'owner@example.com')
    vi.mocked(getServerSession).mockResolvedValue(null)
    h.user.mockResolvedValue(null)
  })

  async function send(headers: Record<string, string> = {}) {
    const res = await post(
      new NextRequest(`http://localhost:3000${url}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': CHROME, ...headers },
        body: JSON.stringify(body),
      })
    )
    expect(res.status).toBe(200)
    return (await res.json()).data as Record<string, unknown>
  }

  const savedRow = () => (stored.mock.calls[0][0] as { data: Record<string, unknown> }).data

  function expectNotCounted(answer: Record<string, unknown>) {
    expect(answer).toEqual({ skipped: true })
    expect(stored).not.toHaveBeenCalled()
    expect(stepCounts()).toEqual([])
  }

  it('an ordinary visitor is counted, without a user and without asking the database who it is', async () => {
    expect(await send({ cookie: 'locale=en; theme=dark' })).toMatchObject({ ok: true })
    expect(stored).toHaveBeenCalledTimes(1)
    expect(savedRow()).toMatchObject({ userId: null, visitorId: expect.stringMatching(/^\w{32}$/) })
    expect(h.user).not.toHaveBeenCalled()
  })

  it('a member is counted under the own account', async () => {
    signIn('member-1', 'member@example.com', 'user')
    expect(await send()).toMatchObject({ ok: true })
    expect(stored).toHaveBeenCalledTimes(1)
    expect(savedRow()).toMatchObject({ userId: 'member-1' })
  })

  it('a member is still counted when the database cannot say who is an admin', async () => {
    signIn('member-1', 'member@example.com', 'user')
    h.user.mockRejectedValue(new Error('db down'))
    expect(await send()).toMatchObject({ ok: true })
    expect(stored).toHaveBeenCalledTimes(1)
  })

  it('a signed-in admin is never counted — known by address', async () => {
    signIn('owner-1', 'owner@example.com', 'user')
    expectNotCounted(await send())
  })

  it('a signed-in admin is never counted — known by role', async () => {
    signIn('owner-2', 'second@example.com', 'admin')
    expectNotCounted(await send())
  })

  it('a marked device is not counted, signed in or not', async () => {
    expectNotCounted(await send({ cookie: 'locale=en; dp_no_count=1' }))
    signIn('member-1', 'member@example.com', 'user')
    expectNotCounted(await send({ cookie: 'dp_no_count=1; locale=en' }))
  })

  it('a test browser is not counted, whatever name it uses', async () => {
    expectNotCounted(await send({ [TEST_BROWSER_HEADER]: '1' }))
    expectNotCounted(
      await send({ 'user-agent': CHROME.replace('Chrome/140', 'HeadlessChrome/140') })
    )
  })

  it('a robot is not counted', async () => {
    expectNotCounted(
      await send({
        'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      })
    )
  })
})
