/**
 * POST /api/year-report — 돈 경로 계약.
 *
 *  - 플래그 꺼짐 → 404(세션·차감 0)
 *  - 성공 → 정확히 1회 차감, 전문 저장, claim 유지
 *  - 같은 키 재시도 → 두 번째 차감 없음, 같은 리포트
 *  - 생성 실패 → 환불 1회 + claim 해제 + 행 failed(키 해제) → 같은 키 재시도는 새 시도로 정상 과금
 *  - 같은 입력의 완성 리포트가 있으면 → 과금 없이 그 리포트
 *  - 잔액 부족 → 402, 행·claim 남기지 않음
 *  - 입력 잠금: 다른 키(다른 탭)로 같은 입력을 동시에 사도 차감 1회
 *  - 환불 잠금(refundedAt): markFailed 기록 실패 → 지금 환불 안 함 → 정리가 1회 환불, 24h 마커가
 *    지워진 뒤 다시 정리가 돌아도 두 번째 환불 없음 · 환불이 던지면 잠금을 풀고 정리가 다시 환불
 *  - 사실 검사: 걸리면 한 번 다시 쓰고, 그래도 걸리면 환불
 *  - v2 JSON: 맞으면 {v:2, cross, text} 봉투로 저장 · 모양이 어긋나면(장 순서 등) 한 번 다시 쓰기 ·
 *    JSON 이 깨졌으면 안전 대체로 원문 저장(환불·재작성 없음, 차감 1회)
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
const refundFault = { throwOnce: false }
vi.mock('@/lib/credits/refundOnce', () => ({
  refundCreditsOnce: vi.fn(async (key: string, params: { amount: number }) => {
    if (refundFault.throwOnce) {
      refundFault.throwOnce = false
      throw new Error('ledger down')
    }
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
const storeFault = { markFailedThrowsOnce: false }
const ACTIVE = new Set(['pending', 'generating', 'completed'])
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
  findStaleGenerating: async (olderThan: Date, opts: { userId?: string } = {}) =>
    rows.filter(
      (r) =>
        (r.status === 'pending' || r.status === 'generating') &&
        r.createdAt < olderThan &&
        (!opts.userId || r.userId === opts.userId)
    ),
  findUnrefundedFailed: async (olderThan: Date, opts: { userId?: string } = {}) =>
    rows.filter(
      (r) =>
        r.status === 'failed' &&
        r.refundedAt === null &&
        r.chargedCredits > 0 &&
        r.createdAt < olderThan &&
        (!opts.userId || r.userId === opts.userId)
    ),
  createPending: async (i: {
    userId: string
    year: number
    inputHash: string
    locale: string
    birthSnapshot: unknown
    idempotencyKeyHash: string
  }) => {
    if (rows.some((r) => r.idempotencyKey === i.idempotencyKeyHash)) return { duplicate: true }
    // 입력 잠금(부분 unique) — 같은 입력의 살아 있는 행이 있으면 P2002.
    if (
      rows.some(
        (r) =>
          r.userId === i.userId &&
          r.year === i.year &&
          r.inputHash === i.inputHash &&
          ACTIVE.has(r.status)
      )
    )
      return { duplicate: true }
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
  markFailed: async (id: string, reason: string, refundLockAt?: Date) => {
    if (storeFault.markFailedThrowsOnce) {
      storeFault.markFailedThrowsOnce = false
      throw new Error('db blip')
    }
    const r = rows.find((x) => x.id === id && (x.status === 'pending' || x.status === 'generating'))
    if (!r) return false
    r.status = 'failed'
    r.failReason = reason
    r.idempotencyKey = null
    if (refundLockAt) r.refundedAt = refundLockAt
    return true
  },
  claimRefundRetry: async (id: string, now: Date) => {
    const r = rows.find(
      (x) => x.id === id && x.status === 'failed' && x.refundedAt === null && x.chargedCredits > 0
    )
    if (!r) return false
    r.refundedAt = now
    return true
  },
  releaseRefundLock: async (id: string, lockedAt: Date) => {
    const r = rows.find((x) => x.id === id && x.status === 'failed' && x.refundedAt === lockedAt)
    if (r) r.refundedAt = null
  },
}))

// ── 엔진 · 모델 ──────────────────────────────────────────────────────────────
const FACTS = { degraded: false, astro: {}, year: { stem: '丁', branch: '未' } }
const buildFacts = vi.fn(async () => FACTS)
vi.mock('@/lib/destiny/yearReport/facts', () => ({
  buildYearReportFacts: (...a: unknown[]) => (buildFacts as any)(...a),
}))
vi.mock('@/lib/destiny/yearReport/format', () => ({ formatYearReportFacts: () => 'FACTS' }))
// 두 시계 한 줄 — 가짜(규칙 자체는 yearReport.crossTimeline 테스트가 핀). 봄에 수렴 cv1, 후보 6개.
const CROSS = {
  version: 1,
  targetYear: 2027,
  seasons: [
    { key: 'threshold', from: '2027-01-01', to: '2027-02-02', meetingIds: [] },
    { key: 'spring', from: '2027-02-03', to: '2027-05-04', meetingIds: ['cv1'] },
    { key: 'summer', from: '2027-05-05', to: '2027-08-06', meetingIds: [] },
    { key: 'autumn', from: '2027-08-07', to: '2027-11-06', meetingIds: [] },
    { key: 'winter', from: '2027-11-07', to: '2028-02-03', meetingIds: [] },
  ],
  meetings: {
    convergences: [{ id: 'cv1', season: 'spring', area: 'you', sameTexture: true }],
    divergences: [],
  },
  keyDates: ['02-03', '02-06', '02-13', '04-26', '07-24', '08-19'].map((d, i) => ({
    id: `kd0${i + 1}`,
    date: `2027-${d}`,
  })),
}
const buildCross = vi.fn(() => CROSS)
vi.mock('@/lib/destiny/yearReport/crossTimeline', () => ({
  buildCrossTimeline: (...a: unknown[]) => (buildCross as any)(...a),
}))
/** 모델이 쓰는 v2 JSON(검사를 통과하는 모양). over 로 한 필드를 바꾼다. */
function reportJson(over: Record<string, unknown> = {}): string {
  const chapter = (season: string, meetRef: string) => ({
    season,
    title: `The ${season} doorway`,
    saju: `Your saju months in ${season} lean on you.`,
    sky: `The sky in ${season} adds one contact.`,
    meet: `In ${season} the two clocks meet on one area.`,
    meetRef,
    try: 'Name one small thing to finish.',
  })
  return JSON.stringify({
    title: 'Steady Hands, Open Door',
    oneLine: 'A year where your own pace sets the tone.',
    signature: 'Your chart leans on fire while the sky leans on water.',
    threshold: 'The saju year turns at Ipchun, the Start of Spring.',
    yearFrame: { saju: 'The year pillar.', sky: 'The profection.', meet: 'Both weigh You.' },
    chapters: [
      chapter('spring', 'cv1'),
      chapter('summer', 'none'),
      chapter('autumn', 'none'),
      chapter('winter', 'none'),
    ],
    keyDates: ['kd01', 'kd02', 'kd03', 'kd04', 'kd05', 'kd06'].map((ref) => ({
      ref,
      title: 'A date to mark',
      note: 'Why it matters for you.',
    })),
    areas: { you: 'You.', people: 'People.', work: 'Work.', home: 'Home.', making: 'Making.' },
    closing: 'A pattern to reflect on, in your own time.',
    shareLine: 'Two clocks, one sun, and a year that is mine.',
    ...over,
  })
}
const FIXED_JSON = reportJson({ title: 'Fixed Hands, Open Door' })
const retryLlm = vi.fn(async () => ({ text: FIXED_JSON, stopReason: 'end_turn' }))
vi.mock('@/lib/llm/claude', () => ({
  isClaudeAvailable: () => true,
  callClaude: (...a: unknown[]) => (retryLlm as any)(...a),
}))
// 사실(날짜·시각·문자) 검사 — 가짜(규칙 자체는 yearReport.validate.test 가 핀). 글에 BADDATE 가
// 있으면 사실 밖 날짜로 본다. JSON 의 모양·id 검사는 진짜 reportSchema 가 한다.
vi.mock('@/lib/destiny/yearReport/validate', () => ({
  validateYearReport: vi.fn((text: string) =>
    text.includes('BADDATE')
      ? { ok: false, problems: [{ kind: 'date', detail: 'Mar 13' }], warnings: [] }
      : { ok: true, problems: [], warnings: [] }
  ),
  summarizeYearReportCheck: () => ({}),
}))

