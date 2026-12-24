/**
 * Couple counselor: a person whose birth time is missing must get an answer.
 *
 * The free couple page handed an unknown time over as an empty string ('' + timeUnknown true),
 * and people carry such persons in the list of recent pairs, in saved chats and in old links.
 * The request check refused '' with 400, so no question of these pairs was ever answered.
 *
 * Real request schema, real handler, real chart engine. Only sign-in, credits, idempotency,
 * cache and the writer are replaced; what the handler hands to the writer is what is checked.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: vi.fn(),
  createAuthenticatedGuard: vi.fn(() => ({ requireAuth: true })),
  extractLocale: vi.fn(() => 'en'),
}))
const { consumeCredits, claim } = vi.hoisted(() => ({ consumeCredits: vi.fn(), claim: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(true),
  CACHE_TTL: { NATAL_CHART: 60, CALENDAR_DATA: 60 },
}))
vi.mock('@/lib/credits/creditService', () => ({ consumeCredits }))
vi.mock('@/lib/credits/creditRefund', () => ({
  refundCredits: vi.fn().mockResolvedValue({ success: true }),
}))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: vi.fn(() => ({
    keyFor: vi.fn(() => 'test-idem-key'),
    claim,
    release: vi.fn().mockResolvedValue(undefined),
  })),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/user/displayName', () => ({
  getUserDisplayName: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: vi.fn() }))

import { POST } from '@/app/api/compatibility/counselor/route'
import { initializeApiContext } from '@/lib/api/middleware'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'

const ANN = {
  name: 'Ann',
  date: '1990-05-15',
  time: '08:30',
  timeUnknown: false,
  gender: 'F',
  city: 'New York, US',
  timeZone: 'America/New_York',
  latitude: 40.7,
  longitude: -74.0,
}
const BOB = {
  name: 'Bob',
  date: '1988-11-02',
  time: '09:10',
  timeUnknown: false,
  gender: 'M',
  city: 'London, GB',
  timeZone: 'Europe/London',
  latitude: 51.5,
  longitude: -0.13,
}
type Birth = Omit<typeof ANN, 'time' | 'timeUnknown'> & {
  time?: string
  timeUnknown?: boolean
}

const ask = (persons: Birth[], sources = { saju: true, astro: true }) =>
  POST(
    new NextRequest('http://localhost/api/compatibility/counselor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persons,
        lang: 'en',
        sources,
        messages: [{ role: 'user', content: 'What should we watch out for?' }],
      }),
    })
  )

/** Everything the handler hands to the writer for this pair. */
async function handedToWriter(persons: Birth[]): Promise<string> {
  vi.mocked(streamClaudeAsSSE).mockClear()
  const res = await ask(persons)
  expect(res.status).toBe(200)
  expect(streamClaudeAsSSE).toHaveBeenCalledTimes(1)
  const arg = vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as { cachedUserContext?: string }
  return arg.cachedUserContext ?? ''
}

describe('couple counselor route: a birth time that is missing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // One fixed moment, so two readings of the same pair can be compared word for word.
    vi.setSystemTime(new Date('2026-11-19T12:00:00Z'))
    consumeCredits.mockResolvedValue({ success: true, remaining: 99 })
    claim.mockResolvedValue(true)
    vi.mocked(initializeApiContext).mockResolvedValue({
      context: { userId: 'user-123', ip: '127.0.0.1', locale: 'en', isAuthenticated: true },
      error: undefined,
    } as never)
    vi.mocked(streamClaudeAsSSE).mockImplementation(
      async () =>
        new Response('data: {"content":"ok"}\n\n', {
          headers: { 'Content-Type': 'text/event-stream' },
        }) as never
    )
  })

  afterEach(() => vi.useRealTimers())

  // What the picker sends for an unknown time; the other forms must give the very same reading.
  const PICKER = { time: '00:00', timeUnknown: true }

  it.each([
    ['an empty time with the unknown mark', { time: '', timeUnknown: true }],
    ['an empty time without the mark (left blank)', { time: '', timeUnknown: false }],
    ['an empty time from before the mark existed', { time: '', timeUnknown: undefined }],
    ['only spaces', { time: '  ', timeUnknown: true }],
    ['no time at all', { time: undefined, timeUnknown: true }],
  ])('%s is answered and read as unknown', async (_label, blank) => {
    const one = await handedToWriter([ANN, { ...BOB, ...blank }])
    expect(one).toBe(await handedToWriter([ANN, { ...BOB, ...PICKER }]))

    const both = await handedToWriter([
      { ...ANN, ...blank },
      { ...BOB, ...blank },
    ])
    expect(both).toBe(
      await handedToWriter([
        { ...ANN, ...PICKER },
        { ...BOB, ...PICKER },
      ])
    )
  })

  it('a real midnight stays midnight: not the reading of an unknown time, and not of noon', async () => {
    const unknown = await handedToWriter([ANN, { ...BOB, ...PICKER }])
    const midnight = await handedToWriter([ANN, { ...BOB, time: '00:00', timeUnknown: false }])
    const noon = await handedToWriter([ANN, { ...BOB, time: '12:00', timeUnknown: false }])
    expect(new Set([unknown, midnight, noon]).size).toBe(3)
  })

  it.each(['25:99', 'noon', '8'])(
    'a wrong time (%s) is still refused, free of charge',
    async (time) => {
      const res = await ask([ANN, { ...BOB, time }])
      expect(res.status).toBe(400)
      expect((await res.json()).details).toEqual([
        expect.objectContaining({ path: 'persons.1.time' }),
      ])
      expect(claim).not.toHaveBeenCalled()
      expect(consumeCredits).not.toHaveBeenCalled()
      expect(streamClaudeAsSSE).not.toHaveBeenCalled()
    }
  )
})
