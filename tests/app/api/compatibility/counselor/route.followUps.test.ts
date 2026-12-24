/**
 * 궁합 상담사 라우트 — 이어 묻는 질문의 표. 고객이 2029년 6월을 묻고 '7월은요?', '8월은요?'라고 이어 물으면
 * 세 번째 질문에도 2029년의 달과 날이 간다(예전엔 앞 질문 하나만 읽어 2027년 8월의 날이 갔다). '언제
 * 결혼해요?' 뒤의 '몇 월이 좋아요?'에는 상담사가 앞 답에서 말한 해의 달이 간다. 짝의 이름이 June이면 그
 * 이름은 6월이 아니다.
 *
 * 사주 엔진과 포매터는 실제로 돌린다(점성은 테스트 환경에서 라우트가 끈다). 차감 · 멱등 · 스트림만 막는다.
 */
import '../../../../helpers/rulesForm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const stream = vi.hoisted(() => vi.fn())
vi.mock('@/lib/llm/claudeSSE', () => ({ streamClaudeAsSSE: stream }))
vi.mock('@/lib/api/middleware', () => ({
  initializeApiContext: vi.fn(async () => ({ context: { userId: 'user-123', locale: 'en' } })),
  createAuthenticatedGuard: vi.fn(() => ({})),
}))
vi.mock('@/lib/cache/redis-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/cache/redis-cache')>()),
  cacheGet: vi.fn(async () => null),
  cacheSet: vi.fn(async () => true),
}))
vi.mock('@/lib/credits/creditService', () => ({
  consumeCredits: vi.fn(async () => ({ success: true, remaining: 99 })),
}))
vi.mock('@/lib/credits/creditRefund', () => ({
  refundCredits: vi.fn(async () => ({ success: true })),
}))
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: vi.fn(() => ({
    keyFor: vi.fn(() => 'test-idem-key'),
    claim: vi.fn(async () => true),
    release: vi.fn(async () => undefined),
  })),
  idemContentTag: (t: string) => `tag:${t.length}`,
}))
vi.mock('@/lib/user/displayName', () => ({ getUserDisplayName: vi.fn(async () => null) }))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/authOptions', () => ({ authOptions: {} }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { POST } from '@/app/api/compatibility/counselor/route'

const PLACE = { timeZone: 'America/Chicago', latitude: 41.8781, longitude: -87.6298 }
const PERSONS = [
  { name: 'Leo', date: '1984-08-17', time: '09:15', gender: 'male', ...PLACE },
  {
    name: 'Mia',
    date: '1986-05-02',
    time: '21:40',
    gender: 'female',
    relation: 'lover',
    ...PLACE,
  },
]

/** 질문과 답을 번갈아 보낸 대화 — 모델로 가는 이번 턴의 글에서 턴마다 붙인 표의 제목만. */
async function tables(turns: string[], persons = PERSONS): Promise<string[]> {
  const res = await POST(
    new NextRequest('http://localhost/api/compatibility/counselor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persons,
        lang: 'en',
        sources: { saju: true, astro: false },
        userTimezone: 'America/Chicago',
        messages: turns.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content })),
      }),
    })
  )
  expect(res.headers.get('Content-Type')).toBe('text/event-stream')
  const { userPrompt } = stream.mock.calls.at(-1)![0]
  return String(userPrompt).match(/^## COUPLE (?:YEAR DETAIL|MONTH DAYS) [\d-]+/gm) ?? []
}

describe('couple counselor route: a chat that goes on', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T18:00:00Z') })
    stream.mockResolvedValue(
      new Response('data: {"content":"ok","done":false}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      })
    )
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('three months in a row keep the year', async () => {
    expect(
      await tables(['What about June 2029 for us?', 'Good.', 'And July?', 'Good.', 'And August?'])
    ).toEqual(['## COUPLE YEAR DETAIL 2029', '## COUPLE MONTH DAYS 2029-08'])
  })

  it('which month, after the counselor named the year', async () => {
    const chat = ['When should we get married?', '**2029 is your strongest year.**']
    expect(await tables([...chat, 'Which month would be best?'])).toEqual([
      '## COUPLE YEAR DETAIL 2029',
    ])
    expect(
      await tables([...chat, 'Which month would be best?', '**October.**', 'Which days?'])
    ).toEqual(['## COUPLE YEAR DETAIL 2029', '## COUPLE MONTH DAYS 2029-10'])
  })

  it('a partner called June is not the month', async () => {
    const withJune = [PERSONS[0], { ...PERSONS[1], name: 'June' }]
    expect(await tables(['Is June good for me?'], withJune)).toEqual([])
    expect(await tables(['Should June and I marry in June?'], withJune)).toEqual([
      '## COUPLE MONTH DAYS 2027-06',
    ])
  })
})
