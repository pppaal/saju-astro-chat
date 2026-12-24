/**
 * 오늘의 타로 카드가 "무료 결과를 본 사람"에 들어가는 길 — 실제 미들웨어와 실제 규칙으로 부른다.
 * 새로 뽑은 카드만 한 번 남고, 같은 날 다시 열면 남지 않는다. 뺀 기기 · 로봇 · 관리자는 남지 않는다.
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
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ set: vi.fn(), get: vi.fn() })),
}))
vi.mock('@/lib/llm/claude', () => ({
  callClaude: vi.fn(async () => ({ text: '{}' })),
  extractJsonObject: vi.fn(() => ({ hook: 'A calm day', message: 'Take one small step.' })),
  isClaudeAvailable: vi.fn(() => true),
}))

const h = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  step: vi.fn(async (_args: unknown): Promise<unknown> => ({ id: 's' })),
  user: vi.fn(async (_args: unknown): Promise<unknown> => null),
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(async (key: string) => h.store.get(key) ?? null),
  cacheSet: vi.fn(async (key: string, value: unknown) => {
    h.store.set(key, value)
    return true
  }),
  cacheIncr: vi.fn(async () => 1),
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: { funnelEvent: { create: h.step }, user: { findUnique: h.user } },
}))

import { POST } from '@/app/api/tarot/daily/route'
import { POST as postFunnel } from '@/app/api/track/funnel/route'
import { getServerSession } from '@/lib/auth/session'
import { callClaude, extractJsonObject } from '@/lib/llm/claude'
import { DAILY_CARD_EVENT } from '@/lib/analytics/resultView'
import { TEST_BROWSER_HEADER } from '@/lib/analytics/countMark'

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

/** 카드를 연다 — 카드는 누구에게나 나온다. 뒤에 남는 기록까지 기다린다. */
async function openCard(headers: Record<string, string> = {}) {
  const res = await POST(
    new NextRequest('http://localhost:3000/api/tarot/daily', {
      method: 'POST',
      headers: { 'user-agent': CHROME, 'x-dp-guest': 'visitor0001', ...headers },
    })
  )
  expect(res.status).toBe(200)
  const { data } = await res.json()
  expect(data.reading.card.name).toBeTruthy()
  await new Promise((done) => setTimeout(done, 0))
  return data as { fresh: boolean }
}

beforeEach(() => {
  vi.clearAllMocks()
  h.store.clear()
  h.step.mockResolvedValue({ id: 's' })
  h.user.mockResolvedValue(null)
  vi.stubEnv('ADMIN_EMAILS', 'owner@example.com')
  vi.mocked(getServerSession).mockResolvedValue(null)
})

describe('daily tarot card — counted as a free result', () => {
  it('a new card is kept once; opened again the same day it is not kept again', async () => {
    expect((await openCard()).fresh).toBe(true)
    expect((await openCard()).fresh).toBe(false)
    expect((await openCard()).fresh).toBe(false)
    expect(h.step).toHaveBeenCalledTimes(1)
  })

  it('keeps the name of the event and the mark of the day, nothing about the person or the card', async () => {
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'member-1', email: 'member@example.com' },
      expires: '2099-01-01',
    } as never)
    h.user.mockResolvedValue({ role: 'user', email: 'member@example.com' })
    await openCard()
    const { data } = h.step.mock.calls[0][0] as { data: Record<string, unknown> }
    expect(data).toEqual({
      type: DAILY_CARD_EVENT,
      visitorId: expect.stringMatching(/^[0-9a-f]{32}$/),
      userId: null,
      path: null,
      source: null,
    })
  })

  it('own devices, test browsers, robots and signed-in admins get the card but are not kept', async () => {
    await openCard({ cookie: 'dp_no_count=1', 'x-dp-guest': 'visitor0002' })
    await openCard({ [TEST_BROWSER_HEADER]: '1', 'x-dp-guest': 'visitor0003' })
    await openCard({ 'user-agent': 'Googlebot/2.1', 'x-dp-guest': 'visitor0004' })
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: 'owner-1', email: 'owner@example.com' },
      expires: '2099-01-01',
    } as never)
    await openCard()
    expect(h.step).not.toHaveBeenCalled()
  })

  it('the AI answers with nothing usable: the card with the prepared text is counted too', async () => {
    vi.mocked(extractJsonObject).mockReturnValueOnce(null)
    expect((await openCard()).fresh).toBe(true)
    expect(h.step).toHaveBeenCalledTimes(1)
  })

  it('the AI fails: a card that goes out is counted, an error is not', async () => {
    vi.mocked(callClaude).mockRejectedValueOnce(new Error('no answer'))
    const res = await POST(
      new NextRequest('http://localhost:3000/api/tarot/daily', {
        method: 'POST',
        headers: { 'user-agent': CHROME, 'x-dp-guest': 'visitor0005' },
      })
    )
    await new Promise((done) => setTimeout(done, 0))
    expect(h.step).toHaveBeenCalledTimes(res.status === 200 ? 1 : 0)
  })

  it('the card still comes when the database is away', async () => {
    h.step.mockRejectedValue(new Error('db down'))
    expect((await openCard()).fresh).toBe(true)
  })

  it('nobody can send this event from outside', async () => {
    const res = await postFunnel(
      new NextRequest('http://localhost:3000/api/track/funnel', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': CHROME },
        body: JSON.stringify({ event: DAILY_CARD_EVENT }),
      })
    )
    expect((await res.json()).data).toEqual({ skipped: true })
    expect(h.step).not.toHaveBeenCalled()
  })
})
