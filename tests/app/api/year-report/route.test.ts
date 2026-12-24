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
 *  - v3 글 검사(진짜 validate · 진짜 엔진 달력, 고정 A): 맞으면 {v:3, schemaVersion, cross, calendar,
 *    text, fallbacks} 봉투로 저장 · 걸린 필드가 몇 개면 그 필드만 템플릿 · 많거나 JSON 이 아니면 한 번
 *    다시 쓰기 → 다시 쓴 초안은 언제나 저장(걸린 필드는 템플릿, 또 JSON 이 아니면 글 전체가 템플릿) ·
 *    다시 쓰기 호출이 실패하면(오류 · 잘림) 실패 + 환불 1회. 어느 경우든 차감은 1회.
 *
 * 저장소(YearReport)·멱등 스토어·크레딧은 메모리 가짜로 — 실제 라우트 + 실제 withApiMiddleware 를 탄다.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NextRequest } from 'next/server'

// ── 세션 · rate limit ────────────────────────────────────────────────────────
const session = { current: { user: { id: 'user-A' } } as { user: { id: string } } | null }
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => session.current) }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true, headers: new Headers() })),
}))

// ── 크레딧(차감·환불) ────────────────────────────────────────────────────────
const wallet = { balance: 100, consumes: [] as number[], refunds: [] as string[] }
/** 원장 CONSUME 감사행(activityRef → 차감액) — findChargedCredits 가짜가 읽는다. */
const ledger = new Map<string, number>()
/**
 * 차감 응답 실패: 'afterCommit' = 차감·감사행은 남고 던진다, 'beforeCommit' = 아무것도 안 남기고 던진다,
 * 'lateCommit' = 던진 뒤에 차감·감사행이 닿는다(COMMIT 이 아직 가는 중에 연결이 끊긴 경우 — lateCommits).
 */
