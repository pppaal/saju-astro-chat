/**
 * runReplies — 댓글 자동 답글 파이프라인.
 * Redis 는 인메모리 가짜, Meta API 는 가짜 fetch 라우터, Claude 는 llm.ts mock.
 * 네트워크 없음.
 *
 * 핀: 게이트(비활성·미설정·예산 off·락·Redis 없음) · 결정론 스킵(LLM 0회) · 위기 플래그 ·
 * 글당 작성자 1회 · 일/LLM/실행 상한 · 게시 전 클레임 순서 · 일시 실패 시 클레임 해제 ·
 * 권한 에러 하루 1회 로그 + 그 플랫폼만 중단 · lean 상한 10 · 민감 카테고리 플래그 ·
 * 로그에 댓글 원문 없음.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const h = vi.hoisted(() => {
  const store = new Map<string, unknown>()
  const ops: string[] = []
  const state = { redisDown: false }
  return {
    store,
    ops,
    state,
    llm: vi.fn(),
    getSocialBudget: vi.fn(),
    getDrafts: vi.fn(),
    crisisAlert: vi.fn(),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  }
})

vi.mock('@/lib/cache/redis-cache', () => ({
  cacheSetNx: vi.fn(async (k: string, v: string) => {
    if (h.state.redisDown) return null
    h.ops.push(`setnx ${k}`)
    if (h.store.has(k)) return false
    h.store.set(k, v)
    return true
  }),
  cacheSet: vi.fn(async (k: string, v: unknown) => {
    h.ops.push(`set ${k}=${typeof v === 'string' ? v : 'json'}`)
    if (h.state.redisDown) return false
    h.store.set(k, v)
    return true
  }),
  cacheGet: vi.fn(async (k: string) => (h.store.has(k) ? h.store.get(k) : null)),
  cacheDel: vi.fn(async (k: string) => {
    h.ops.push(`del ${k}`)
    h.store.delete(k)
    return !h.state.redisDown
  }),
  cacheIncr: vi.fn(async (k: string) => {
    if (h.state.redisDown) return null
    const n = Number(h.store.get(k) ?? 0) + 1
    h.store.set(k, n)
    return n
  }),
  cacheMGetNumbers: vi.fn(async (keys: string[]) => keys.map((k) => Number(h.store.get(k) ?? 0))),
  cacheGetManyResult: vi.fn(async (keys: string[]) =>
    h.state.redisDown
      ? { hit: false, data: null, error: new Error('down') }
      : { hit: true, data: keys.map((k) => (h.store.has(k) ? h.store.get(k) : null)) }
  ),
}))
vi.mock('@/lib/social/llm', () => ({ callSocialClaudeJson: h.llm }))
vi.mock('@/lib/social/spend', () => ({ getSocialBudget: h.getSocialBudget }))
vi.mock('@/lib/social/draftStore', () => ({ getDrafts: h.getDrafts }))
vi.mock('@/lib/social/threadsToken', () => ({ getThreadsAccessToken: vi.fn(async () => 'TT') }))
vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: vi.fn(async () => 'IT') }))
vi.mock('@/lib/logger', () => ({ logger: h.logger }))
vi.mock('@/lib/social/replies/crisisAlert', () => ({ sendCrisisAlert: h.crisisAlert }))

import { autoReplyEnabled, replyDailyLimit, runReplies } from '@/lib/social/replies'
import { getReplyStats, listFlaggedComments } from '@/lib/social/replies'
import { hashAuthor } from '@/lib/social/replies/replyStore'
import type { SocialBudgetMode } from '@/lib/social/spend'

// ── fixtures ────────────────────────────────────────────────────────────────

const NOW = new Date('2026-12-09T15:00:00Z') // ET 2026-12-09 10:00
const DAY = '2026-12-09'
const ORIGINAL_FETCH = global.fetch
const originalEnv = process.env

type Json = Record<string, unknown>
interface Failure {
  method: string
  path: RegExp
  status: number
  body?: unknown
  times?: number
}
const meta = {
  threadsMe: { id: 'tu1', username: 'destinypal' } as Json,
  igMe: { user_id: 'ig1', username: 'destinypal' } as Json,
  threadsComments: {} as Record<string, Json[]>,
  threadsChildren: {} as Record<string, Json[]>,
  igComments: {} as Record<string, Json[]>,
  failures: [] as Failure[],
  seq: 0,
}

function res(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

async function fakeFetch(input: string | URL, init?: RequestInit) {
  const u = new URL(String(input))
  const method = init?.method ?? 'GET'
  h.ops.push(`fetch ${method} ${u.host}${u.pathname}`)
  const f = meta.failures.find((x) => x.method === method && x.path.test(u.pathname))
  if (f) {
    if (f.times !== undefined && --f.times <= 0) meta.failures.splice(meta.failures.indexOf(f), 1)
    return res(f.body ?? {}, f.status)
  }
  if (u.host === 'graph.threads.net') {
    if (u.pathname === '/v1.0/me') return res(meta.threadsMe)
    const m = u.pathname.match(/^\/v1\.0\/([^/]+)\/replies$/)
    if (m && method === 'GET') {
      const id = m[1]
      if (meta.threadsComments[id]) return res({ data: meta.threadsComments[id] })
      return res({ data: meta.threadsChildren[id] ?? [] })
    }
    if (method === 'POST' && u.pathname === '/v1.0/tu1/threads')
      return res({ id: `C${++meta.seq}` })
    if (method === 'POST' && u.pathname === '/v1.0/tu1/threads_publish') {
      return res({ id: `TR${++meta.seq}` })
    }
    if (method === 'POST' && /^\/v1\.0\/[^/]+\/manage_reply$/.test(u.pathname)) {
      return res({ success: true })
    }
  }
  if (u.host === 'graph.instagram.com') {
    if (u.pathname === '/v21.0/me') return res(meta.igMe)
    const c = u.pathname.match(/^\/v21\.0\/([^/]+)\/comments$/)
    if (c && method === 'GET') return res({ data: meta.igComments[c[1]] ?? [] })
    const r = u.pathname.match(/^\/v21\.0\/([^/]+)\/replies$/)
    if (r && method === 'POST') return res({ id: `IR${++meta.seq}` })
    if (method === 'POST' && /^\/v21\.0\/[^/]+$/.test(u.pathname)) return res({ success: true })
  }
  return res({ error: { code: 100 } }, 404)
}
const fetchMock = vi.fn(fakeFetch)

const tc = (id: string, text: string, over: Json = {}): Json => ({
  id,
  text,
  username: `user_${id}`,
  timestamp: '2026-12-09T14:00:00+0000',
  has_replies: false,
  is_reply_owned_by_me: false,
  hide_status: 'NOT_HUSHED',
  ...over,
})
const ic = (id: string, text: string, over: Json = {}): Json => ({
  id,
  text,
  username: `ig_${id}`,
  from: { id: `f_${id}`, username: `ig_${id}` },
  hidden: false,
  replies: { data: [] },
  ...over,
})

function draft(id: string, date: string, variants: Json[]) {
  return {
    id,
    date,
    locale: 'en',
    category: 'saju',
    cardName: 'x',
    cardImage: '/x.png',
    isReversed: false,
    hook: 'hook',
    variants,
    status: 'published',
    createdAt: `${date}T09:00:00Z`,
    updatedAt: `${date}T09:00:00Z`,
  }
}

const DRAFTS: Record<string, unknown[]> = {
  '2026-12-09': [
    draft('d1', '2026-12-09', [
      {
        platform: 'threads',
        caption: 'the quiet power of a water day\nsecond line',
        hashtags: [],
        externalId: 'T1',
        publishedAt: '2026-12-09T13:05:00Z',
        publishedUrl: 'https://www.threads.net/t/T1',
      },
      {
        platform: 'instagram',
        caption: 'Water days ask for patience.',
        hashtags: [],
        externalId: 'I1',
        publishedAt: '2026-12-09T13:05:00Z',
      },
      { platform: 'youtube', caption: 'x', hashtags: [] },
    ]),
    draft('d2', '2026-12-09', [{ platform: 'threads', caption: 'unpublished', hashtags: [] }]),
  ],
  // publishedAt 없음 → 초안 날짜(12:00Z) 기준 = 27시간 전 → 창 안.
  '2026-12-08': [
    draft('d3', '2026-12-08', [
      { platform: 'threads', caption: 'yesterday post', hashtags: [], externalId: 'T2' },
    ]),
  ],
  // 72시간 밖 — 스캔하지 않는다.
  '2026-12-06': [
    draft('d4', '2026-12-06', [
      {
        platform: 'threads',
        caption: 'old post',
        hashtags: [],
        externalId: 'TOLD',
        publishedAt: '2026-12-05T10:00:00Z',
      },
    ]),
  ],
}

type LlmOut = { ok: false; reason: string; usd?: number; mode?: SocialBudgetMode } | Json
let llmResponder: (userPrompt: string) => LlmOut
const REPLY_OK = {
  action: 'reply',
  category: 'praise',
  reason: 'kind',
  text: 'so glad this found you',
}

// 같은 문구는 하루 한 번만 게시되므로(반복 방지), 기본 응답은 호출마다 문구를 조금씩 바꾼다.
const VARIANT_WORDS = [
  'gentle',
  'quiet',
  'steady',
  'bright',
  'kind',
  'calm',
  'warm',
  'soft',
  'clear',
]
let replySeq = 0
function uniqueReply() {
  const n = replySeq++
  return n === 0
    ? REPLY_OK
    : { ...REPLY_OK, text: `${REPLY_OK.text}, ${VARIANT_WORDS[(n - 1) % 9]}` }
}

function budget(mode: SocialBudgetMode) {
  return {
    mode,
    month: '2026-12',
    spentUsd: 0,
    budgetUsd: 200,
    todaySpentUsd: 0,
    paceUsd: 6.45,
    byKind: {},
    ledger: 'redis',
    reason: 'ok',
  }
}

function run() {
  return runReplies({ deadlineMs: Date.now() + 270_000, now: NOW })
}

function claim(platform: string, id: string) {
  return h.store.get(`social:reply:claim:${platform}:${id}`)
}

function postCalls() {
  return fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST')
}

beforeEach(() => {
  h.store.clear()
  h.ops.length = 0
  h.state.redisDown = false
  meta.threadsMe = { id: 'tu1', username: 'destinypal' }
  meta.igMe = { user_id: 'ig1', username: 'destinypal' }
  meta.threadsComments = { T1: [], T2: [], TOLD: [] }
  meta.threadsChildren = {}
  meta.igComments = { I1: [] }
  meta.failures = []
  meta.seq = 0
  fetchMock.mockClear()
  fetchMock.mockImplementation(fakeFetch)
  global.fetch = fetchMock as unknown as typeof fetch
  process.env = {
    ...originalEnv,
    SOCIAL_AUTO_REPLY: 'on',
    THREADS_USER_ID: 'tu1',
    THREADS_ACCESS_TOKEN: 'env-threads',
    IG_USER_ID: 'ig1',
    IG_ACCESS_TOKEN: 'env-ig',
  }
  delete process.env.SOCIAL_REPLY_DAILY_LIMIT
  delete process.env.SOCIAL_AUTO_HIDE
  delete process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT
  h.getSocialBudget.mockReset().mockResolvedValue(budget('full'))
  h.getDrafts.mockReset().mockImplementation(async (date: string) => DRAFTS[date] ?? [])
  replySeq = 0
  llmResponder = () => uniqueReply()
  h.llm
    .mockReset()
    .mockImplementation(async (req: { userPrompt: string }, parse: (raw: unknown) => unknown) => {
      const out = llmResponder(req.userPrompt)
      if (out.ok === false) {
        return { ok: false, reason: out.reason, usd: out.usd ?? 0, mode: out.mode ?? 'full' }
      }
      const data = parse(out)
      return data
        ? { ok: true, data, usd: 0.012, model: 'model-x', mode: 'full' }
        : { ok: false, reason: 'invalid_json', usd: 0.012, mode: 'full' }
    })
  for (const fn of Object.values(h.logger)) fn.mockReset()
  h.crisisAlert.mockReset().mockResolvedValue('sent')
})

afterEach(() => {
  process.env = originalEnv
  global.fetch = ORIGINAL_FETCH
})

// ── env helpers ──────────────────────────────────────────────────────────────

describe('env', () => {
  it('autoReplyEnabled is off by default and on for on|true|1', () => {
    delete process.env.SOCIAL_AUTO_REPLY
    expect(autoReplyEnabled()).toBe(false)
    for (const v of ['on', 'TRUE', '1', ' on ']) {
      process.env.SOCIAL_AUTO_REPLY = v
      expect(autoReplyEnabled()).toBe(true)
    }
    for (const v of ['off', 'yes', '0', '']) {
      process.env.SOCIAL_AUTO_REPLY = v
      expect(autoReplyEnabled()).toBe(false)
    }
  })

  it('replyDailyLimit: default 40, cap 100, lean ≤ 10, off 0', () => {
    expect(replyDailyLimit('full')).toBe(40)
    expect(replyDailyLimit('lean')).toBe(10)
    expect(replyDailyLimit('off')).toBe(0)
    process.env.SOCIAL_REPLY_DAILY_LIMIT = '500'
    expect(replyDailyLimit('full')).toBe(100)
    process.env.SOCIAL_REPLY_DAILY_LIMIT = '6'
    expect(replyDailyLimit('full')).toBe(6)
    expect(replyDailyLimit('lean')).toBe(6)
    process.env.SOCIAL_REPLY_DAILY_LIMIT = '0'
    expect(replyDailyLimit('full')).toBe(0)
    process.env.SOCIAL_REPLY_DAILY_LIMIT = 'abc'
    expect(replyDailyLimit('full')).toBe(40)
  })
})

// ── gates ────────────────────────────────────────────────────────────────────

describe('gates', () => {
  it('disabled ⇒ no fetch, no budget read, no LLM, no Redis', async () => {
    delete process.env.SOCIAL_AUTO_REPLY
    const r = await run()
    expect(r.skippedRun).toBe('disabled')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(h.getSocialBudget).not.toHaveBeenCalled()
    expect(h.llm).not.toHaveBeenCalled()
    expect(h.ops).toEqual([])
  })

  it('no platform keys ⇒ not_configured', async () => {
    delete process.env.THREADS_ACCESS_TOKEN
    delete process.env.IG_USER_ID
    const r = await run()
    expect(r.skippedRun).toBe('not_configured')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('budget mode off ⇒ run skipped with zero LLM calls and zero fetches', async () => {
    h.getSocialBudget.mockResolvedValue(budget('off'))
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    const r = await run()
    expect(r.skippedRun).toBe('budget_off')
    expect(r.mode).toBe('off')
    expect(h.llm).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('SOCIAL_REPLY_DAILY_LIMIT=0 ⇒ limit_zero', async () => {
    process.env.SOCIAL_REPLY_DAILY_LIMIT = '0'
    expect((await run()).skippedRun).toBe('limit_zero')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('run lock held ⇒ locked, nothing fetched', async () => {
    h.store.set('social:lock:replies-run', 'other')
    const r = await run()
    expect(r.skippedRun).toBe('locked')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(h.store.get('social:lock:replies-run')).toBe('other')
  })

  it('Redis unavailable ⇒ skipped (pause state unreadable = paused; a reply also needs a confirmed claim), no LLM', async () => {
    h.state.redisDown = true
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    const r = await run()
    // 정지 플래그를 읽지 못하면 답글은 멈춘 것으로 본다(pause.ts fail mode) — 락보다 먼저.
    expect(r.skippedRun).toBe('paused')
    expect(h.llm).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

// ── pause ───────────────────────────────────────────────────────────────────

describe('pause', () => {
  const flag = (scope: string, until: string | null = null) => ({
    scope,
    until,
    reason: 'test',
    setBy: 'admin@example.com',
    via: 'button',
    setAt: '2026-12-09T14:00:00Z',
  })

  it('replies paused ⇒ skippedRun paused before budget, lock and LLM', async () => {
    h.store.set('social:pause:replies', flag('replies'))
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    const r = await run()
    expect(r.skippedRun).toBe('paused')
    expect(h.getSocialBudget).not.toHaveBeenCalled()
    expect(h.llm).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(h.ops.some((o) => o.startsWith('setnx social:lock:replies-run'))).toBe(false)
  })

  it("'all' pauses replies too; an expired flag does not", async () => {
    h.store.set('social:pause:all', flag('all'))
    expect((await run()).skippedRun).toBe('paused')
    h.store.set('social:pause:all', flag('all', '2026-12-09T14:59:00Z')) // NOW 이전 = 지남
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    const r = await run()
    expect(r.skippedRun).toBeUndefined()
    expect(r.replied).toBe(1)
  })

  it('a pause set mid-run stops before the next Meta post and releases that claim', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this'), tc('c2', 'so true for me')]
    // 첫 답글이 게시되는 순간 정지 버튼이 눌린다.
    fetchMock.mockImplementation(async (input: string | URL, init?: RequestInit) => {
      const out = await fakeFetch(input, init)
      if (String(input).includes('/threads_publish')) {
        h.store.set('social:pause:replies', flag('replies'))
      }
      return out
    })
    const r = await run()
    expect(r.replied).toBe(1)
    expect(r.pausedMidRun).toBe(true)
    const publishes = h.ops.filter((o) => o.includes('threads_publish'))
    expect(publishes).toHaveLength(1)
    // 두 번째 댓글의 클레임은 풀려 있다 — 재개 후 다시 시도된다.
    const claims = [...h.store.keys()].filter((k) => k.startsWith('social:reply:claim:threads:'))
    expect(claims).toHaveLength(1)
    expect(h.ops.some((o) => o.startsWith('del social:reply:claim:threads:'))).toBe(true)
  })
})

// ── happy path ───────────────────────────────────────────────────────────────

describe('reply flow', () => {
  it('replies once on Threads with a claim, counters and lock release', async () => {
    meta.threadsComments.T1 = [tc('c1', 'this is so me, born 1990-05-05 lol')]
    const r = await run()
    expect(r.skippedRun).toBeUndefined()
    expect(r).toMatchObject({
      dayKey: DAY,
      mode: 'full',
      scanned: 1,
      replied: 1,
      llmCalls: 1,
      skipped: 0,
    })
    expect(r.usd).toBeCloseTo(0.012, 9)

    expect(h.llm).toHaveBeenCalledTimes(1)
    const [req] = h.llm.mock.calls[0]
    expect(req.kind).toBe('reply')
    expect(req.userPrompt).toContain('Platform: threads')
    expect(req.userPrompt).toContain('<post>the quiet power of a water day</post>')
    expect(req.userPrompt).toMatch(
      /<comment author_is="a member of the public">this is so me, born \[date\] lol<\/comment>/
    )
    expect(req.userPrompt).not.toContain('1990')

    const posts = postCalls()
    expect(posts.map((c) => new URL(String(c[0])).pathname)).toEqual([
      '/v1.0/tu1/threads',
      '/v1.0/tu1/threads_publish',
    ])
    const form = Object.fromEntries(new URLSearchParams(String((posts[0][1] as RequestInit).body)))
    expect(form).toMatchObject({
      media_type: 'TEXT',
      reply_to_id: 'c1',
      text: 'so glad this found you',
      access_token: 'TT',
    })

    expect(claim('threads', 'c1')).toMatch(/^done:TR\d+$/)
    expect(h.store.get(`social:reply:user:threads:T1:${hashAuthor('user_c1')}`)).toBe('c1')
    expect(await getReplyStats(DAY)).toEqual({
      dayKey: DAY,
      replied: 1,
      skipped: 0,
      flaggedSensitive: 0,
      llmCalls: 1,
    })
    expect(h.store.has('social:lock:replies-run')).toBe(false)
    // 72시간 밖 글은 조회하지 않는다; publishedAt 없는 어제 글은 조회한다.
    const gets = fetchMock.mock.calls.map((c) => new URL(String(c[0])).pathname)
    expect(gets).toContain('/v1.0/T2/replies')
    expect(gets).not.toContain('/v1.0/TOLD/replies')
  })

  it('replies on Instagram via /{comment-id}/replies', async () => {
    meta.igComments.I1 = [ic('k1', 'so true, needed this')]
    const r = await run()
    expect(r.replied).toBe(1)
    const posts = postCalls()
    expect(posts).toHaveLength(1)
    expect(new URL(String(posts[0][0])).pathname).toBe('/v21.0/k1/replies')
    expect(
      Object.fromEntries(new URLSearchParams(String((posts[0][1] as RequestInit).body)))
    ).toEqual({
      message: 'so glad this found you',
      access_token: 'IT',
    })
    expect(h.llm.mock.calls[0][0].userPrompt).toContain('Platform: instagram')
    expect(claim('instagram', 'k1')).toMatch(/^done:IR\d+$/)
  })

  it('claims before posting: claim → user key → POST → done', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    await run()
    const claimIdx = h.ops.indexOf('setnx social:reply:claim:threads:c1')
    const userIdx = h.ops.findIndex((o) => o.startsWith('setnx social:reply:user:threads:T1:'))
    const postIdx = h.ops.indexOf('fetch POST graph.threads.net/v1.0/tu1/threads')
    const doneIdx = h.ops.findIndex((o) => o.startsWith('set social:reply:claim:threads:c1=done:'))
    expect(claimIdx).toBeGreaterThan(-1)
    expect(claimIdx).toBeLessThan(userIdx)
    expect(userIdx).toBeLessThan(postIdx)
    expect(postIdx).toBeLessThan(doneIdx)
  })

  it('a second run never replies to the same comment again', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    await run()
    h.llm.mockClear()
    fetchMock.mockClear()
    const r2 = await run()
    expect(r2.replied).toBe(0)
    expect(r2.skipped).toBe(0)
    expect(h.llm).not.toHaveBeenCalled()
    expect(postCalls()).toHaveLength(0)
  })
})

// ── deterministic skips ─────────────────────────────────────────────────────

describe('deterministic skips (no LLM)', () => {
  it('own / hidden / claimed / link / spam / emoji / repeated / crisis never reach the LLM', async () => {
    h.store.set('social:reply:claim:threads:c_claimed', 'done:x')
    meta.threadsComments.T1 = [
      tc('c_own1', 'thanks all', { is_reply_owned_by_me: true }),
      tc('c_own2', 'thanks all', { username: 'DestinyPal' }),
      tc('c_hidden', 'nice', { hide_status: 'HIDDEN' }),
      tc('c_claimed', 'love it'),
      tc('c_link', 'see https://spam.example'),
      tc('c_domain', 'go to mysite.com now'),
      tc('c_spam', 'dm me for promo'),
      tc('c_emoji', '🔥🔥🔥'),
      tc('c_rep', 'yessssss'),
      tc('c_mentions', '@a @b @c look at this'),
      tc('c_crisis', 'honestly I want to die, born 5/5/90 at 3:30pm'),
    ]
    meta.igComments.I1 = [
      ic('k_own', 'hi', { from: { id: 'ig1', username: 'whatever' } }),
      ic('k_hidden', 'hello there', { hidden: true }),
    ]
    const r = await run()
    expect(h.llm).not.toHaveBeenCalled()
    expect(postCalls()).toHaveLength(0)
    expect(r.scanned).toBe(13)
    expect(r.skipped).toBe(6) // link, domain, spam, emoji, repeated, mentions
    expect(r.flaggedSensitive).toBe(1)
    expect(claim('threads', 'c_link')).toBe('skipped:link')
    expect(claim('threads', 'c_spam')).toBe('skipped:spam')
    expect(claim('threads', 'c_emoji')).toBe('skipped:too_short')
    expect(claim('threads', 'c_crisis')).toBe('flagged:crisis')
    // 우리 댓글·숨김은 표시하지 않는다(숨김 해제되면 다시 볼 수 있게).
    expect(claim('threads', 'c_own1')).toBeUndefined()
    expect(claim('threads', 'c_hidden')).toBeUndefined()
    expect(claim('instagram', 'k_own')).toBeUndefined()

    const flagged = await listFlaggedComments()
    expect(flagged).toHaveLength(1)
    expect(flagged[0]).toMatchObject({
      platform: 'threads',
      commentId: 'c_crisis',
      postExternalId: 'T1',
      permalink: 'https://www.threads.net/t/T1',
      category: 'crisis',
      at: NOW.toISOString(),
    })
    expect(flagged[0].excerpt).not.toMatch(/\d/)
    expect(flagged[0].excerpt).toContain('[date]')
    expect(await getReplyStats(DAY)).toMatchObject({ skipped: 6, flaggedSensitive: 1, llmCalls: 0 })

    // 두 번째 실행: 모두 이미 처리됨 — 다시 세지도, 다시 플래그하지도 않는다.
    const r2 = await run()
    expect(r2.skipped).toBe(0)
    expect(r2.flaggedSensitive).toBe(0)
    expect(await listFlaggedComments()).toHaveLength(1)
  })

  it('one reply per commenter per post (same run and across runs)', async () => {
    meta.threadsComments.T1 = [
      tc('c1', 'love this', { username: 'ann' }),
      tc('c2', 'also this one', { username: 'ANN' }),
    ]
    const r = await run()
    expect(h.llm).toHaveBeenCalledTimes(1)
    expect(r.replied).toBe(1)
    expect(claim('threads', 'c2')).toBe('skipped:user_dup')

    // 다음 실행에 같은 사람이 새 댓글 — LLM 없이 스킵.
    meta.threadsComments.T1.push(tc('c3', 'and another', { username: 'ann' }))
    h.llm.mockClear()
    await run()
    expect(h.llm).not.toHaveBeenCalled()
    expect(claim('threads', 'c3')).toBe('skipped:user_dup')
  })

  it('skips comments we already answered on the platform (claim lost)', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this', { has_replies: true })]
    meta.threadsChildren.c1 = [{ id: 'x1', username: 'destinypal', is_reply_owned_by_me: true }]
    meta.igComments.I1 = [
      ic('k1', 'love this', {
        replies: { data: [{ id: 'y1', username: 'someone', from: { id: 'ig1' } }] },
      }),
    ]
    const r = await run()
    expect(h.llm).not.toHaveBeenCalled()
    expect(postCalls()).toHaveLength(0)
    expect(claim('threads', 'c1')).toBe('skipped:already_replied')
    expect(claim('instagram', 'k1')).toBe('skipped:already_replied')
    expect(r.skipped).toBe(2)
  })

  it('checks Threads children when has_replies is missing, and replies if none are ours', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this', { has_replies: undefined })]
    meta.threadsChildren.c1 = [{ id: 'x1', username: 'other', is_reply_owned_by_me: false }]
    const r = await run()
    expect(
      fetchMock.mock.calls.some((c) => new URL(String(c[0])).pathname === '/v1.0/c1/replies')
    ).toBe(true)
    expect(r.replied).toBe(1)
  })
})

// ── caps ─────────────────────────────────────────────────────────────────────

describe('caps', () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => tc(`c${i}`, `love this ${'x'.repeat(i)}`))

  it('daily reply cap reached ⇒ no LLM calls, comments left unclaimed', async () => {
    h.store.set(`social:reply:count:${DAY}`, 40)
    meta.threadsComments.T1 = many(3)
    const r = await run()
    expect(h.llm).not.toHaveBeenCalled()
    expect(r.scanned).toBe(3)
    expect(claim('threads', 'c0')).toBeUndefined()
  })

  it('daily LLM-call cap (1.5 × limit) ⇒ no LLM calls', async () => {
    h.store.set(`social:reply:llm:${DAY}`, 60)
    meta.threadsComments.T1 = many(2)
    await run()
    expect(h.llm).not.toHaveBeenCalled()
  })

  it('per-run cap = ceil(limit / 2)', async () => {
    process.env.SOCIAL_REPLY_DAILY_LIMIT = '4'
    meta.threadsComments.T1 = many(5)
    const r = await run()
    expect(r.replied).toBe(2)
    expect(h.llm).toHaveBeenCalledTimes(2)
    expect(claim('threads', 'c2')).toBeUndefined()
  })

  it('lean mode caps the day at 10 (5 per run)', async () => {
    h.getSocialBudget.mockResolvedValue(budget('lean'))
    meta.threadsComments.T1 = many(7)
    const r = await run()
    expect(r.mode).toBe('lean')
    expect(r.replied).toBe(5)

    h.store.set(`social:reply:count:${DAY}`, 10)
    h.llm.mockClear()
    await run()
    expect(h.llm).not.toHaveBeenCalled()
  })

  it('budget guard denial mid-run stops further LLM calls; nothing claimed', async () => {
    llmResponder = () => ({ ok: false, reason: 'budget', mode: 'full' })
    meta.threadsComments.T1 = many(3)
    const r = await run()
    expect(h.llm).toHaveBeenCalledTimes(1)
    expect(r.llmCalls).toBe(0)
    expect(claim('threads', 'c0')).toBeUndefined()
    expect(postCalls()).toHaveLength(0)
  })

  it('LLM result in lean mode tightens the cap for the rest of the run', async () => {
    process.env.SOCIAL_REPLY_DAILY_LIMIT = '40'
    h.llm.mockImplementation(async (_req: unknown, parse: (raw: unknown) => unknown) => ({
      ok: true,
      data: parse(uniqueReply()),
      usd: 0.01,
      model: 'm',
      mode: 'lean',
    }))
    meta.threadsComments.T1 = many(8)
    const r = await run()
    expect(r.mode).toBe('lean')
    expect(r.replied).toBe(5)
  })
})

// ── LLM outcomes ─────────────────────────────────────────────────────────────

describe('LLM outcomes', () => {
  it('sensitive category ⇒ flagged, never posted', async () => {
    llmResponder = () => ({
      action: 'reply',
      category: 'health',
      reason: 'meds',
      text: 'stop your meds',
    })
    meta.igComments.I1 = [ic('k1', 'should I stop my meds during retrograde')]
    const r = await run()
    expect(postCalls()).toHaveLength(0)
    expect(r.flaggedSensitive).toBe(1)
    expect(claim('instagram', 'k1')).toBe('flagged:health')
    expect((await listFlaggedComments())[0]).toMatchObject({
      platform: 'instagram',
      category: 'health',
      postExternalId: 'I1',
    })
  })

  it('reply text failing validation ⇒ skipped, never posted', async () => {
    llmResponder = () => ({
      action: 'reply',
      category: 'question',
      reason: 'q',
      text: 'your chart says you are fire',
    })
    meta.threadsComments.T1 = [tc('c1', 'what am I?')]
    const r = await run()
    expect(postCalls()).toHaveLength(0)
    expect(r.skipped).toBe(1)
    expect(r.llmCalls).toBe(1)
    expect(claim('threads', 'c1')).toBe('skipped:invalid_reading')
  })

  it('model skip is remembered; invalid json goes to admin review (no second paid call); transient error is retried', async () => {
    let n = 0
    llmResponder = () => {
      n++
      if (n === 1) return { action: 'skip', category: 'spam', reason: 'bot', text: '' }
      if (n === 2) return { nonsense: true }
      return { ok: false, reason: 'error', usd: 0.03 }
    }
    meta.threadsComments.T1 = [
      tc('c1', 'hmm interesting'),
      tc('c2', 'ok then sure'),
      tc('c3', 'wait really'),
    ]
    const r = await run()
    expect(r.llmCalls).toBe(3)
    expect(r.usd).toBeCloseTo(0.012 + 0.012 + 0.03, 9)
    expect(claim('threads', 'c1')).toBe('skipped:llm_skip')
    expect(claim('threads', 'c2')).toBe('flagged:review')
    expect(claim('threads', 'c3')).toBeUndefined()
  })

  it.each(['refusal', 'truncated'])(
    'model %s ⇒ flagged for admin review (never silently skipped)',
    async (reason) => {
      llmResponder = () => ({ ok: false, reason, usd: 0.02 })
      meta.threadsComments.T1 = [tc('c1', 'honestly everything feels pointless lately')]
      const r = await run()
      expect(postCalls()).toHaveLength(0)
      expect(r.flaggedSensitive).toBe(1)
      expect(claim('threads', 'c1')).toBe('flagged:review')
      expect((await listFlaggedComments())[0]).toMatchObject({
        platform: 'threads',
        category: 'review',
      })
    }
  )

  it('deadline-refused call (no paid call) leaves the comment for the next run', async () => {
    llmResponder = () => ({ ok: false, reason: 'error' })
    h.llm.mockImplementationOnce(async () => ({
      ok: false,
      reason: 'error',
      usd: 0,
      mode: 'full',
      detail: 'deadline',
    }))
    meta.threadsComments.T1 = [tc('c1', 'hmm interesting'), tc('c2', 'ok then sure')]
    const r = await run()
    expect(h.llm).toHaveBeenCalledTimes(1)
    expect(r.llmCalls).toBe(0)
    expect(claim('threads', 'c1')).toBeUndefined()
    expect(claim('threads', 'c2')).toBeUndefined()
  })

  it.each([
    'kms',
    "honestly i don't want to be alive anymore",
    'i just want to end it all',
    'they would be better off dead without me',
    'there is no reason to live',
    'thinking about how to unalive',
  ])('crisis phrasing %j ⇒ flagged before any LLM call', async (text) => {
    meta.threadsComments.T1 = [tc('c1', text)]
    const r = await run()
    expect(h.llm).not.toHaveBeenCalled()
    expect(claim('threads', 'c1')).toBe('flagged:crisis')
    expect(r.flaggedSensitive).toBe(1)
  })
})

// ── repetition guard ────────────────────────────────────────────────────────

describe('repetition guard (Meta spam rules)', () => {
  it('the same reply text is posted at most once per platform per day', async () => {
    llmResponder = () => REPLY_OK
    meta.threadsComments.T1 = [tc('c1', 'love this'), tc('c2', 'love this too')]
    const r = await run()
    expect(postCalls()).toHaveLength(2) // threads = container + publish, 한 번
    expect(r.replied).toBe(1)
    expect(claim('threads', 'c2')).toBe('skipped:dup_text')
    // 작성자 키는 풀려 같은 사람의 다른 댓글은 기회가 남는다
    expect(
      [...h.store.keys()].some(
        (k) => k.startsWith('social:reply:user:threads:T1:') && k.endsWith(hashAuthor('user_c2'))
      )
    ).toBe(false)
  })

  it('"link in bio" replies are capped at ceil(limit / 8) per platform per day', async () => {
    process.env.SOCIAL_REPLY_DAILY_LIMIT = '16' // ⇒ CTA cap 2 per platform
    let n = 0
    llmResponder = () => ({
      action: 'reply',
      category: 'question',
      reason: 'asks for a reading',
      text: `we don't read charts here, but the free reading — link in bio — has it, ${VARIANT_WORDS[n++]}`,
    })
    meta.threadsComments.T1 = [tc('c1', 'what about me?'), tc('c2', 'and me?'), tc('c3', 'me too?')]
    const r = await run()
    expect(r.replied).toBe(2)
    expect(claim('threads', 'c3')).toBe('skipped:cta_cap')
  })
})

// ── platform failures ───────────────────────────────────────────────────────

describe('platform failures', () => {
  it('transient post failure releases claim + user key; the retry reuses the paid text (no 2nd LLM call)', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    meta.failures.push({ method: 'POST', path: /\/v1\.0\/tu1\/threads$/, status: 500, times: 1 })
    const r = await run()
    expect(r.replied).toBe(0)
    expect(claim('threads', 'c1')).toBeUndefined()
    expect([...h.store.keys()].some((k) => k.startsWith('social:reply:user:'))).toBe(false)
    expect(h.store.get('social:reply:text:threads:c1')).toEqual({
      text: 'so glad this found you',
      category: 'praise',
    })

    const r2 = await run()
    expect(r2.replied).toBe(1)
    expect(r2.llmCalls).toBe(0)
    expect(h.llm).toHaveBeenCalledTimes(1)
    expect(claim('threads', 'c1')).toMatch(/^done:/)
    const form = Object.fromEntries(
      new URLSearchParams(String((postCalls().at(-2)?.[1] as RequestInit).body))
    )
    expect(form).toMatchObject({ reply_to_id: 'c1', text: 'so glad this found you' })
  })

  it('a stored text that no longer validates is discarded and the LLM decides again', async () => {
    h.store.set('social:reply:text:threads:c1', { text: 'see destinypal.com', category: 'ok' })
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    const r = await run()
    expect(h.llm).toHaveBeenCalledTimes(1)
    expect(r.replied).toBe(1)
    const form = Object.fromEntries(
      new URLSearchParams(String((postCalls()[0][1] as RequestInit).body))
    )
    expect(form.text).toBe('so glad this found you')
  })

  it('permanent post failure marks the claim failed and frees the commenter', async () => {
    meta.igComments.I1 = [ic('k1', 'love this')]
    meta.failures.push({
      method: 'POST',
      path: /\/v21\.0\/k1\/replies$/,
      status: 400,
      body: { error: { code: 100 } },
    })
    const r = await run()
    expect(r.replied).toBe(0)
    expect(claim('instagram', 'k1')).toBe('failed')
    expect([...h.store.keys()].some((k) => k.startsWith('social:reply:user:instagram'))).toBe(false)
  })

  it('permission error stops only that platform and is logged once per day', async () => {
    meta.failures.push({
      method: 'GET',
      path: /^\/v1\.0\/T1\/replies$/,
      status: 400,
      body: { error: { code: 10, type: 'OAuthException' } },
    })
    meta.igComments.I1 = [ic('k1', 'love this')]
    const r = await run()
    expect(r.stoppedPlatforms).toEqual([{ platform: 'threads', reason: 'permission' }])
    expect(r.replied).toBe(1) // IG 는 계속
    expect(
      fetchMock.mock.calls.some((c) => new URL(String(c[0])).pathname === '/v1.0/T2/replies')
    ).toBe(false)
    const errorLogs = h.logger.error.mock.calls.filter((c) =>
      String(c[0]).includes('platform stopped')
    )
    expect(errorLogs).toHaveLength(1)
    expect(errorLogs[0][1]).toMatchObject({ platform: 'threads', reason: 'permission' })

    h.logger.error.mockClear()
    const r2 = await run()
    expect(r2.stoppedPlatforms).toEqual([{ platform: 'threads', reason: 'permission' }])
    expect(h.logger.error).not.toHaveBeenCalled()
  })

  it('rate limit while posting stops the platform and releases the claim', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this'), tc('c2', 'me too honestly')]
    meta.failures.push({ method: 'POST', path: /\/v1\.0\/tu1\/threads$/, status: 429 })
    const r = await run()
    expect(r.stoppedPlatforms).toEqual([{ platform: 'threads', reason: 'rate_limit' }])
    expect(h.llm).toHaveBeenCalledTimes(1)
    expect(claim('threads', 'c1')).toBeUndefined()
  })

  it('identity failure (token) stops the platform before any comment fetch', async () => {
    meta.failures.push({
      method: 'GET',
      path: /^\/v21\.0\/me$/,
      status: 400,
      body: { error: { code: 190 } },
    })
    meta.igComments.I1 = [ic('k1', 'love this')]
    const r = await run()
    expect(r.stoppedPlatforms).toEqual([{ platform: 'instagram', reason: 'token' }])
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/comments'))).toBe(false)
  })

  it('deadline already passed ⇒ nothing fetched or answered', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this')]
    const r = await runReplies({ deadlineMs: Date.now() - 1, now: NOW })
    expect(r.scanned).toBe(0)
    expect(h.llm).not.toHaveBeenCalled()
  })
})

// ── privacy ──────────────────────────────────────────────────────────────────

describe('crisis alert (admin push)', () => {
  it('a regex crisis flag pushes once per comment; the bot never replies', async () => {
    meta.threadsComments.T1 = [tc('c_crisis', 'honestly I want to die')]
    const r = await run()
    expect(h.llm).not.toHaveBeenCalled()
    expect(postCalls()).toHaveLength(0)
    expect(r.crisisAlerts).toBe(1)
    expect(h.crisisAlert).toHaveBeenCalledTimes(1)
    // 원문은 알림 함수에 넘기지도 않는다 — 플랫폼·id·날짜만.
    expect(h.crisisAlert).toHaveBeenCalledWith({
      platform: 'threads',
      commentId: 'c_crisis',
      dayKey: DAY,
    })
    const r2 = await run()
    expect(r2.crisisAlerts).toBe(0)
    expect(h.crisisAlert).toHaveBeenCalledTimes(1)
  })

  it('a model crisis verdict pushes too; other sensitive flags and review do not', async () => {
    const byComment: Record<string, LlmOut> = {
      k1: { action: 'skip', category: 'crisis', reason: 'self-harm', text: '' },
      k2: { action: 'skip', category: 'health', reason: 'meds', text: '' },
      k3: { action: 'reply', category: 'nonsense', reason: 'x', text: 'x' },
    }
    llmResponder = (prompt) => {
      const key = Object.keys(byComment).find((k) => prompt.includes(`text-${k}`))
      return key ? byComment[key] : uniqueReply()
    }
    meta.igComments.I1 = [
      ic('k1', 'text-k1 everything feels heavy lately'),
      ic('k2', 'text-k2 should I stop my meds'),
      ic('k3', 'text-k3 hmm'),
    ]
    const r = await run()
    expect(postCalls()).toHaveLength(0)
    expect(claim('instagram', 'k1')).toBe('flagged:crisis')
    expect(claim('instagram', 'k2')).toBe('flagged:health')
    expect(claim('instagram', 'k3')).toBe('flagged:review')
    expect(h.crisisAlert).toHaveBeenCalledTimes(1)
    expect(h.crisisAlert).toHaveBeenCalledWith({
      platform: 'instagram',
      commentId: 'k1',
      dayKey: DAY,
    })
    expect(r.crisisAlerts).toBe(1)
  })

  it('an alert that was not sent is not counted and does not stop the run', async () => {
    h.crisisAlert.mockResolvedValue('no_subscription')
    meta.threadsComments.T1 = [tc('c_crisis', 'I want to die'), tc('c2', 'love this')]
    const r = await run()
    expect(r.crisisAlerts).toBe(0)
    expect(r.flaggedSensitive).toBe(1)
    expect(r.replied).toBe(1)
  })
})

// ── quiet runs (8×/day schedule) ─────────────────────────────────────────────

describe('quiet runs make zero Claude calls', () => {
  it('no comments anywhere ⇒ zero LLM calls, zero POSTs, nothing claimed', async () => {
    const r = await run()
    expect(r.skippedRun).toBeUndefined()
    expect(h.llm).not.toHaveBeenCalled()
    expect(postCalls()).toHaveLength(0)
    expect(r.replied).toBe(0)
    expect([...h.store.keys()].some((k) => k.startsWith('social:reply:claim:'))).toBe(false)
    expect(h.store.has('social:lock:replies-run')).toBe(false) // 락은 풀린다
  })

  it('only already-handled comments ⇒ zero LLM calls on the next runs', async () => {
    meta.threadsComments.T1 = [tc('c1', 'love this'), tc('c_link', 'see destinypal.com')]
    meta.igComments.I1 = [ic('k1', 'so true for me')]
    await run()
    const firstCalls = h.llm.mock.calls.length
    expect(firstCalls).toBe(2)
    // 다음 7번의 실행 — 새 댓글 없음.
    for (let i = 0; i < 7; i++) {
      const r = await run()
      expect(r.replied).toBe(0)
    }
    expect(h.llm).toHaveBeenCalledTimes(firstCalls)
  })

  it('our own replies and hidden comments never cost a Claude call', async () => {
    meta.threadsComments.T1 = [
      tc('c_own', 'thanks so much', { username: 'destinypal', is_reply_owned_by_me: true }),
      tc('c_hidden', 'whatever', { hide_status: 'HIDDEN' }),
    ]
    meta.igComments.I1 = [ic('k_hidden', 'x', { hidden: true })]
    await run()
    expect(h.llm).not.toHaveBeenCalled()
  })
})

// ── auto-hide (scam / impersonation) ────────────────────────────────────────

const SCAM_T = 'DM @reader_xx for a reading'
const SCAM_I = 'Message him on Telegram, he doubled my investment'

function hidePosts() {
  return fetchMock.mock.calls
    .map((c) => ({ url: new URL(String(c[0])), init: c[1] as RequestInit | undefined }))
    .filter(
      (x) =>
        x.init?.method === 'POST' &&
        (/\/manage_reply$/.test(x.url.pathname) || /^\/v21\.0\/[^/]+$/.test(x.url.pathname))
    )
}

describe('auto-hide (scam / impersonation)', () => {
  it('hides a scam comment on Threads and Instagram — no LLM, no reply, listed for the admin', async () => {
    meta.threadsComments.T1 = [tc('c_scam', SCAM_T), tc('c_fan', 'omg this is me')]
    meta.igComments.I1 = [ic('k_scam', SCAM_I)]
    const r = await run()
    expect(r.hidden).toBe(2)
    expect(claim('threads', 'c_scam')).toBe('skipped:hidden')
    expect(claim('instagram', 'k_scam')).toBe('skipped:hidden')
    expect(h.store.get('social:reply:hide:threads:c_scam')).toBe('hidden')
    expect(h.store.get('social:reply:hide:instagram:k_scam')).toBe('hidden')
    // 팬 댓글은 평소처럼 답글 — LLM 은 그 한 건에만.
    expect(h.llm).toHaveBeenCalledTimes(1)
    expect(r.replied).toBe(1)

    const calls = hidePosts()
    expect(calls.map((c) => `${c.url.host}${c.url.pathname}`).sort()).toEqual([
      'graph.instagram.com/v21.0/k_scam',
      'graph.threads.net/v1.0/c_scam/manage_reply',
    ])
    for (const c of calls) {
      const body = new URLSearchParams(String(c.init?.body))
      expect(body.get('hide')).toBe('true')
    }
    // 삭제(DELETE)는 절대 없다.
    expect(fetchMock.mock.calls.some((c) => (c[1] as RequestInit)?.method === 'DELETE')).toBe(false)
    expect(h.store.get('social:reply:hidecount:2026-12-09')).toBe(2)

    const list = h.store.get('social:reply:hidden') as Array<Record<string, unknown>>
    expect(list.map((x) => `${x.platform}:${x.commentId}:${x.rule}`).sort()).toEqual([
      'instagram:k_scam:messenger',
      'threads:c_scam:handle_solicit',
    ])
    const tEntry = list.find((x) => x.commentId === 'c_scam')
    expect(tEntry).toMatchObject({
      postExternalId: 'T1',
      permalink: 'https://www.threads.net/t/T1',
      at: NOW.toISOString(),
    })
  })

  it('a second run never hides or answers the same comment again', async () => {
    meta.threadsComments.T1 = [tc('c_scam', SCAM_T)]
    await run()
    fetchMock.mockClear()
    const r2 = await run()
    expect(r2.hidden).toBe(0)
    expect(hidePosts()).toHaveLength(0)
    expect(h.llm).not.toHaveBeenCalled()
  })

  it('an admin-unhidden comment is never hidden again (lock = unhidden) and never answered', async () => {
    meta.threadsComments.T1 = [tc('c_scam', SCAM_T)]
    h.store.set('social:reply:hide:threads:c_scam', 'unhidden')
    const r = await run()
    expect(r.hidden).toBe(0)
    expect(hidePosts()).toHaveLength(0)
    expect(h.llm).not.toHaveBeenCalled()
    expect(postCalls()).toHaveLength(0)
    expect(claim('threads', 'c_scam')).toBe('skipped:spam')
  })

  it('never hides crisis comments — they are flagged and pushed instead', async () => {
    meta.threadsComments.T1 = [tc('c_crisis', 'I want to die. DM @reader_xx for a reading')]
    const r = await run()
    expect(r.hidden).toBe(0)
    expect(hidePosts()).toHaveLength(0)
    expect(claim('threads', 'c_crisis')).toBe('flagged:crisis')
    expect(h.crisisAlert).toHaveBeenCalledTimes(1)
  })

  it('never hides our own comments, or fans pointing at our own handle', async () => {
    meta.threadsComments.T1 = [
      tc('c_own', SCAM_T, { username: 'destinypal', is_reply_owned_by_me: true }),
      tc('c_fan', 'DM @destinypal for a reading, it is so good'),
    ]
    const r = await run()
    expect(r.hidden).toBe(0)
    expect(hidePosts()).toHaveLength(0)
    expect(r.replied).toBe(1)
  })

  it('real fan comments are never hidden', async () => {
    meta.threadsComments.T1 = [
      tc('f1', '🔥🔥🔥'),
      tc('f2', 'loveeee'),
      tc('f3', 'check my chart lol'),
      tc('f4', 'omg this is me'),
      tc('f5', "I'm a virgo too"),
    ]
    const r = await run()
    expect(r.hidden).toBe(0)
    expect(hidePosts()).toHaveLength(0)
    expect([...h.store.keys()].some((k) => k.startsWith('social:reply:hide:'))).toBe(false)
  })

  it('SOCIAL_AUTO_HIDE=off ⇒ nothing hidden; the comment goes through the old reply path', async () => {
    process.env.SOCIAL_AUTO_HIDE = 'off'
    meta.threadsComments.T1 = [tc('c_scam', SCAM_T)]
    const r = await run()
    expect(r.hidden).toBe(0)
    expect(hidePosts()).toHaveLength(0)
    expect([...h.store.keys()].some((k) => k.startsWith('social:reply:hide:'))).toBe(false)
  })

  it('SOCIAL_AUTO_HIDE_DAILY_LIMIT=0 ⇒ nothing hidden', async () => {
    process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT = '0'
    meta.threadsComments.T1 = [tc('c_scam', SCAM_T)]
    expect((await run()).hidden).toBe(0)
    expect(hidePosts()).toHaveLength(0)
  })

  it('daily cap: stops at the limit, leaves the rest unclaimed for tomorrow (no LLM on them)', async () => {
    process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT = '1'
    meta.threadsComments.T1 = [
      tc('s1', SCAM_T),
      tc('s2', 'Contact @spellmaster_ogun for love spells'),
    ]
    const r = await run()
    expect(r.hidden).toBe(1)
    expect(hidePosts()).toHaveLength(1)
    expect(claim('threads', 's1')).toBe('skipped:hidden')
    expect(claim('threads', 's2')).toBeUndefined()
    expect(h.store.has('social:reply:hide:threads:s2')).toBe(false)
    expect(h.llm).not.toHaveBeenCalled()
    expect(postCalls()).toHaveLength(1) // 숨김 1건뿐 — 답글 없음
  })

  it('a pause set mid-run stops before the next hide (nothing claimed for it)', async () => {
    meta.threadsComments.T1 = [
      tc('s1', SCAM_T),
      tc('s2', 'Contact @spellmaster_ogun for love spells'),
    ]
    fetchMock.mockImplementation(async (input: string | URL, init?: RequestInit) => {
      const out = await fakeFetch(input, init)
      if (String(input).includes('/manage_reply')) {
        h.store.set('social:pause:replies', {
          scope: 'replies',
          until: null,
          reason: 'test',
          setBy: 'admin@example.com',
          via: 'button',
          setAt: '2026-12-09T14:00:00Z',
        })
      }
      return out
    })
    const r = await run()
    expect(r.hidden).toBe(1)
    expect(r.pausedMidRun).toBe(true)
    expect(hidePosts()).toHaveLength(1)
    expect(h.store.has('social:reply:hide:threads:s2')).toBe(false)
    expect(claim('threads', 's2')).toBeUndefined()
  })

  it('permission error on hide stops that platform for the run (no crash), lock released', async () => {
    meta.failures.push({
      method: 'POST',
      path: /\/manage_reply$/,
      status: 400,
      body: { error: { code: 10, type: 'OAuthException' } },
    })
    meta.threadsComments.T1 = [tc('s1', SCAM_T), tc('c_fan', 'love this')]
    meta.igComments.I1 = [ic('k_scam', SCAM_I)]
    const r = await run()
    expect(r.stoppedPlatforms).toEqual([{ platform: 'threads', reason: 'permission' }])
    expect(h.store.has('social:reply:hide:threads:s1')).toBe(false)
    expect(claim('threads', 's1')).toBeUndefined()
    // IG 는 계속 숨긴다.
    expect(r.hidden).toBe(1)
    expect(claim('instagram', 'k_scam')).toBe('skipped:hidden')
  })

  it('a permanent hide failure is not retried and the comment is not answered', async () => {
    meta.failures.push({
      method: 'POST',
      path: /^\/v21\.0\/k_scam$/,
      status: 400,
      body: { error: { code: 100, message: 'bad' } },
    })
    meta.igComments.I1 = [ic('k_scam', SCAM_I)]
    const r = await run()
    expect(r.hidden).toBe(0)
    expect(h.store.get('social:reply:hide:instagram:k_scam')).toBe('failed')
    expect(claim('instagram', 'k_scam')).toBe('skipped:spam')
    expect(h.llm).not.toHaveBeenCalled()
  })

  it('Redis cannot confirm the hide lock ⇒ no hide call', async () => {
    meta.threadsComments.T1 = [tc('s1', SCAM_T)]
    // 숨김 락 키만 Redis 오류로 만든다.
    const redis = await import('@/lib/cache/redis-cache')
    const setNx = vi.mocked(redis.cacheSetNx)
    const impl = setNx.getMockImplementation()!
    setNx.mockImplementation(async (k: string, v: string, ttl?: number) =>
      k.startsWith('social:reply:hide:') ? null : impl(k, v, ttl)
    )
    try {
      const r = await run()
      expect(r.hidden).toBe(0)
      expect(hidePosts()).toHaveLength(0)
      expect(claim('threads', 's1')).toBeUndefined()
      expect(h.llm).not.toHaveBeenCalled()
    } finally {
      setNx.mockImplementation(impl)
    }
  })
})

describe('privacy', () => {
  it('never logs comment text or commenter names', async () => {
    meta.threadsComments.T1 = [
      tc('c1', 'SECRET-TEXT-ONE born 1990', { username: 'secret_user_a' }),
      tc('c2', 'SECRET-TEXT-TWO I want to die', { username: 'secret_user_b' }),
    ]
    llmResponder = () => ({
      action: 'reply',
      category: 'ok',
      reason: 'SECRET-REASON',
      text: 'thanks for sharing that',
    })
    await run()
    const logged = JSON.stringify(Object.values(h.logger).flatMap((fn) => fn.mock.calls))
    expect(logged).not.toContain('SECRET-TEXT')
    expect(logged).not.toContain('secret_user')
    expect(logged).not.toContain('SECRET-REASON')
    // Redis 에도 작성자 이름·원문은 없다(플래그는 마스킹 발췌만).
    const stored = JSON.stringify([...h.store.entries()])
    expect(stored).not.toContain('secret_user')
    expect(stored).not.toContain('SECRET-TEXT-ONE')
    expect(stored).not.toContain('1990')
  })
})
