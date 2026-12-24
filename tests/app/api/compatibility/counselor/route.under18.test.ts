/**
 * 궁합 상담사 라우트 — 두 사람 가운데 만 18세가 안 된 사람이 있으면 모델에게 가는 말이 친구 · 가족용이다:
 * 참여자 줄 아래의 사실 한 줄, 고른 관계의 톤 줄, 시스템 프롬프트의 규칙. 어른 둘이면 예전 그대로다.
 *
 * 사주 엔진과 포매터는 실제로 돌린다(점성은 테스트 환경에서 라우트가 끈다). 차감 · 멱등 · 스트림만 막는다.
 */
import '../../../../helpers/rulesForm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: vi.fn(),
  createAuthenticatedGuard: vi.fn(() => ({
    requireAuth: true,
    rateLimit: { limit: 30, windowSeconds: 60 },
    credits: { type: 'compatibility', amount: 1 },
  })),
  extractLocale: vi.fn(() => 'en'),
  apiSuccess: vi.fn((data: unknown) => ({ data })),
  apiError: vi.fn((code: string, message?: string) => ({ error: { code, message } })),
  ErrorCodes: {
    BAD_REQUEST: 'BAD_REQUEST',
    UNAUTHORIZED: 'UNAUTHORIZED',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
  },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(true),
  CACHE_TTL: { NATAL_CHART: 60, CALENDAR_DATA: 60 },
}))
vi.mock('@/lib/credits/creditService', () => ({
  consumeCredits: vi.fn().mockResolvedValue({ success: true, remaining: 99 }),
}))
vi.mock('@/lib/credits/creditRefund', () => ({
  refundCredits: vi.fn().mockResolvedValue({ success: true }),
}))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: vi.fn(() => ({
    keyFor: vi.fn(() => 'test-idem-key'),
    claim: vi.fn().mockResolvedValue(true),
    release: vi.fn().mockResolvedValue(undefined),
  })),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/user/displayName', () => ({
  getUserDisplayName: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/lib/api/errorHandler', () => ({
  createErrorResponse: vi.fn((opts: { code: string; message?: string }) =>
    NextResponse.json({ error: opts.code, message: opts.message }, { status: 400 })
  ),
  ErrorCodes: {
    BAD_REQUEST: 'BAD_REQUEST',
    UNAUTHORIZED: 'UNAUTHORIZED',
    PAYMENT_REQUIRED: 'PAYMENT_REQUIRED',
    INTERNAL_ERROR: 'INTERNAL_ERROR',
  },
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/streaming', () => ({ createFallbackSSEStream: vi.fn() }))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: vi.fn() }))

import { POST } from '@/app/api/compatibility/counselor/route'
import { initializeApiContext } from '@/lib/api/middleware'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { COUPLE_EXAMPLE } from '@/lib/prompts/counselorExample'
import { buildRelationToneBlock } from '@/lib/compatibility/counselor/relationConfig'

const LEO = {
  name: 'Leo',
  date: '1984-08-17',
  time: '09:15',
  gender: 'male',
  timeZone: 'America/Chicago',
  latitude: 41.8781,
  longitude: -87.6298,
}
const mia = (date: string, relation = 'lover') => ({
  ...LEO,
  name: 'Mia',
  date,
  gender: 'female',
  relation,
})

async function sent(second: unknown, content = 'How do the two of us get along?') {
  const res = await POST(
    new NextRequest('http://localhost/api/compatibility/counselor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persons: [LEO, second],
        lang: 'en',
        sources: { saju: true, astro: false },
        userTimezone: 'America/Chicago',
        messages: [{ role: 'user', content }],
      }),
    })
  )
  expect(res.headers.get('Content-Type')).toBe('text/event-stream')
  const [call] = vi.mocked(streamClaudeAsSSE).mock.calls
  const { systemPrompt, cachedUserContext, userPrompt } = call[0]
  return { system: String(systemPrompt), data: String(cachedUserContext), turn: String(userPrompt) }
}

describe('couple counselor route with somebody under 18', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: {
        userId: 'user-123',
        session: { user: { id: 'user-123' } },
        ip: '127.0.0.1',
        locale: 'en',
        isAuthenticated: true,
        isPremium: true,
      },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      }) as never
    )
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['15 years old', '2011-05-02'],
    ['18 tomorrow', '2008-12-27'],
  ])('%s: the fact, the rule and a tone for friends', async (_, date) => {
    const { system, data, turn } = await sent(mia(date), 'How will June 2029 be for us?')
    expect(data).toContain('One of them is under 18 today.')
    expect(data).not.toMatch(/VERDICT|spouse|LOVE YEARS|love signs/)
    expect(turn).toContain('COUPLE YEAR DETAIL 2029')
    expect(turn).not.toMatch(/partner star|seat union|peach blossom/)
    expect(system).toContain(
      'anyone is under 18: no romance, marriage, bodies or looks, no secret or private meetings'
    )
    expect(system).not.toContain(COUPLE_EXAMPLE.saju.en)
    expect(system.endsWith(buildRelationToneBlock('friend', 'en'))).toBe(true)
  })

  it.each([
    ['18 today', '2008-12-26'],
    ['an adult', '1986-05-02'],
  ])('%s: the picked relationship and the reading decided in code, as before', async (_, date) => {
    const { system, data } = await sent(mia(date))
    expect(data).not.toContain('under 18')
    expect(data).toMatch(/^== Reading \(decided in code\) ==\n\[VERDICT/)
    expect(data).toContain('== COUPLE LOVE YEARS ==')
    expect(system).toContain(COUPLE_EXAMPLE.saju.en)
    expect(system.endsWith(buildRelationToneBlock('lover', 'en'))).toBe(true)
  })

  it('a year month by month: the marked months for two adults in love, nothing for friends or under 18', async () => {
    const YEAR = 'Can you go through 2027 month by month?'
    const HEAD = '## PICKED BY THE CALCULATION: THE YEAR AT A GLANCE (2027, the two of them'
    const turnOf = async (second: unknown) => {
      vi.mocked(streamClaudeAsSSE).mockClear()
      return sent(second, YEAR)
    }
    const adults = await turnOf(mia('1986-05-02'))
    expect(adults.turn.split(HEAD)[1].match(/^- 2027-\d\d-\d\d~/gm)).toHaveLength(12)
    expect(adults.turn).not.toMatch(/\{[AB]\}/)
    // 표 다음에 날짜 줄, 맨 끝에 질문.
    expect(adults.turn).toMatch(
      /\[The next seven days\] today Saturday, December 26 · [^\n]+\n\n(?:.|\n)*month by month\?/
    )
    const friends = await turnOf(mia('1986-05-02', 'friend'))
    expect(friends.turn).not.toContain(HEAD)
    expect(friends.system).not.toContain(COUPLE_EXAMPLE.saju.en)
    expect((await turnOf(mia('2011-05-02'))).turn).not.toContain(HEAD)
  })
})
