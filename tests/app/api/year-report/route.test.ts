/**
 * POST /api/year-report — 돈 경로 계약.
 *
 *  - 플래그 꺼짐 → 404(세션·차감 0)
 *  - 성공 → 정확히 1회 차감, 전문 저장, claim 유지
 *  - 같은 키 재시도 → 두 번째 차감 없음, 같은 리포트
 *  - 생성 실패 → 환불 1회 + claim 해제 + 행 failed(키 해제) → 같은 키 재시도는 새 시도로 정상 과금
 *  - 같은 입력의 완성 리포트가 있으면 → 과금 없이 그 리포트
 *  - 잔액 부족 → 402, 행·claim 남기지 않음
 *
 * 저장소(YearReport)·멱등 스토어·크레딧은 메모리 가짜로 — 실제 라우트 + 실제 withApiMiddleware 를 탄다.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

// ── 세션 · rate limit ────────────────────────────────────────────────────────
const session = { current: { user: { id: 'user-A' } } as { user: { id: string } } | null }
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => session.current) }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))

// ── 크레딧(차감·환불) ────────────────────────────────────────────────────────
const wallet = { balance: 100, consumes: [] as number[], refunds: [] as string[] }
vi.mock('@/lib/credits/creditService', () => ({
  canUseCredits: vi.fn(async (_u: string, _t: string, amount: number) =>
    wallet.balance >= amount
      ? { allowed: true, remaining: wallet.balance - amount }
      : { allowed: false, reason: 'no_credits', remaining: wallet.balance }
  ),
  consumeCredits: vi.fn(async (_u: string, _t: string, amount: number) => {
    if (wallet.balance < amount) return { success: false, error: 'no' }
    wallet.balance -= amount
    wallet.consumes.push(amount)
    return { success: true, chargedAs: 'reading' }
  }),
}))
const refundKeys = new Set<string>()
vi.mock('@/lib/credits/refundOnce', () => ({
  refundCreditsOnce: vi.fn(async (key: string, params: { amount: number }) => {
    if (refundKeys.has(key)) return false
    refundKeys.add(key)
    wallet.balance += params.amount
    wallet.refunds.push(key)
    return true
  }),
}))

// ── 멱등 스토어(메모리, 실제와 같은 키 모양) ───────────────────────────────────
const claims = new Set<string>()
const released: string[] = []
vi.mock('@/lib/api/idempotency', () => ({
  createIdempotencyStore: (route: string) => ({
    keyFor: (req: Request, owner: string, tag?: string) => {
      const raw = req.headers.get('x-idempotency-key')?.trim()
      return raw ? `${route}:${owner}:${raw}${tag ? `:${tag}` : ''}` : null
    },
    claim: async (k: string) => {
      if (claims.has(k)) return false
      claims.add(k)
      return true
    },
    release: async (k: string) => {
      claims.delete(k)
      released.push(k)
    },
  }),
  idemContentTag: (t: string) => `tag-${t.slice(0, 8)}`,
}))

// ── YearReport 저장소(메모리) ─────────────────────────────────────────────────
type Rec = {
  id: string
  userId: string
  year: number
  inputHash: string
  locale: string
  birthSnapshot: unknown
  content: string
  status: 'pending' | 'generating' | 'completed' | 'failed'
  chargedCredits: number
  failReason: string | null
  idempotencyKey: string | null
  createdAt: Date
  completedAt: Date | null
  refundedAt: Date | null
}
const rows: Rec[] = []
let seq = 0
vi.mock('@/lib/destiny/yearReport/store', () => ({
  hashIdempotencyKey: (k: string) => `h(${k})`,
  findCompletedForInput: async (userId: string, year: number, inputHash: string) =>
    rows.find(
      (r) =>
        r.userId === userId &&
        r.year === year &&
        r.inputHash === inputHash &&
        r.status === 'completed'
    ) ?? null,
  findInFlightForInput: async (userId: string, year: number, inputHash: string) =>
    rows.find(
      (r) =>
        r.userId === userId &&
        r.year === year &&
        r.inputHash === inputHash &&
        (r.status === 'pending' || r.status === 'generating')
    ) ?? null,
  findByIdempotencyKey: async (h: string) => rows.find((r) => r.idempotencyKey === h) ?? null,
  findStaleGenerating: async () => [],
  createPending: async (i: {
    userId: string
    year: number
    inputHash: string
    locale: string
    birthSnapshot: unknown
    idempotencyKeyHash: string
  }) => {
    if (rows.some((r) => r.idempotencyKey === i.idempotencyKeyHash)) return { duplicate: true }
    const rec: Rec = {
      id: `yr_${++seq}`,
      userId: i.userId,
      year: i.year,
      inputHash: i.inputHash,
      locale: i.locale,
      birthSnapshot: i.birthSnapshot,
      content: '',
      status: 'pending',
      chargedCredits: 0,
      failReason: null,
      idempotencyKey: i.idempotencyKeyHash,
      createdAt: new Date(),
      completedAt: null,
      refundedAt: null,
    }
    rows.push(rec)
    return { record: rec }
  },
  deletePending: async (id: string) => {
    const i = rows.findIndex((r) => r.id === id && r.status === 'pending')
    if (i >= 0) rows.splice(i, 1)
  },
  markGenerating: async (id: string, charged: number) => {
    const r = rows.find((x) => x.id === id && x.status === 'pending')
    if (!r) return false
    r.status = 'generating'
    r.chargedCredits = charged
    return true
  },
  markCompleted: async (id: string, content: string, now: Date) => {
    const r = rows.find((x) => x.id === id && x.status === 'generating')
    if (!r) return false
    r.status = 'completed'
    r.content = content
    r.completedAt = now
    return true
  },
  markFailed: async (id: string, reason: string) => {
    const r = rows.find((x) => x.id === id && (x.status === 'pending' || x.status === 'generating'))
    if (!r) return false
    r.status = 'failed'
    r.failReason = reason
    r.idempotencyKey = null
    return true
  },
  markRefunded: async (id: string, now: Date) => {
    const r = rows.find((x) => x.id === id)
    if (r) r.refundedAt = now
  },
}))

// ── 엔진 · 모델 ──────────────────────────────────────────────────────────────
const buildFacts = vi.fn(async () => ({ degraded: false, astro: {} }))
vi.mock('@/lib/destiny/yearReport/facts', () => ({
  buildYearReportFacts: (...a: unknown[]) => (buildFacts as any)(...a),
}))
vi.mock('@/lib/destiny/yearReport/format', () => ({ formatYearReportFacts: () => 'FACTS' }))
vi.mock('@/lib/llm/claude', () => ({ isClaudeAvailable: () => true }))

type SSEOpts = {
  onComplete?: (full: string, meta?: { incomplete?: boolean }) => Promise<void> | void
  onFailure?: () => Promise<void> | void
  additionalHeaders?: Record<string, string>
  feature?: string
  userPrompt?: string
}
type Behavior = 'complete' | 'empty' | 'incomplete' | 'hang' | 'throw'
const llm = { behavior: 'complete' as Behavior, calls: 0 }
const REPORT =
  '# Your 2027 Fire Goat Year\n\n## Your 2027 at a glance\n\nIn Saju the year turns at Ipchun.'
vi.mock('@/lib/llm/claudeSSE', () => ({
  streamClaudeAsSSE: vi.fn(async (o: SSEOpts) => {
    llm.calls += 1
    if (llm.behavior === 'throw') throw new Error('upstream 500')
    if (llm.behavior === 'complete') await o.onComplete?.(REPORT)
    if (llm.behavior === 'incomplete') await o.onComplete?.('# partial', { incomplete: true })
    if (llm.behavior === 'empty') {
      // 실패 콜백이 두 경로에서 겹쳐 불려도 환불은 한 번.
      await o.onFailure?.()
      await o.onFailure?.()
    }
    return new Response('data: {"content":"x","done":true}\n\n', {
      headers: { 'Content-Type': 'text/event-stream', ...(o.additionalHeaders ?? {}) },
    })
  }),
}))

import { POST } from '@/app/api/year-report/route'
import { consumeCredits } from '@/lib/credits/creditService'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'

const BIRTH = {
  birthDate: '1994-03-12',
  birthTime: '2:20 PM',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 41.8781,
  longitude: -87.6298,
  timezone: 'America/Chicago',
}

function req(body: unknown, key: string | null = 'key-1'): NextRequest {
  return new NextRequest('http://localhost/api/year-report', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { 'x-idempotency-key': key } : {}),
    },
    body: JSON.stringify(body),
  })
}
const body = (birth: Record<string, unknown> = BIRTH) => ({
  birth,
  userTimezone: 'America/New_York',
})

const savedFlag = process.env.YEAR_REPORT_2027
beforeEach(() => {
  process.env.YEAR_REPORT_2027 = 'on'
  process.env.ANTHROPIC_API_KEY = 'test'
  session.current = { user: { id: 'user-A' } }
  wallet.balance = 100
  wallet.consumes = []
  wallet.refunds = []
  refundKeys.clear()
  claims.clear()
  released.length = 0
  rows.length = 0
  llm.behavior = 'complete'
  llm.calls = 0
  vi.mocked(consumeCredits).mockClear()
  vi.mocked(streamClaudeAsSSE).mockClear()
  buildFacts.mockClear()
})
afterEach(() => {
  if (savedFlag === undefined) delete process.env.YEAR_REPORT_2027
  else process.env.YEAR_REPORT_2027 = savedFlag
})

describe('POST /api/year-report', () => {
  it('flag off → 404, no session lookup, no charge, no LLM', async () => {
    delete process.env.YEAR_REPORT_2027
    const res = await POST(req(body()))
    expect(res.status).toBe(404)
    expect(consumeCredits).not.toHaveBeenCalled()
    expect(llm.calls).toBe(0)
    process.env.YEAR_REPORT_2027 = 'off'
    expect((await POST(req(body()))).status).toBe(404)
  })

  it('signed out → 401, no charge', async () => {
    session.current = null
    const res = await POST(req(body()))
    expect(res.status).toBe(401)
    expect(consumeCredits).not.toHaveBeenCalled()
  })

  it('missing idempotency key → 400; bad body → 422 (no charge)', async () => {
    expect((await POST(req(body(), null))).status).toBe(400)
    expect((await POST(req({ birth: { birthDate: 'nope' } }))).status).toBe(422)
    expect((await POST(req({ ...body(), extra: 1 }))).status).toBe(422)
    expect(consumeCredits).not.toHaveBeenCalled()
  })

  it('success → charges exactly once (25), streams, persists the full text', async () => {
    const res = await POST(req(body()))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    const id = res.headers.get('X-Year-Report-Id')
    expect(id).toBeTruthy()
    expect(wallet.consumes).toEqual([25])
    expect(vi.mocked(consumeCredits).mock.calls[0]).toEqual([
      'user-A',
      'reading',
      25,
      { apiRoute: 'year-report', activityRef: id },
    ])
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('completed')
    expect(rec.content).toBe(REPORT.trim())
    expect(rec.chargedCredits).toBe(25)
    expect(wallet.refunds).toEqual([])
    expect(released).toEqual([]) // claim 유지 — 같은 키는 계속 이 리포트
    const opts = vi.mocked(streamClaudeAsSSE).mock.calls[0][0] as SSEOpts & {
      keepGeneratingOnDisconnect?: boolean
    }
    expect(opts.feature).toBe('year.report')
    expect(opts.keepGeneratingOnDisconnect).toBe(true)
    expect(opts.userPrompt).toContain('<year_facts>')
    // 스냅샷엔 계산에 필요한 출생 값만 — 이름·도시 이름 없음.
    expect(Object.keys(rec.birthSnapshot as object).sort()).toEqual(
      [
        'birthDate',
        'birthTime',
        'birthTz',
        'cityUnknown',
        'datesTz',
        'gender',
        'latitude',
        'longitude',
        'timeUnknown',
        'v',
      ].sort()
    )
    expect(rec.birthSnapshot).toMatchObject({ birthTime: '14:20', datesTz: 'America/New_York' })
  })

  it('retry with the same key while generating → no second charge, same report', async () => {
    llm.behavior = 'hang'
    const first = await POST(req(body()))
    const id = first.headers.get('X-Year-Report-Id')
    expect(wallet.consumes).toEqual([25])

    const again = await POST(req(body()))
    expect(again.status).toBe(200)
    const j = await again.json()
    expect(j).toMatchObject({ reportId: id, status: 'generating', charged: false })
    expect(wallet.consumes).toEqual([25])
    expect(llm.calls).toBe(1)
  })

  it('retry with the same key after the 6h claim expired → still no second charge', async () => {
    llm.behavior = 'hang'
    const first = await POST(req(body()))
    const id = first.headers.get('X-Year-Report-Id')
    claims.clear() // claim TTL 만료(스윕) 흉내
    const again = await POST(req(body()))
    const j = await again.json()
    expect(j).toMatchObject({ reportId: id, charged: false, replay: true })
    expect(wallet.consumes).toEqual([25])
    expect(llm.calls).toBe(1)
  })

  it('retry with the same key after success → the same completed report, no charge', async () => {
    const first = await POST(req(body()))
    const id = first.headers.get('X-Year-Report-Id')
    const again = await POST(req(body()))
    expect(await again.json()).toMatchObject({ reportId: id, status: 'completed', charged: false })
    expect(wallet.consumes).toEqual([25])
    expect(llm.calls).toBe(1)
  })

  it('same birth input, new key, already completed → returned without charging', async () => {
    const first = await POST(req(body(), 'key-1'))
    const id = first.headers.get('X-Year-Report-Id')
    // 표기만 다른 같은 입력(24시간 표기 · 좌표 끝자리) — 같은 inputHash.
    const same = { ...BIRTH, birthTime: '14:20', latitude: 41.87811 }
    const res = await POST(req(body(same), 'key-2'))
    expect(await res.json()).toMatchObject({ reportId: id, status: 'completed', charged: false })
    expect(wallet.consumes).toEqual([25])
    expect(llm.calls).toBe(1)
  })

  it('a different birth input is a different report (charged again)', async () => {
    await POST(req(body(), 'key-1'))
    const other = { ...BIRTH, birthDate: '1990-01-01' }
    const res = await POST(req(body(other), 'key-2'))
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    expect(wallet.consumes).toEqual([25, 25])
  })

  it('generation failure → refund exactly once, claim released, attempt failed', async () => {
    llm.behavior = 'empty'
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    expect(wallet.consumes).toEqual([25])
    expect(wallet.refunds).toEqual([`year-report:${id}`])
    expect(wallet.balance).toBe(100)
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('failed')
    expect(rec.idempotencyKey).toBeNull()
    expect(rec.refundedAt).toBeInstanceOf(Date)
    expect(released.length).toBeGreaterThanOrEqual(1)
    expect(claims.size).toBe(0)

    // 같은 키로 다시 → 새 시도(새 행)로 정상 과금, 이전 환불은 그대로 1회.
    llm.behavior = 'complete'
    const retry = await POST(req(body()))
    const id2 = retry.headers.get('X-Year-Report-Id')
    expect(id2).toBeTruthy()
    expect(id2).not.toBe(id)
    expect(wallet.consumes).toEqual([25, 25])
    expect(wallet.refunds).toEqual([`year-report:${id}`])
    expect(rows.find((r) => r.id === id2)!.status).toBe('completed')
  })

  it('cut-off (incomplete) report → refunded, not saved as completed', async () => {
    llm.behavior = 'incomplete'
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    expect(wallet.refunds).toEqual([`year-report:${id}`])
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('failed')
    expect(rec.content).toBe('')
  })

  it('upstream throws before streaming → refund once, 500, claim released', async () => {
    llm.behavior = 'throw'
    const res = await POST(req(body()))
    expect(res.status).toBe(500)
    expect(wallet.consumes).toEqual([25])
    expect(wallet.refunds).toHaveLength(1)
    expect(wallet.balance).toBe(100)
    expect(claims.size).toBe(0)
    expect(rows[0].status).toBe('failed')
  })

  it('not enough credits → 402, nothing charged, no row, claim released', async () => {
    wallet.balance = 24
    const res = await POST(req(body()))
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ error: 'insufficient_credits', required: 25 })
    expect(consumeCredits).not.toHaveBeenCalled()
    expect(rows).toHaveLength(0)
    expect(claims.size).toBe(0)
    expect(llm.calls).toBe(0)
  })

  it('engine failure → no charge, claim released', async () => {
    buildFacts.mockRejectedValueOnce(new Error('ephemeris down'))
    const res = await POST(req(body()))
    expect(res.status).toBe(500)
    expect(consumeCredits).not.toHaveBeenCalled()
    expect(wallet.refunds).toEqual([])
    expect(claims.size).toBe(0)
  })
})