type SSEOpts = {
  onComplete?: (full: string, meta?: { incomplete?: boolean }) => Promise<void> | void
  onFailure?: () => Promise<void> | void
  additionalHeaders?: Record<string, string>
  feature?: string
  userPrompt?: string
}
type Behavior = 'complete' | 'empty' | 'incomplete' | 'hang' | 'throw'
const REPORT = reportJson()
const llm = { behavior: 'complete' as Behavior, calls: 0, text: REPORT }
vi.mock('@/lib/llm/claudeSSE', () => ({
  streamClaudeAsSSE: vi.fn(async (o: SSEOpts) => {
    llm.calls += 1
    if (llm.behavior === 'throw') throw new Error('upstream 500')
    if (llm.behavior === 'complete') await o.onComplete?.(llm.text)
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
import { YEAR_REPORT_PRICE_CREDITS as PRICE } from '@/lib/destiny/yearReport/config'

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
  // 가격이 바뀌어도(오너 승인 전 권장가) 세 번 살 수 있는 잔액.
  wallet.balance = PRICE * 4
  wallet.consumes = []
  wallet.refunds = []
  refundKeys.clear()
  claims.clear()
  released.length = 0
  rows.length = 0
  seq = 0
  llm.behavior = 'complete'
  llm.calls = 0
  llm.text = REPORT
  refundFault.throwOnce = false
  storeFault.markFailedThrowsOnce = false
  retryLlm.mockClear()
  retryLlm.mockImplementation(async () => ({ text: FIXED_JSON, stopReason: 'end_turn' }))
  buildCross.mockClear()
  buildFacts.mockImplementation(async () => FACTS)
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

  it('success → charges exactly once (the price), streams, persists the full text', async () => {
    const res = await POST(req(body()))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    const id = res.headers.get('X-Year-Report-Id')
    expect(id).toBeTruthy()
    expect(wallet.consumes).toEqual([PRICE])
    expect(vi.mocked(consumeCredits).mock.calls[0]).toEqual([
      'user-A',
      'reading',
      PRICE,
      { apiRoute: 'year-report', activityRef: id },
    ])
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('completed')
    // v2 봉투: 엔진의 두 시계 한 줄 + 모델 JSON
    const env = JSON.parse(rec.content)
    expect(env.v).toBe(2)
    expect(env.cross).toEqual(CROSS)
    expect(env.text.title).toBe('Steady Hands, Open Door')
    expect(env.text.chapters.map((c: { season: string }) => c.season)).toEqual([
      'spring',
      'summer',
      'autumn',
      'winter',
    ])
    expect(buildCross).toHaveBeenCalledTimes(1)
    expect(retryLlm).not.toHaveBeenCalled()
    expect(rec.chargedCredits).toBe(PRICE)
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
    expect(wallet.consumes).toEqual([PRICE])

    const again = await POST(req(body()))
    expect(again.status).toBe(200)
    const j = await again.json()
    expect(j).toMatchObject({ reportId: id, status: 'generating', charged: false })
    expect(wallet.consumes).toEqual([PRICE])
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
    expect(wallet.consumes).toEqual([PRICE])
    expect(llm.calls).toBe(1)
  })

  it('retry with the same key after success → the same completed report, no charge', async () => {
    const first = await POST(req(body()))
    const id = first.headers.get('X-Year-Report-Id')
    const again = await POST(req(body()))
    expect(await again.json()).toMatchObject({ reportId: id, status: 'completed', charged: false })
    expect(wallet.consumes).toEqual([PRICE])
    expect(llm.calls).toBe(1)
  })

  it('same birth input, new key, already completed → returned without charging', async () => {
    const first = await POST(req(body(), 'key-1'))
    const id = first.headers.get('X-Year-Report-Id')
    // 표기만 다른 같은 입력(24시간 표기 · 좌표 끝자리) — 같은 inputHash.
    const same = { ...BIRTH, birthTime: '14:20', latitude: 41.87811 }
    const res = await POST(req(body(same), 'key-2'))
    expect(await res.json()).toMatchObject({ reportId: id, status: 'completed', charged: false })
    expect(wallet.consumes).toEqual([PRICE])
    expect(llm.calls).toBe(1)
  })

  it('a different birth input is a different report (charged again)', async () => {
    await POST(req(body(), 'key-1'))
    const other = { ...BIRTH, birthDate: '1990-01-01' }
    const res = await POST(req(body(other), 'key-2'))
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    expect(wallet.consumes).toEqual([PRICE, PRICE])
  })

  it('generation failure → refund exactly once, claim released, attempt failed', async () => {
    llm.behavior = 'empty'
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([`year-report:${id}`])
    expect(wallet.balance).toBe(PRICE * 4)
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
    expect(wallet.consumes).toEqual([PRICE, PRICE])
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
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toHaveLength(1)
    expect(wallet.balance).toBe(PRICE * 4)
    expect(claims.size).toBe(0)
    expect(rows[0].status).toBe('failed')
  })

  it('not enough credits → 402, nothing charged, no row, claim released', async () => {
    wallet.balance = PRICE - 1
    const res = await POST(req(body()))
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ error: 'insufficient_credits', required: PRICE })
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

  // ── 입력 잠금 ─────────────────────────────────────────────────────────────
  it('two tabs (different keys, same birth) pressed together → charged once, both get the same report', async () => {
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    let n = 0
    buildFacts.mockImplementation(async () => {
      n += 1
      if (n <= 2) await gate // 두 요청 모두 사전 검사를 통과한 뒤 겹친다
      return FACTS
    })
    const p1 = POST(req(body(), 'tab-1'))
    const p2 = POST(req(body(), 'tab-2'))
    await new Promise((r) => setTimeout(r, 20))
    open()
    const [r1, r2] = await Promise.all([p1, p2])
    expect(wallet.consumes).toEqual([PRICE])
    expect(rows).toHaveLength(1)
    const streamed = [r1, r2].find((r) => r.headers.get('content-type')?.includes('event-stream'))!
    const other = [r1, r2].find((r) => r !== streamed)!
    const id = streamed.headers.get('X-Year-Report-Id')
    expect(await other.json()).toMatchObject({ reportId: id, charged: false })
    expect(llm.calls).toBe(1)
    // 진 쪽 claim 은 풀렸다(그 탭의 키로 다시 눌러도 막히지 않는다).
    expect(released.some((k) => k.includes('tab-'))).toBe(true)
  })

  it('same key, claim still held but its row was settled → in-flight for the input if any, else 409', async () => {
    llm.behavior = 'hang'
    await POST(req(body(), 'k-stale'))
    rows[0].createdAt = new Date(Date.now() - 60 * 60 * 1000) // 함수가 죽고 1시간
    // 다른 키가 와서 정리(실패 + 환불)하고 새로 산다.
    const r2 = await POST(req(body(), 'k-other'))
    expect(r2.headers.get('content-type')).toContain('text/event-stream')
    expect(rows[0]).toMatchObject({ status: 'failed', idempotencyKey: null })
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
    // 같은 탭(k-stale, claim 6h 유지)으로 다시 → 그 키의 행은 없지만 같은 입력의 진행 중 리포트로.
    const r3 = await POST(req(body(), 'k-stale'))
    expect(await r3.json()).toMatchObject({ reportId: 'yr_2', charged: false })
    expect(wallet.consumes).toEqual([PRICE, PRICE])
    // 진행 중인 것도 없으면 409(클라는 키를 버리고 새 키로 다시 누른다).
    rows[1].status = 'failed'
    rows[1].idempotencyKey = null
    const r4 = await POST(req(body(), 'k-stale'))
    expect(r4.status).toBe(409)
    expect(wallet.consumes).toEqual([PRICE, PRICE])
  })

  // ── 환불 잠금 ─────────────────────────────────────────────────────────────
  it('markFailed write fails → no refund yet; the settler refunds once; after the 24h marker sweep no second refund', async () => {
    llm.behavior = 'throw'
    storeFault.markFailedThrowsOnce = true
    await POST(req(body(), 'k-a'))
    expect(rows[0].status).toBe('generating') // 전이를 못 적었다 — 정리에 맡긴다
    expect(wallet.refunds).toEqual([])
    // 15분 뒤 같은 사용자의 다른 요청이 정리한다.
    rows[0].createdAt = new Date(Date.now() - 20 * 60 * 1000)
    llm.behavior = 'complete'
    const other = { ...BIRTH, birthDate: '1990-01-01' }
    await POST(req(body(other), 'k-b'))
    expect(rows[0]).toMatchObject({ status: 'failed' })
    expect(rows[0].refundedAt).toBeInstanceOf(Date)
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
    // 24h 뒤 refundCreditsOnce 마커가 지워지고 정리가 다시 돈다 → 행의 refundedAt 이 막는다.
    refundKeys.clear()
    rows[0].createdAt = new Date(Date.now() - 25 * 60 * 60 * 1000)
    await POST(req(body({ ...BIRTH, birthDate: '1985-05-05' }), 'k-c'))
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
    expect(wallet.consumes).toEqual([PRICE, PRICE, PRICE])
    expect(wallet.balance).toBe(PRICE * 4 - PRICE - PRICE - PRICE + PRICE)
  })

  it('refund throws → lock released, attempt failed; the settler retries the refund exactly once', async () => {
    llm.behavior = 'empty'
    refundFault.throwOnce = true
    const res = await POST(req(body(), 'k-r'))
    const id = res.headers.get('X-Year-Report-Id')!
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('failed')
    expect(rec.refundedAt).toBeNull()
    expect(wallet.refunds).toEqual([])
    rec.createdAt = new Date(Date.now() - 20 * 60 * 1000)
    llm.behavior = 'complete'
    await POST(req(body({ ...BIRTH, birthDate: '1990-01-01' }), 'k-s'))
    expect(wallet.refunds).toEqual([`year-report:${id}`])
    expect(rec.refundedAt).toBeInstanceOf(Date)
    // 또 돌아도 그대로.
    refundKeys.clear()
    await POST(req(body({ ...BIRTH, birthDate: '1985-05-05' }), 'k-t'))
    expect(wallet.refunds).toEqual([`year-report:${id}`])
  })

  // ── 사실 검사 ─────────────────────────────────────────────────────────────
  it('draft fails the facts check → rewritten once and the rewrite is saved (one charge, no refund)', async () => {
    llm.text = reportJson({ closing: 'See you on BADDATE.' })
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    expect(retryLlm).toHaveBeenCalledTimes(1)
    const opts = (retryLlm.mock.calls[0] as unknown[])[0] as {
      feature: string
      priorTurns: Array<{ role: string; content: string }>
    }
    expect(opts.feature).toBe('year.report')
    expect(opts.priorTurns.map((t) => t.role)).toEqual(['user', 'assistant'])
    expect(opts.priorTurns[1].content).toBe(llm.text)
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('completed')
    expect(JSON.parse(rec.content).text.title).toBe('Fixed Hands, Open Door')
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('rewrite still fails the check → attempt failed and refunded once', async () => {
    llm.text = reportJson({ closing: 'See you on BADDATE.' })
    retryLlm.mockImplementation(async () => ({
      text: reportJson({ closing: 'Still BADDATE.' }),
      stopReason: 'end_turn',
    }))
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('failed')
    expect(rec.failReason).toBe('facts_check_failed')
    expect(rec.content).toBe('')
    expect(wallet.refunds).toEqual([`year-report:${id}`])
    expect(wallet.balance).toBe(PRICE * 4)
  })

  // ── v2 JSON 모양 · 안전 대체 ─────────────────────────────────────────────────
  it('JSON in the wrong shape for the timeline (chapter order, unknown ids) → rewritten once', async () => {
    const parsed = JSON.parse(reportJson())
    llm.text = JSON.stringify({
      ...parsed,
      chapters: [parsed.chapters[1], parsed.chapters[0], parsed.chapters[2], parsed.chapters[3]],
      keyDates: [{ ref: 'kd99', title: 'Made up', note: 'Not a candidate.' }, ...parsed.keyDates],
    })
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    expect(retryLlm).toHaveBeenCalledTimes(1)
    const opts = (retryLlm.mock.calls[0] as unknown[])[0] as { userPrompt: string }
    expect(opts.userPrompt).toMatch(/spring, summer, autumn, winter/)
    expect(opts.userPrompt).toContain('unknown:kd99')
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('completed')
    expect(JSON.parse(rec.content).v).toBe(2)
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('model output is not valid JSON → safe fallback: the raw text is stored (no rewrite, no refund)', async () => {
    llm.text = '# A year of steady hands\n\nThe saju year turns at Ipchun, and the sky agrees.'
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('completed')
    expect(rec.content).toBe(llm.text)
    expect(retryLlm).not.toHaveBeenCalled()
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('truncated JSON is stored raw too (still one charge, no refund)', async () => {
    llm.text = reportJson().slice(0, 300)
    const res = await POST(req(body()))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(rec.status).toBe('completed')
    expect(rec.content).toBe(llm.text.trim())
    expect(wallet.refunds).toEqual([])
  })

  it('raw fallback still blocks dates that are not in the facts → rewritten once', async () => {
    llm.text = '# A year\n\nSomething happens on BADDATE.'
    const res = await POST(req(body()))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(retryLlm).toHaveBeenCalledTimes(1)
    expect(rec.status).toBe('completed')
    expect(JSON.parse(rec.content).text.title).toBe('Fixed Hands, Open Door')
    expect(wallet.refunds).toEqual([])
  })
})