const chargeFault = {
  mode: null as null | 'afterCommit' | 'beforeCommit' | 'lateCommit',
  ledgerThrows: false,
}
const lateCommits: Array<() => void> = []
vi.mock('@/lib/credits/creditService', () => ({
  canUseCredits: vi.fn(async (_u: string, _t: string, amount: number) =>
    wallet.balance >= amount
      ? { allowed: true, remaining: wallet.balance - amount }
      : { allowed: false, reason: 'no_credits', remaining: wallet.balance }
  ),
  consumeCredits: vi.fn(
    async (_u: string, _t: string, amount: number, act?: { activityRef?: string }) => {
      if (chargeFault.mode === 'beforeCommit') throw new Error('connection reset')
      if (chargeFault.mode === 'lateCommit') {
        lateCommits.push(() => {
          wallet.balance -= amount
          wallet.consumes.push(amount)
          if (act?.activityRef)
            ledger.set(act.activityRef, (ledger.get(act.activityRef) ?? 0) + amount)
        })
        throw new Error('socket closed during COMMIT')
      }
      if (wallet.balance < amount) return { success: false, error: 'no' }
      wallet.balance -= amount
      wallet.consumes.push(amount)
      if (act?.activityRef) ledger.set(act.activityRef, (ledger.get(act.activityRef) ?? 0) + amount)
      if (chargeFault.mode === 'afterCommit') throw new Error('commit ack lost')
      return { success: true, chargedAs: 'reading' }
    }
  ),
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
const storeFault = {
  markFailedThrowsOnce: false,
  markFailedThrows: false,
  markGenerating: 'ok' as 'ok' | 'throw' | 'false',
}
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
    if (storeFault.markGenerating === 'throw') throw new Error('db blip')
    if (storeFault.markGenerating === 'false') return false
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
  markFailed: async (id: string, reason: string, refundLockAt?: Date, chargedCredits?: number) => {
    if (storeFault.markFailedThrows) throw new Error('db down')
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
    if (chargedCredits && chargedCredits > 0) r.chargedCredits = chargedCredits
    return true
  },
  findChargedCredits: async (_userId: string, id: string) => {
    if (chargeFault.ledgerThrows) throw new Error('ledger read failed')
    return ledger.get(id) ?? 0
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
// 사실 수집·두 시계 한 줄은 고정 A(합성 인물)로 가짜 — 엔진 달력(calendarModel) · 글쓴이 브리프 ·
// 글 검사(validate) · 판정(reportSchema)은 진짜다(규칙 자체는 yearReport.* 테스트가 핀).
const FIX = join(process.cwd(), 'tests/fixtures/yearReport')
const FX = JSON.parse(readFileSync(join(FIX, 'A.json'), 'utf-8')) as {
  facts: Record<string, unknown>
  cross: { datesTz: string; [k: string]: unknown }
}
const FACTS = { degraded: false, astro: {}, ...FX.facts }
const buildFacts = vi.fn(async () => FACTS)
vi.mock('@/lib/destiny/yearReport/facts', () => ({
  buildYearReportFacts: (...a: unknown[]) => (buildFacts as any)(...a),
}))
vi.mock('@/lib/destiny/yearReport/format', () => ({ formatYearReportFacts: () => 'FACTS' }))
const CROSS = FX.cross
const buildCross = vi.fn(() => CROSS)
vi.mock('@/lib/destiny/yearReport/crossTimeline', () => ({
  buildCrossTimeline: (...a: unknown[]) => (buildCross as any)(...a),
}))
/** 글쓴이 v3 JSON — A 를 손으로 쓴 것(검사 통과). edit 로 몇 필드를 바꾼다. */
const A_WRITER = JSON.parse(readFileSync(join(FIX, 'A.writer.en.json'), 'utf-8')) as {
  stretches: Array<Record<string, string>>
  [k: string]: unknown
}
function writerJson(edit: (w: typeof A_WRITER) => void = () => {}): string {
  const w = JSON.parse(JSON.stringify(A_WRITER)) as typeof A_WRITER
  edit(w)
  return JSON.stringify(w)
}
/** 걸린 필드 4개(쉬운 말 위반) — 템플릿으로 메우지 않고 한 번 다시 쓰게 한다. */
const MANY_BAD = writerJson((w) => {
  for (const st of w.stretches.slice(0, 4))
    st.line = 'Your day master meets transiting Saturn here.'
})
const FIXED_CLOSING = 'Make it, show it, then tighten it, at your own pace.'
const FIXED_JSON = writerJson((w) => {
  w.closing = FIXED_CLOSING
})
const retryLlm = vi.fn(async () => ({ text: FIXED_JSON, stopReason: 'end_turn' }))
vi.mock('@/lib/llm/claude', () => ({
  isClaudeAvailable: () => true,
  callClaude: (...a: unknown[]) => (retryLlm as any)(...a),
}))

type SSEOpts = {
  onComplete?: (full: string, meta?: { incomplete?: boolean }) => Promise<void> | void
  onFailure?: () => Promise<void> | void
  additionalHeaders?: Record<string, string>
  feature?: string
  userPrompt?: string
}
type Behavior = 'complete' | 'empty' | 'incomplete' | 'hang' | 'throw'
const REPORT = writerJson()
const llm = { behavior: 'complete' as Behavior, calls: 0, text: REPORT, advanceMs: 0 }
vi.mock('@/lib/llm/claudeSSE', () => ({
  streamClaudeAsSSE: vi.fn(async (o: SSEOpts) => {
    llm.calls += 1
    // 첫 스트림이 오래 걸린 경우(가짜 시계를 쓰는 테스트만).
    if (llm.advanceMs) vi.setSystemTime(Date.now() + llm.advanceMs)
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
import { settleStaleYearReports } from '@/lib/destiny/yearReport/service'

// What /2027 sells while TWO_REPORTS is off, whatever the shell says.
delete process.env.TWO_REPORTS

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
  // 가격이 바뀌어도 세 번 살 수 있는 잔액.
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
  llm.advanceMs = 0
  refundFault.throwOnce = false
  storeFault.markFailedThrowsOnce = false
  storeFault.markFailedThrows = false
  storeFault.markGenerating = 'ok'
  ledger.clear()
  chargeFault.mode = null
  chargeFault.ledgerThrows = false
  lateCommits.length = 0
  vi.useRealTimers()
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
  it('flag off (kill switch) → 404, no session lookup, no charge, no LLM', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    const res = await POST(req(body()))
    expect(res.status).toBe(404)
    expect(consumeCredits).not.toHaveBeenCalled()
    expect(llm.calls).toBe(0)
    process.env.YEAR_REPORT_2027 = 'false'
    expect((await POST(req(body()))).status).toBe(404)
    expect(consumeCredits).not.toHaveBeenCalled()
  })

  it('flag unset → on by default (sales open)', async () => {
    delete process.env.YEAR_REPORT_2027
    const res = await POST(req(body()))
    expect(res.status).toBe(200)
    expect(wallet.consumes).toEqual([PRICE])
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
    // v3 봉투: 엔진의 두 시계 한 줄 + 엔진 달력 + ref 마다 붙은 글(검사 통과 — 템플릿 0)
    const env = JSON.parse(rec.content)
    expect(env).toMatchObject({
      v: 3,
      schemaVersion: 'year-calendar-v3',
      lang: 'en',
      fallbacks: [],
    })
    expect(env.cross).toEqual(CROSS)
    expect(env.calendar.stretches.map((x: { ref: string }) => x.ref)).toEqual([
      'cv1',
      'cv2',
      'cv3',
      'cv4',
      'cv5',
    ])
    expect(
      env.calendar.days
        .filter((d: { top3: boolean }) => d.top3)
        .map((d: { date: string }) => d.date)
    ).toEqual(['2027-02-13', '2027-07-24', '2027-08-19'])
    expect(env.text).toEqual(JSON.parse(REPORT))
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
    expect(opts.userPrompt).toContain('<calendar>')
    expect(opts.userPrompt).toContain('- cv3 |')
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

  // ── v3 글 검사 · 템플릿 · 다시 쓰기 ────────────────────────────────────────────
  it('a few fields fail the check → only those fields become templates, no rewrite (one charge)', async () => {
    llm.text = writerJson((w) => {
      w.closing = 'See you on Mar 13.' // 이 ref 의 엔진 날짜가 아니다
    })
    const res = await POST(req(body()))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(retryLlm).not.toHaveBeenCalled()
    expect(rec.status).toBe('completed')
    const env = JSON.parse(rec.content)
    expect(env.fallbacks).toEqual(['closing'])
    expect(env.text.closing).not.toContain('Mar 13')
    expect(env.text.headline).toBe(A_WRITER.headline)
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('many fields fail → rewritten once (paths and kinds only) and the rewrite is saved', async () => {
    llm.text = MANY_BAD
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    expect(retryLlm).toHaveBeenCalledTimes(1)
    const opts = (retryLlm.mock.calls[0] as unknown[])[0] as {
      feature: string
      userPrompt: string
      priorTurns: Array<{ role: string; content: string }>
    }
    expect(opts.feature).toBe('year.report')
    expect(opts.priorTurns.map((t) => t.role)).toEqual(['user', 'assistant'])
    expect(opts.priorTurns[1].content).toBe(MANY_BAD)
    expect(opts.userPrompt).toContain('stretches.cv1.line: jargon')
    expect(opts.userPrompt).not.toContain('Saturn') // 걸린 글을 되풀이하지 않는다
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('completed')
    const env = JSON.parse(rec.content)
    expect(env.text.closing).toBe(FIXED_CLOSING)
    expect(env.fallbacks).toEqual([])
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('the rewrite still fails → saved anyway with those fields as templates (no refund)', async () => {
    llm.text = MANY_BAD
    retryLlm.mockImplementation(async () => ({ text: MANY_BAD, stopReason: 'end_turn' }))
    const res = await POST(req(body()))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(retryLlm).toHaveBeenCalledTimes(1)
    expect(rec.status).toBe('completed')
    const env = JSON.parse(rec.content)
    expect(env.fallbacks).toEqual([
      'stretches.cv1.line',
      'stretches.cv2.line',
      'stretches.cv3.line',
      'stretches.cv4.line',
    ])
    expect(JSON.stringify(env.text)).not.toContain('day master')
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('the rewrite call fails (error or cut off) → attempt failed and refunded once', async () => {
    llm.text = MANY_BAD
    retryLlm.mockImplementation(async () => {
      throw new Error('upstream 529')
    })
    const res = await POST(req(body()))
    const id = res.headers.get('X-Year-Report-Id')!
    const rec = rows.find((r) => r.id === id)!
    expect(rec.status).toBe('failed')
    expect(rec.failReason).toBe('facts_check_failed')
    expect(rec.content).toBe('')
    expect(wallet.refunds).toEqual([`year-report:${id}`])
    expect(wallet.balance).toBe(PRICE * 4)

    retryLlm.mockImplementation(async () => ({ text: FIXED_JSON, stopReason: 'max_tokens' }))
    const res2 = await POST(req(body(), 'key-2'))
    const id2 = res2.headers.get('X-Year-Report-Id')!
    expect(rows.find((r) => r.id === id2)!.status).toBe('failed')
    expect(wallet.refunds).toEqual([`year-report:${id}`, `year-report:${id2}`])
    expect(wallet.consumes).toEqual([PRICE, PRICE])
  })

  it('output is not JSON (or cut mid-object) → rewritten once; the JSON rewrite is saved as v3', async () => {
    for (const bad of ['# A year of steady hands\n\nPlain prose.', REPORT.slice(0, 300)]) {
      rows.length = 0
      retryLlm.mockClear()
      llm.text = bad
      const res = await POST(req(body(), `k-${bad.length}`))
      const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
      expect(retryLlm).toHaveBeenCalledTimes(1)
      const opts = (retryLlm.mock.calls[0] as unknown[])[0] as { userPrompt: string }
      expect(opts.userPrompt).toContain('not one JSON object')
      expect(rec.status).toBe('completed')
      expect(JSON.parse(rec.content)).toMatchObject({ v: 3, fallbacks: [] })
    }
    expect(wallet.refunds).toEqual([])
  })

  it('not JSON twice → the engine calendar is stored with template text (one charge, no refund)', async () => {
    llm.text = 'Not JSON at all.'
    retryLlm.mockImplementation(async () => ({ text: 'Still not JSON.', stopReason: 'end_turn' }))
    const res = await POST(req(body()))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(rec.status).toBe('completed')
    const env = JSON.parse(rec.content)
    expect(env).toMatchObject({ v: 3, schemaVersion: 'year-calendar-v3', fallbacks: ['*'] })
    expect(env.text.stretches.map((x: { ref: string }) => x.ref)).toEqual(
      env.calendar.stretches.map((x: { ref: string }) => x.ref)
    )
    expect(rec.content).not.toContain('Still not JSON')
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })
  // ── 차감 응답·상태 기록이 끊긴 시도(원장으로 확인) ──────────────────────────────
  it('charge committed but markGenerating and markFailed both fail → row stays pending; the settler finds the charge in the ledger and refunds once', async () => {
    storeFault.markGenerating = 'throw'
    storeFault.markFailedThrows = true
    const res = await POST(req(body(), 'k-p2'))
    expect(res.status).toBe(500)
    expect(rows[0].status).toBe('pending')
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
    // DB 가 돌아오고 15분 뒤 정리가 돈다.
    storeFault.markGenerating = 'ok'
    storeFault.markFailedThrows = false
    const later = new Date(Date.now() + 20 * 60 * 1000)
    expect(await settleStaleYearReports(later)).toBe(1)
    expect(rows[0]).toMatchObject({
      status: 'failed',
      failReason: 'stale_pending',
      chargedCredits: PRICE,
    })
    expect(rows[0].refundedAt).toBeInstanceOf(Date)
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
    expect(wallet.balance).toBe(PRICE * 4)
    // 다시 돌아도(24h 마커가 지워져도) 두 번째 환불 없음.
    refundKeys.clear()
    await settleStaleYearReports(new Date(later.getTime() + 25 * 60 * 60 * 1000))
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
  })

  it('function died between the charge and markGenerating (pending row + ledger charge) → settler refunds once; an uncharged stale pending row is only marked failed', async () => {
    const old = new Date(Date.now() - 60 * 60 * 1000)
    const base = {
      userId: 'user-A',
      year: 2027,
      locale: 'en',
      birthSnapshot: {},
      content: '',
      status: 'pending' as const,
      chargedCredits: 0,
      failReason: null,
      createdAt: old,
      completedAt: null,
      refundedAt: null,
    }
    rows.push({ ...base, id: 'yr_charged', inputHash: 'h1', idempotencyKey: 'x1' })
    rows.push({ ...base, id: 'yr_free', inputHash: 'h2', idempotencyKey: 'x2' })
    ledger.set('yr_charged', PRICE)
    expect(await settleStaleYearReports(new Date())).toBe(2)
    expect(rows.find((r) => r.id === 'yr_charged')).toMatchObject({
      status: 'failed',
      chargedCredits: PRICE,
    })
    expect(rows.find((r) => r.id === 'yr_free')).toMatchObject({
      status: 'failed',
      chargedCredits: 0,
      refundedAt: null,
    })
    expect(wallet.refunds).toEqual(['year-report:yr_charged'])
  })

  it('stale pending row whose ledger cannot be read → left alone for the next settle (no blind fail, no refund)', async () => {
    rows.push({
      id: 'yr_x',
      userId: 'user-A',
      year: 2027,
      inputHash: 'h1',
      locale: 'en',
      birthSnapshot: {},
      content: '',
      status: 'pending',
      chargedCredits: 0,
      failReason: null,
      idempotencyKey: 'x1',
      createdAt: new Date(Date.now() - 60 * 60 * 1000),
      completedAt: null,
      refundedAt: null,
    })
    ledger.set('yr_x', PRICE)
    chargeFault.ledgerThrows = true
    expect(await settleStaleYearReports(new Date())).toBe(0)
    expect(rows[0].status).toBe('pending')
    chargeFault.ledgerThrows = false
    expect(await settleStaleYearReports(new Date())).toBe(1)
    expect(wallet.refunds).toEqual(['year-report:yr_x'])
  })

  it('markGenerating returns false → no generation, refunded once, 500', async () => {
    storeFault.markGenerating = 'false'
    const res = await POST(req(body(), 'k-mg'))
    expect(res.status).toBe(500)
    expect(llm.calls).toBe(0)
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
    expect(rows[0]).toMatchObject({ status: 'failed', chargedCredits: PRICE })
    expect(released.some((k) => k.includes('k-mg'))).toBe(true)
  })

  it('consumeCredits throws after the charge committed → the ledger shows it, refunded once, 503', async () => {
    chargeFault.mode = 'afterCommit'
    const res = await POST(req(body(), 'k-ce'))
    expect(res.status).toBe(503)
    expect(llm.calls).toBe(0)
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
    expect(wallet.balance).toBe(PRICE * 4)
    expect(rows[0]).toMatchObject({
      status: 'failed',
      failReason: 'charge_error',
      chargedCredits: PRICE,
      idempotencyKey: null,
    })
    // 다시 사면 새 시도로 정상 과금(입력 잠금이 풀렸다).
    chargeFault.mode = null
    const again = await POST(req(body(), 'k-ce2'))
    expect(again.headers.get('content-type')).toContain('text/event-stream')
    expect(wallet.consumes).toEqual([PRICE, PRICE])
  })

  it('consumeCredits throws before anything committed → no ledger row, row kept pending (not deleted), no refund; the settler closes it uncharged', async () => {
    chargeFault.mode = 'beforeCommit'
    const res = await POST(req(body(), 'k-cb'))
    expect(res.status).toBe(503)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'pending', chargedCredits: 0 })
    expect(released.some((k) => k.includes('k-cb'))).toBe(true)
    expect(wallet.consumes).toEqual([])
    chargeFault.mode = null
    await settleStaleYearReports(new Date(Date.now() + 20 * 60 * 1000))
    expect(rows[0]).toMatchObject({ status: 'failed', chargedCredits: 0 })
    expect(wallet.refunds).toEqual([])
    expect(wallet.balance).toBe(PRICE * 4)
  })

  it('consumeCredits throws while its COMMIT is still landing (ledger reads 0, the charge lands a moment later) → row kept; the settler finds the charge and refunds once', async () => {
    chargeFault.mode = 'lateCommit'
    const res = await POST(req(body(), 'k-race'))
    expect(res.status).toBe(503)
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('pending')
    expect(wallet.refunds).toEqual([])
    // 서버 쪽 COMMIT 이 응답 뒤에 닿았다.
    lateCommits.splice(0).forEach((land) => land())
    chargeFault.mode = null
    expect(wallet.consumes).toEqual([PRICE])
    await settleStaleYearReports(new Date(Date.now() + 20 * 60 * 1000))
    expect(rows[0]).toMatchObject({ status: 'failed', chargedCredits: PRICE })
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
    expect(wallet.balance).toBe(PRICE * 4)
    // 다시 정리해도 두 번째 환불은 없다.
    await settleStaleYearReports(new Date(Date.now() + 48 * 3600 * 1000))
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
  })

  it('consumeCredits throws and the ledger cannot be read → row kept pending; the settler refunds the charge later', async () => {
    chargeFault.mode = 'afterCommit'
    chargeFault.ledgerThrows = true
    const res = await POST(req(body(), 'k-cl'))
    expect(res.status).toBe(503)
    expect(rows[0].status).toBe('pending')
    expect(wallet.refunds).toEqual([])
    chargeFault.ledgerThrows = false
    await settleStaleYearReports(new Date(Date.now() + 20 * 60 * 1000))
    expect(rows[0]).toMatchObject({ status: 'failed', chargedCredits: PRICE })
    expect(wallet.refunds).toEqual(['year-report:yr_1'])
    expect(wallet.balance).toBe(PRICE * 4)
  })

  it('no time left for a rewrite → the checked first draft is stored with template fields (no rewrite call, one charge)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T15:00:00Z'))
    llm.text = MANY_BAD
    llm.advanceMs = 270_000 // 첫 스트림이 4분 30초 걸렸다
    const res = await POST(req(body(), 'k-late'))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(retryLlm).not.toHaveBeenCalled()
    expect(rec.status).toBe('completed')
    const env = JSON.parse(rec.content)
    expect(env.fallbacks).toEqual([
      'stretches.cv1.line',
      'stretches.cv2.line',
      'stretches.cv3.line',
      'stretches.cv4.line',
    ])
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('no time left and the first draft is not JSON → no template-only report: failed and refunded once (no rewrite call)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T15:00:00Z'))
    llm.text = 'Here is your 2027 in plain prose, not JSON.'
    llm.advanceMs = 255_000
    const res = await POST(req(body(), 'k-late-prose'))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(retryLlm).not.toHaveBeenCalled()
    expect(rec).toMatchObject({ status: 'failed', failReason: 'facts_check_failed' })
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([`year-report:${rec.id}`])
    expect(wallet.balance).toBe(PRICE * 4)
    expect(released.some((k) => k.includes('k-late-prose'))).toBe(true)
  })

  it('no time left and the first draft is a JSON object with nothing usable ({} · wrapped under another key) → no template-only report: failed and refunded once', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T15:00:00Z'))
    const drafts = {
      empty: '{}',
      wrapped: JSON.stringify({ report: A_WRITER }),
      error: '{"error":"could not write the report"}',
    }
    for (const [name, text] of Object.entries(drafts)) {
      llm.text = text
      llm.advanceMs = 255_000
      const consumed = wallet.consumes.length
      const res = await POST(
        req(body({ ...BIRTH, birthDate: `1994-03-1${consumed}` }), `k-${name}`)
      )
      const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
      expect(rec, name).toMatchObject({ status: 'failed', failReason: 'facts_check_failed' })
      expect(rec.content, name).toBe('')
      expect(
        wallet.refunds.filter((k) => k === `year-report:${rec.id}`),
        name
      ).toHaveLength(1)
      expect(
        released.some((k) => k.includes(`k-${name}`)),
        name
      ).toBe(true)
    }
    expect(retryLlm).not.toHaveBeenCalled()
    expect(wallet.consumes).toEqual([PRICE, PRICE, PRICE])
    expect(wallet.refunds).toHaveLength(3)
    expect(wallet.balance).toBe(PRICE * 4)
  })

  it('no time left and only one field of the first draft is usable → stored with the rest as templates (not template-only; one charge)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T15:00:00Z'))
    llm.text = JSON.stringify({ closing: FIXED_CLOSING })
    llm.advanceMs = 255_000
    const res = await POST(req(body(), 'k-late-one'))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(retryLlm).not.toHaveBeenCalled()
    expect(rec.status).toBe('completed')
    const env = JSON.parse(rec.content)
    expect(env.text.closing).toBe(FIXED_CLOSING)
    expect(env.fallbacks).not.toContain('closing')
    expect(env.fallbacks).not.toEqual(['*'])
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('the rewrite comes back as a JSON object with nothing usable → template-only report kept like a non-JSON rewrite (one charge, no refund)', async () => {
    llm.text = 'Not JSON at all.'
    retryLlm.mockImplementation(async () => ({ text: '{}', stopReason: 'end_turn' }))
    const res = await POST(req(body(), 'k-rewrite-empty'))
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(retryLlm).toHaveBeenCalledTimes(1)
    expect(rec.status).toBe('completed')
    expect(JSON.parse(rec.content)).toMatchObject({ v: 3, fallbacks: ['*'] })
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([])
  })

  it('a rewrite gets only the time that is left (never past the function budget)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T15:00:00Z'))
    llm.text = MANY_BAD
    llm.advanceMs = 200_000
    await POST(req(body(), 'k-mid'))
    expect(retryLlm).toHaveBeenCalledTimes(1)
    const opts = (retryLlm.mock.calls[0] as unknown[])[0] as {
      timeoutMs: number
      abortSignal?: AbortSignal
    }
    expect(opts.timeoutMs).toBeLessThanOrEqual(80_000)
    expect(opts.timeoutMs).toBeGreaterThanOrEqual(30_000)
    // timeoutMs 는 정책 바닥(90초)으로 올려질 수 있다 — 실제 마감은 이 신호다.
    expect(opts.abortSignal).toBeInstanceOf(AbortSignal)
  })

  it('a rewrite still running when the time left runs out is cut off there (below the 90 s policy floor) → failed and refunded once', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-12-20T15:00:00Z'))
    llm.text = MANY_BAD
    llm.advanceMs = 240_000 // 280초 예산 중 40초 남았다
    const seen: { calledAt?: number; abortedAt?: number } = {}
    retryLlm.mockImplementation(
      ((o: { abortSignal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          seen.calledAt = Date.now()
          o.abortSignal?.addEventListener('abort', () => {
            seen.abortedAt = Date.now()
            reject(new Error('The operation was aborted'))
          })
        })) as any
    )
    const pending = POST(req(body(), 'k-cut'))
    await vi.advanceTimersByTimeAsync(39_999)
    expect(retryLlm).toHaveBeenCalledTimes(1)
    expect(seen.abortedAt).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    const res = await pending
    expect(seen.abortedAt! - seen.calledAt!).toBe(40_000)
    const rec = rows.find((r) => r.id === res.headers.get('X-Year-Report-Id'))!
    expect(rec).toMatchObject({ status: 'failed', failReason: 'facts_check_failed' })
    expect(wallet.consumes).toEqual([PRICE])
    expect(wallet.refunds).toEqual([`year-report:${rec.id}`])
  })
})
