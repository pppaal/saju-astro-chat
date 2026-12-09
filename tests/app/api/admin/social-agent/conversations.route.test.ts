/**
 * 소셜 에이전트 라우트 — 부트스트랩 GET, 새 대화 POST, 대화 상세 GET, messages(SSE), continue,
 * stop. 진짜 미들웨어(withApiMiddleware + createAdminGuard) + 진짜 loop/store/cards 를 인메모리
 * Redis 위에서 돌리고, 모델 호출(callSocialAgentModel)·예산 읽기·게시·감사 DB 만 mock.
 *
 * SPEC §10.1 item 16: 어드민 아님 → 403, CSRF, SSE 헤더·이벤트 순서(turn_started … done),
 * JSON 409 busy / conversation_closed / duplicate, 503 budget_off, continue 409 nothing_to_continue.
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
vi.mock('@/lib/social/replies', () => ({ listFlaggedComments: vi.fn(async () => []) }))
vi.mock('@/lib/social/llm', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/llm')>()),
  callSocialAgentModel: vi.fn(),
}))
vi.mock('@/lib/social/spend', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/spend')>()),
  getSocialBudget: vi.fn(),
}))
vi.mock('@/lib/social/generateDrafts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/social/generateDrafts')>()),
  generateExtraDrafts: vi.fn(),
}))
vi.mock('@/lib/social/aiImage', () => ({ ensureDailyBackgrounds: vi.fn(async () => ({})) }))
vi.mock('@/lib/social/learn', () => ({
  collectLearningRows: vi.fn(async () => []),
  getPlaybook: vi.fn(async () => null),
  renderPlaybookBlock: vi.fn(() => ''),
  learningEnabled: vi.fn(() => true),
}))
vi.mock('@/lib/social/status', () => ({ buildSocialStatus: vi.fn() }))
vi.mock('@/lib/social/publish', () => ({
  publishLockKey: (id: string, p: string) => `social:lock:publish:${id}:${p}`,
  autoPublishLocales: vi.fn(() => ['en']),
  configuredPlatforms: vi.fn(() => ['threads', 'instagram']),
  publishAndRecord: vi.fn(),
}))

import { GET as bootstrapGET } from '@/app/api/admin/social/agent/route'
import { POST as createPOST } from '@/app/api/admin/social/agent/conversations/route'
import { GET as detailGET } from '@/app/api/admin/social/agent/conversations/[id]/route'
import { POST as messagesPOST } from '@/app/api/admin/social/agent/conversations/[id]/messages/route'
import { POST as continuePOST } from '@/app/api/admin/social/agent/conversations/[id]/continue/route'
import { POST as stopPOST } from '@/app/api/admin/social/agent/conversations/[id]/stop/route'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { csrfGuard } from '@/lib/security/csrf'
import { getAdminActionHistory } from '@/lib/auth/adminAudit'
import { callSocialAgentModel, type SocialAgentModelResult } from '@/lib/social/llm'
import { getSocialBudget } from '@/lib/social/spend'
import { publishAndRecord } from '@/lib/social/publish'
import {
  CONV_INDEX_KEY,
  convKey,
  convLockKey,
  newConversation,
  saveConversation,
  stopKey,
  type StoredConversation,
} from '@/lib/social/agent/store'
import { PROMPT_HASH } from '@/lib/social/agent/tools'
import type { AgentSseEvent } from '@/lib/social/agent/contract'

const R = () => h.ref as unknown as FakeRedis
const adminSession = { user: { id: 'admin-1', email: 'admin@example.com' }, expires: '2099-12-31' }
const originalEnv = process.env
const BASE = 'http://localhost:3000/api/admin/social/agent'

function req(path: string, method = 'GET', body?: unknown): NextRequest {
  return new NextRequest(new URL(`${BASE}${path}`), {
    method,
    headers: { 'content-type': 'application/json', 'user-agent': 'vitest-admin' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
}
const params = <T>(p: T) => ({ params: Promise.resolve(p) })

function budget(over: Record<string, unknown> = {}) {
  return {
    month: '2026-12',
    spentUsd: 10,
    budgetUsd: 200,
    mode: 'full',
    todaySpentUsd: 1,
    paceUsd: 6.45,
    byKind: { draft: 0, judge: 0, reply: 0, learn: 0, visual: 0, agent: 1 },
    ledger: 'redis',
    reason: 'ok',
    agent: {
      todayUsd: 0.1,
      dailyCapUsd: 5,
      monthUsd: 1,
      monthlyCapUsd: 50,
      allowed: true,
      reason: 'ok',
    },
    ...over,
  }
}

function modelResult(content: unknown[], stopReason = 'end_turn'): SocialAgentModelResult {
  return {
    ok: true,
    content: content as never,
    stopReason,
    stopDetails: null,
    usd: 0.03,
    model: 'claude-opus-5-5',
    fallbackRan: false,
    mode: 'full',
    usage: { inputTokens: 100, outputTokens: 40, cacheReadTokens: 4000, cacheCreationTokens: 100 },
    agent: { todayUsd: 0.13, dailyCapUsd: 5 },
  }
}
const THINK = { type: 'thinking', thinking: 'private reasoning', signature: 'SIG-route+/=' }

async function seedConv(over: Partial<StoredConversation> = {}): Promise<StoredConversation> {
  const conv = {
    ...newConversation({ createdBy: 'admin@example.com', promptHash: PROMPT_HASH }),
    ...over,
  }
  expect(await saveConversation(conv)).toBe('ok')
  return conv
}

let msgSeq = 0
function message(id: string, text = '오늘 상태 알려줘', clientMessageId?: string) {
  msgSeq += 1
  return messagesPOST(
    req(`/conversations/${id}/messages`, 'POST', {
      text,
      clientMessageId:
        clientMessageId ?? `11111111-1111-4111-8111-${String(msgSeq).padStart(12, '0')}`,
    }),
    params({ id })
  )
}

async function readSse(res: Response): Promise<AgentSseEvent[]> {
  const raw = await res.text()
  return raw
    .split('\n\n')
    .filter((f) => f.startsWith('id: '))
    .map((f) => {
      const lines = f.split('\n')
      return {
        event: lines[1].slice('event: '.length),
        data: JSON.parse(lines[2].slice('data: '.length)),
      } as AgentSseEvent
    })
}

beforeEach(() => {
  const f = R()
  f.up = true
  f.failWrites.clear()
  f.store.clear()
  f.ttls.clear()
  f.log.length = 0
  vi.clearAllMocks()
  process.env = { ...originalEnv, ANTHROPIC_API_KEY: 'test-key' }
  for (const k of [
    'SOCIAL_LLM',
    'SOCIAL_AGENT',
    'SOCIAL_AGENT_MAX_STEPS',
    'SOCIAL_LLM_MONTHLY_BUDGET_USD',
  ]) {
    delete process.env[k]
  }
  vi.mocked(getServerSession).mockResolvedValue(adminSession as never)
  vi.mocked(isAdminUser).mockResolvedValue(true as never)
  vi.mocked(csrfGuard).mockReturnValue(null)
  vi.mocked(getSocialBudget).mockResolvedValue(budget() as never)
  vi.mocked(callSocialAgentModel).mockResolvedValue(
    modelResult([THINK, { type: 'text', text: '오늘 초안 13개, 쓰레드 3개 게시했어요.' }])
  )
})

afterEach(() => {
  process.env = originalEnv
  vi.unstubAllEnvs()
})

describe('admin gate', () => {
  it('non-admin → 403 on every agent route, nothing is created, no model call', async () => {
    vi.mocked(isAdminUser).mockResolvedValue(false as never)
    const conv = await seedConv()
    R().log.length = 0
    const responses = await Promise.all([
      bootstrapGET(req('')),
      createPOST(req('/conversations', 'POST', {})),
      detailGET(req(`/conversations/${conv.id}`), params({ id: conv.id })),
      messagesPOST(
        req(`/conversations/${conv.id}/messages`, 'POST', {
          text: 'hi',
          clientMessageId: '22222222-2222-4222-8222-222222222222',
        }),
        params({ id: conv.id })
      ),
      continuePOST(req(`/conversations/${conv.id}/continue`, 'POST', {}), params({ id: conv.id })),
      stopPOST(req(`/conversations/${conv.id}/stop`, 'POST', {}), params({ id: conv.id })),
    ])
    expect(responses.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403])
    expect(R().log.filter((l) => !l.startsWith('mget:'))).toEqual([])
    expect(callSocialAgentModel).not.toHaveBeenCalled()
  })

  it('signed-out → 401', async () => {
    vi.mocked(getServerSession).mockResolvedValue(null as never)
    const res = await bootstrapGET(req(''))
    expect(res.status).toBe(401)
  })

  it('CSRF: a mutating request with a bad origin → 403 csrf_validation_failed, no turn', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VITEST', 'false')
    vi.mocked(csrfGuard).mockReturnValue(
      new Response(JSON.stringify({ error: 'csrf_validation_failed' }), { status: 403 }) as never
    )
    const conv = await seedConv()
    const res = await message(conv.id)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'csrf_validation_failed' })
    const created = await createPOST(req('/conversations', 'POST', {}))
    expect(created.status).toBe(403)
    const stop = await stopPOST(
      req(`/conversations/${conv.id}/stop`, 'POST', {}),
      params({ id: conv.id })
    )
    expect(stop.status).toBe(403)
    expect(R().store.has(stopKey(conv.id))).toBe(false)
    expect(callSocialAgentModel).not.toHaveBeenCalled()
    expect(csrfGuard).toHaveBeenCalled()
  })

  it('CSRF is not applied to reads (GET bootstrap works with the guard failing)', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VITEST', 'false')
    vi.mocked(csrfGuard).mockReturnValue(
      new Response(JSON.stringify({ error: 'csrf_validation_failed' }), { status: 403 }) as never
    )
    const res = await bootstrapGET(req(''))
    expect(res.status).toBe(200)
  })
})

describe('GET /api/admin/social/agent (bootstrap)', () => {
  it('returns availability, budget, pause, direction, conversations, recent actions, pending cards', async () => {
    const conv = await seedConv()
    await createPOST(req('/conversations', 'POST', {}))
    vi.mocked(getAdminActionHistory).mockResolvedValue([
      {
        createdAt: new Date('2026-12-09T15:00:00Z'),
        adminEmail: 'admin@example.com',
        action: 'social.pause.set',
        targetId: 'threads',
        metadata: { via: 'button', until: null },
        success: true,
      },
    ] as never)
    const res = await bootstrapGET(req(''))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.agent).toEqual({ enabled: true, reason: 'ok' })
    expect(data.budget).toMatchObject({ mode: 'full' })
    expect(data.pause).toMatchObject({ readable: true })
    expect(data.direction).toBeNull()
    expect(data.conversations).toHaveLength(1) // seedConv 는 인덱스에 올리지 않는다 — POST 로 만든 것만
    expect(data.conversations[0].id).not.toBe(conv.id)
    expect(data.recentActions).toHaveLength(1)
    expect(data.recentActions[0]).toMatchObject({
      action: 'social.pause.set',
      via: 'button',
      success: true,
    })
    expect(data.pendingCards).toEqual([])
    expect(vi.mocked(getAdminActionHistory).mock.calls[0][0]).toEqual({
      targetType: 'social_agent',
    })
  })

  it('reason is agent_off / claude_unavailable / the budget reason', async () => {
    process.env.SOCIAL_AGENT = 'off'
    let data = (await (await bootstrapGET(req(''))).json()).data
    expect(data.agent).toEqual({ enabled: false, reason: 'agent_off' })
    delete process.env.SOCIAL_AGENT
    delete process.env.ANTHROPIC_API_KEY
    data = (await (await bootstrapGET(req(''))).json()).data
    expect(data.agent).toEqual({ enabled: false, reason: 'claude_unavailable' })
    process.env.ANTHROPIC_API_KEY = 'test-key'
    vi.mocked(getSocialBudget).mockResolvedValue(
      budget({ agent: { ...budget().agent, allowed: false, reason: 'daily_cap' } }) as never
    )
    data = (await (await bootstrapGET(req(''))).json()).data
    expect(data.agent).toEqual({ enabled: false, reason: 'daily_cap' })
  })

  it('Redis down / budget unreadable → still 200, pause unreadable, agent disabled', async () => {
    R().up = false
    vi.mocked(getSocialBudget).mockRejectedValue(new Error('redis down'))
    const res = await bootstrapGET(req(''))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.pause.readable).toBe(false)
    expect(data.agent.enabled).toBe(false)
    expect(data.conversations).toEqual([])
  })
})

describe('POST /api/admin/social/agent/conversations', () => {
  it('creates an empty conversation and indexes it', async () => {
    const res = await createPOST(req('/conversations', 'POST', {}))
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.id).toMatch(/^c_[0-9a-f]{16}$/)
    const stored = R().store.get(convKey(data.id)) as StoredConversation
    expect(stored).toMatchObject({
      createdBy: 'admin@example.com',
      promptHash: PROMPT_HASH,
      messages: [],
    })
    expect(JSON.stringify(R().store.get(CONV_INDEX_KEY))).toContain(data.id)
  })

  it('Redis down → 503 redis_unavailable', async () => {
    R().up = false
    const res = await createPOST(req('/conversations', 'POST', {}))
    expect(res.status).toBe(503)
    expect((await res.json()).error.code).toBe('redis_unavailable')
  })
})

describe('POST /conversations/[id]/messages (SSE turn)', () => {
  it('streams turn_started … done with SSE headers, then the detail shows the turn (no raw history)', async () => {
    const conv = await seedConv()
    const res = await message(conv.id)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/event-stream; charset=utf-8')
    expect(res.headers.get('cache-control')).toBe('no-cache, no-transform')
    expect(res.headers.get('x-accel-buffering')).toBe('no')
    const events = await readSse(res)
    const names = events.map((e) => e.event)
    expect(names[0]).toBe('turn_started')
    expect(names.at(-1)).toBe('done')
    expect(names).toContain('assistant_text')
    expect(R().store.has(convLockKey(conv.id))).toBe(false)
    expect(callSocialAgentModel).toHaveBeenCalledTimes(1)

    const detail = await detailGET(req(`/conversations/${conv.id}`), params({ id: conv.id }))
    expect(detail.status).toBe(200)
    const body = await detail.json()
    expect(body.data.conversation.state).toBe('idle')
    expect(body.data.items.map((i: { kind: string }) => i.kind)).toEqual(
      expect.arrayContaining(['user', 'assistant'])
    )
    const raw = JSON.stringify(body)
    expect(raw).not.toContain('SIG-route')
    expect(raw).not.toContain('private reasoning')
    expect(raw).not.toContain('"messages"')
  })

  it('a held conversation lock → JSON 409 busy, no model call', async () => {
    const conv = await seedConv()
    R().store.set(convLockKey(conv.id), 'other-run')
    const res = await message(conv.id)
    expect(res.status).toBe(409)
    expect(res.headers.get('content-type')).toContain('application/json')
    expect((await res.json()).error.code).toBe('busy')
    expect(callSocialAgentModel).not.toHaveBeenCalled()
  })

  it('a closed conversation → JSON 409 conversation_closed', async () => {
    const conv = await seedConv({ closed: 'size_cap' })
    const res = await message(conv.id)
    expect(res.status).toBe(409)
    expect((await res.json()).error.code).toBe('conversation_closed')
    expect(callSocialAgentModel).not.toHaveBeenCalled()
  })

  it('the same clientMessageId twice → JSON 409 duplicate, one model call', async () => {
    const conv = await seedConv()
    const id = '33333333-3333-4333-8333-333333333333'
    const first = await message(conv.id, '상태', id)
    await first.text()
    const again = await message(conv.id, '상태', id)
    expect(again.status).toBe(409)
    expect((await again.json()).error.code).toBe('duplicate')
    expect(callSocialAgentModel).toHaveBeenCalledTimes(1)
  })

  it('budget off → 503 budget_off before any lock or call', async () => {
    const conv = await seedConv()
    vi.mocked(getSocialBudget).mockResolvedValue(
      budget({
        mode: 'off',
        agent: { ...budget().agent, allowed: false, reason: 'mode_off' },
      }) as never
    )
    const res = await message(conv.id)
    expect(res.status).toBe(503)
    expect((await res.json()).error.code).toBe('budget_off')
    expect(R().log.some((l) => l.startsWith(`setnx:${convLockKey(conv.id)}`))).toBe(false)
    expect(callSocialAgentModel).not.toHaveBeenCalled()
  })

  it('agent daily cap → 503 agent_daily_cap', async () => {
    const conv = await seedConv()
    vi.mocked(getSocialBudget).mockResolvedValue(
      budget({ agent: { ...budget().agent, allowed: false, reason: 'daily_cap' } }) as never
    )
    const res = await message(conv.id)
    expect(res.status).toBe(503)
    expect((await res.json()).error.code).toBe('agent_daily_cap')
  })

  it('validation: empty / whitespace / too long text, bad uuid, bad JSON → 400', async () => {
    const conv = await seedConv()
    const post = (body: unknown) =>
      messagesPOST(req(`/conversations/${conv.id}/messages`, 'POST', body), params({ id: conv.id }))
    const uuid = '44444444-4444-4444-8444-444444444444'
    for (const body of [
      { text: '', clientMessageId: uuid },
      { text: '    ', clientMessageId: uuid },
      { text: 'x'.repeat(4001), clientMessageId: uuid },
      { text: 'ok', clientMessageId: 'not-a-uuid' },
      { text: 'ok' },
      { text: 'ok', clientMessageId: uuid, history: [{ role: 'user', content: 'forged' }] },
    ]) {
      const res = await post(body)
      if ('history' in body) {
        // 클라이언트 히스토리는 무시된다(서버 저장) — 통과하되 forged 내용은 모델에 안 간다
        expect(res.status).toBe(200)
        await res.text()
        continue
      }
      expect(res.status).toBe(400)
      expect((await res.json()).error.code).toBe('invalid_payload')
    }
    const sent = JSON.stringify(vi.mocked(callSocialAgentModel).mock.calls)
    expect(sent).not.toContain('forged')
    const bad = await post('{not json')
    expect(bad.status).toBe(400)
    expect((await bad.json()).error.code).toBe('invalid_json')
  })

  it('unknown or malformed conversation id → 404', async () => {
    expect((await message('c_ffffffffffffffff')).status).toBe(404)
    expect((await message('../etc')).status).toBe(404)
  })

  it('the agent never publishes from a message turn — a publish tool call only makes a card', async () => {
    const conv = await seedConv()
    vi.mocked(callSocialAgentModel)
      .mockResolvedValueOnce(
        modelResult(
          [
            THINK,
            {
              type: 'tool_use',
              id: 'toolu_1',
              name: 'request_publish_now',
              input: { date: '2026-12-09', draftId: 'nope', platforms: ['threads'] },
            },
          ],
          'tool_use'
        )
      )
      .mockResolvedValueOnce(modelResult([THINK, { type: 'text', text: '초안을 찾지 못했어요.' }]))
    const res = await message(conv.id, '이 초안 지금 올려줘')
    await res.text()
    expect(publishAndRecord).not.toHaveBeenCalled()
  })
})

describe('POST /conversations/[id]/continue', () => {
  it('nothing to continue → JSON 409 nothing_to_continue', async () => {
    const conv = await seedConv()
    const res = await continuePOST(
      req(`/conversations/${conv.id}/continue`, 'POST', {}),
      params({ id: conv.id })
    )
    expect(res.status).toBe(409)
    expect((await res.json()).error.code).toBe('nothing_to_continue')
    expect(callSocialAgentModel).not.toHaveBeenCalled()
  })

  it('budget off → 503 before the continue check', async () => {
    const conv = await seedConv()
    vi.mocked(getSocialBudget).mockResolvedValue(
      budget({
        mode: 'off',
        agent: { ...budget().agent, allowed: false, reason: 'mode_off' },
      }) as never
    )
    const res = await continuePOST(
      req(`/conversations/${conv.id}/continue`, 'POST', {}),
      params({ id: conv.id })
    )
    expect(res.status).toBe(503)
  })
})

describe('POST /conversations/[id]/stop', () => {
  it('sets the stop flag (TTL 330s) → 202', async () => {
    const conv = await seedConv()
    const res = await stopPOST(
      req(`/conversations/${conv.id}/stop`, 'POST', {}),
      params({ id: conv.id })
    )
    expect(res.status).toBe(202)
    expect((await res.json()).data).toEqual({ stopping: true })
    expect(R().store.has(stopKey(conv.id))).toBe(true)
    expect(R().ttls.get(stopKey(conv.id))).toBe(330)
  })

  it('malformed id → 404; Redis down → 503', async () => {
    const bad = await stopPOST(req('/conversations/x/stop', 'POST', {}), params({ id: 'x' }))
    expect(bad.status).toBe(404)
    R().up = false
    const conv = newConversation({ createdBy: 'a', promptHash: PROMPT_HASH })
    const down = await stopPOST(
      req(`/conversations/${conv.id}/stop`, 'POST', {}),
      params({ id: conv.id })
    )
    expect(down.status).toBe(503)
  })
})

describe('GET /conversations/[id]', () => {
  it('404 for an unknown conversation; 503 when Redis is down', async () => {
    const id = 'c_eeeeeeeeeeeeeeee'
    expect((await detailGET(req(`/conversations/${id}`), params({ id }))).status).toBe(404)
    R().up = false
    expect((await detailGET(req(`/conversations/${id}`), params({ id }))).status).toBe(503)
  })

  it('state running while the lock is held, can_continue after a deadline stop', async () => {
    const conv = await seedConv({
      turn: {
        id: 't_1',
        startedAt: new Date().toISOString(),
        calls: 1,
        usd: 0,
        status: 'deadline',
        factsDue: false,
      },
    })
    let body = await (
      await detailGET(req(`/conversations/${conv.id}`), params({ id: conv.id }))
    ).json()
    expect(body.data.conversation.state).toBe('can_continue')
    R().store.set(convLockKey(conv.id), 'run')
    body = await (await detailGET(req(`/conversations/${conv.id}`), params({ id: conv.id }))).json()
    expect(body.data.conversation.state).toBe('running')
  })
})
